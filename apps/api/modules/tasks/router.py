import os
import re
import uuid
import json
import logging
import asyncio
from datetime import datetime
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, UploadFile, File, Form, HTTPException, Depends, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

import cloudinary
import cloudinary.uploader
from db.database import get_db, AsyncSessionLocal
from dependencies import get_current_user, require_admin
from modules.users.models import User, UserRole
from . import crud, schemas
from core.moderation import (
    validate_prompt_safety,
    validate_prompt_safety_async,
    validate_image_safety_async,
    upload_and_moderate_image,
)

from core.config import get_api_key, get_working_dir, AVAILABLE_VOICES
from core.brands import resolve_brand_from_request
from core.clothing_presets import (
    ClothingBatchSlot,
    SUPPORTED_WORKFLOWS,
    build_clothing_batch_plan,
)
from utils.image import resolve_closest_aspect_ratio
from core.pipelines import (
    BasePipeline,
    PipelineShutdown,
    SimpleVideoPipeline,
    CreativeVideoPipeline,
    ManuscriptVideoPipeline,
)
from core.task_manager import TaskManager
from models.task import (
    AudioConfig,
    BaseTaskState,
    CreativeVideoTask,
    ManuscriptVideoTask,
    SimpleVideoTask,
    StepStatus,
    SubtitleStyle,
    TaskType,
    VideoMode,
)

logger = logging.getLogger(__name__)

MAX_IMAGE_REFERENCES = 5
MAX_IMAGE_REFERENCE_BYTES = 15 * 1024 * 1024


def _cleanup_temp_files(paths: List[str]) -> None:
    """Best-effort cleanup for temporary uploaded reference image files."""
    for path in paths:
        if path and os.path.exists(path):
            try:
                os.remove(path)
            except Exception:
                pass

# State
active_connections: Dict[str, WebSocket] = {}
active_pipelines: Dict[str, BasePipeline] = {}
active_image_tasks: Dict[str, asyncio.Event] = {}
latest_task_progress: Dict[str, dict] = {}
cancelled_task_ids: set[tuple[str, str]] = set()
shutdown_event = asyncio.Event()
background_upload_tasks = set()


async def _resolve_task_id(db: AsyncSession, raw_client_id: Optional[str]) -> str:
    """Use a valid unique client-provided hex task ID when safe, else generate one."""
    if raw_client_id and re.fullmatch(r"[a-fA-F0-9]{8,32}", raw_client_id.strip()):
        candidate = raw_client_id.strip().lower()
        existing = await crud.get_task_by_internal_id(db, candidate)
        if existing is None:
            return candidate
    return uuid.uuid4().hex[:12]

UPLOAD_DIR = os.path.join(get_working_dir(), "uploads")

# Routers
router = APIRouter(prefix="/api/v1/tasks")
video_router = APIRouter(prefix="/api/v1/video")
ws_router = APIRouter(prefix="/api/v1/ws")

# Helper functions
def _hd_dimensions_for_quality(quality: str, width: int, height: int) -> tuple[int, int]:
    """Ensure Pro HD video tiers pass pixel counts >= 1280x720 to AgnesVideoAPI."""
    if quality not in ("1080p", "1K", "2K"):
        return width, height
    if width * height >= 1280 * 720:
        return width, height
    if width > height:
        return (2560, 1440) if quality == "2K" else (1920, 1080)
    if height > width:
        return (1440, 2560) if quality == "2K" else (1080, 1920)
    return (1440, 1440) if quality in ("1K", "2K") else (1080, 1080)


async def _safe_fail_and_refund(
    task_id: str,
    reason: str,
    actor: str = "system",
) -> None:
    """Mark task failed and idempotently refund credits in an isolated DB session."""
    from db.database import AsyncSessionLocal
    from modules.tasks.crud import get_task_by_internal_id, update_task
    from modules.tasks.schemas import TaskUpdate
    from modules.billing.service import refund_task_credits

    try:
        async with AsyncSessionLocal() as clean_db:
            db_task = await get_task_by_internal_id(clean_db, task_id)
            if db_task:
                await update_task(
                    clean_db,
                    db_task,
                    TaskUpdate(
                        status="failed",
                        error_message=(reason or "Generation failed")[:500],
                    ),
                )
            await refund_task_credits(clean_db, task_id, reason=reason, actor=actor)
    except Exception as err:
        logger.error(f"[Billing] Isolated fail/refund failed for task {task_id}: {err}", exc_info=True)


async def _fail_and_refund_task(db: AsyncSession, task_id: str, reason: str, actor: str = "system") -> None:
    try:
        await asyncio.shield(_safe_fail_and_refund(task_id, reason, actor=actor))
    except Exception:
        pass


def _parse_bg_color(raw: str) -> tuple | None:
    """Parse bg_color string to moviepy 2.x compatible RGBA tuple."""
    if isinstance(raw, tuple):
        return raw
    if isinstance(raw, str):
        if raw.startswith("(") and raw.endswith(")"):
            return tuple(int(x.strip()) for x in raw[1:-1].split(","))
        if "@" in raw:
            parts = raw.split("@", 1)
            color_name = parts[0].strip().lower()
            alpha_pct = float(parts[1])
            rgb = {"black": (0, 0, 0), "white": (255, 255, 255),
                   "red": (255, 0, 0), "blue": (0, 0, 255),
                   "yellow": (255, 255, 0)}.get(color_name, (0, 0, 0))
            return (*rgb, int(alpha_pct * 255))
        if raw.lower() in ("none", "transparent", ""):
            return None
    return (0, 0, 0, 128)


def _build_position(subtitle_position: str) -> tuple:
    """Convert 'bottom'/'top' to moviepy compatible position tuple."""
    if subtitle_position == "top":
        return ("center", "top")
    return ("center", "bottom")


def _find_dir_name(task_id: str) -> str:
    """Find the directory name for a task_id. Falls back to task_id for legacy tasks."""
    tm = TaskManager("_")
    for t in tm.list_tasks():
        if t["task_id"] == task_id:
            return t.get("dir_name", task_id)
    return task_id


def _parse_duration(user_requirement: str) -> int:
    # Check Chinese patterns first, then English patterns
    match = re.search(r'(?:每个场景|每段|每节|每|each scene|each paragraph|each)(?:约|about)?\s*(\d+)\s*(?:秒|s|seconds)', user_requirement, re.IGNORECASE)
    if match:
        return int(match.group(1))
    match = re.search(r'(\d+)\s*(?:秒|s|seconds)\s*(?:每|/|per)', user_requirement, re.IGNORECASE)
    if match:
        return int(match.group(1))
    return 5


def _make_progress_callback(task_id: str, ws: Optional[WebSocket] = None):
    """Create progress callback function, caching latest progress for late-connecting WebSockets."""
    async def progress_callback(step: str, status: str, message: str, progress: float, data: dict):
        event = {
            "type": "progress",
            "task_id": task_id,
            "step": step,
            "status": status,
            "message": message,
            "progress": progress,
            "data": data,
        }
        if len(latest_task_progress) > 200:
            oldest_key = next(iter(latest_task_progress), None)
            if oldest_key:
                latest_task_progress.pop(oldest_key, None)
        latest_task_progress[task_id] = event
        try:
            target_ws = ws or active_connections.get(task_id)
            if target_ws:
                await target_ws.send_json(event)
        except Exception:
            pass
    return progress_callback


def _create_pipeline_for_type(
    task_type: TaskType,
    api_key: str,
    task_id: str,
    dir_name: str,
    video_model: Optional[str] = None,
) -> BasePipeline:
    """Create pipeline instance based on task type."""
    if task_type == TaskType.SIMPLE:
        return SimpleVideoPipeline(
            api_key=api_key,
            task_id=task_id,
            dir_name=dir_name,
            video_model=video_model or "agnes-video-2.5",
            shutdown_event=shutdown_event,
        )
    elif task_type == TaskType.MANUSCRIPT:
        return ManuscriptVideoPipeline(
            api_key=api_key,
            task_id=task_id,
            dir_name=dir_name,
            shutdown_event=shutdown_event,
        )
    else:
        # CREATIVE
        return CreativeVideoPipeline(
            api_key=api_key,
            task_id=task_id,
            dir_name=dir_name,
            video_model=video_model or "agnes-video-2.5",
            shutdown_event=shutdown_event,
        )


async def _run_pipeline(pipeline: BasePipeline, state: BaseTaskState):
    """Generic pipeline execution wrapper."""
    from db.database import AsyncSessionLocal
    from modules.tasks.crud import get_task_by_internal_id, update_task
    from modules.tasks.schemas import TaskUpdate

    # Update db status to running
    try:
        async with AsyncSessionLocal() as db:
            db_task = await get_task_by_internal_id(db, pipeline.task_id)
            if db_task:
                await update_task(db, db_task, TaskUpdate(status="running"))
    except Exception as e:
        logger.warning(f"[Pipeline] Failed to set task status to running in DB: {e}")

    try:
        logger.info(f"[Pipeline] Starting run for task {pipeline.task_id}, type={state.task_type}")

        # Upload input images to Cloudinary in the background with AI moderation
        if cloudinary.config().cloud_name:
            async def _upload_input(filepath: str, upload_name: str, state_field: str):
                if filepath and os.path.exists(filepath):
                    try:
                        logger.info(f"[Cloudinary] Uploading and moderating {upload_name}...")
                        response = await asyncio.to_thread(
                            upload_and_moderate_image, 
                            filepath,
                            folder=f"agnes_video_tool/{pipeline.task_id}",
                            public_id=upload_name
                        )
                        url = response.get("secure_url")
                        if url:
                            pipeline.task_manager.update_state(**{state_field: url})
                            logger.info(f"[Cloudinary] {upload_name} passed moderation and uploaded: {url}")
                    except HTTPException as he:
                        logger.error(f"[Cloudinary Moderation Block] {upload_name}: {he.detail}")
                    except Exception as e:
                        logger.error(f"[Cloudinary] Failed to upload {upload_name}: {e}")

            if getattr(state, "reference_image", None):
                task = asyncio.create_task(_upload_input(state.reference_image, "reference_image", "reference_cloudinary_url"))
                background_upload_tasks.add(task)
                task.add_done_callback(background_upload_tasks.discard)
            if getattr(state, "end_frame_image", None):
                task = asyncio.create_task(_upload_input(state.end_frame_image, "end_frame_image", "end_frame_cloudinary_url"))
                background_upload_tasks.add(task)
                task.add_done_callback(background_upload_tasks.discard)
            
            # Support for CreativeVideoTask's end_frame_images list
            if getattr(state, "end_frame_images", None):
                for idx, ef in enumerate(state.end_frame_images):
                    task = asyncio.create_task(_upload_input(ef, f"end_frame_{idx}", f"end_frame_{idx}_cloudinary_url"))
                    background_upload_tasks.add(task)
                    task.add_done_callback(background_upload_tasks.discard)

        final_video_path = await pipeline.run(state)
        if pipeline._is_shutdown():
            raise PipelineShutdown("Stopped by user")
        logger.info(f"[Pipeline] Completed run for task {pipeline.task_id}")

        # Upload final video to Cloudinary
        if final_video_path and os.path.exists(final_video_path):
            if cloudinary.config().cloud_name:
                logger.info(f"[Cloudinary] Uploading final video for task {pipeline.task_id} to Cloudinary...")
                try:
                    response = await asyncio.to_thread(
                        cloudinary.uploader.upload,
                        final_video_path,
                        resource_type="video",
                        folder=f"agnes_video_tool/{pipeline.task_id}",
                        public_id="final_video",
                        overwrite=True,
                        invalidate=True
                    )
                    url = response.get("secure_url")
                    if url:
                        logger.info(f"[Cloudinary] Final video uploaded successfully: {url}")
                        pipeline.task_manager.update_state(cloudinary_url=url)
                except Exception as e:
                    logger.error(f"[Cloudinary] Failed to upload final video: {e}")

        if pipeline._is_shutdown():
            raise PipelineShutdown("Stopped by user")

        # Update db status to completed
        video_url = ""
        try:
            async with AsyncSessionLocal() as db:
                db_task = await get_task_by_internal_id(db, pipeline.task_id)
                if db_task and db_task.status != "failed" and db_task.refunded_at is None:
                    video_url = getattr(pipeline.task_manager.get_state(), "cloudinary_url", "") or ""
                    await update_task(db, db_task, TaskUpdate(status="completed", video_url=video_url or None))
        except Exception as e:
            logger.warning(f"[Pipeline] Failed to set task status to completed in DB: {e}")

        if pipeline.progress_callback:
            await pipeline.progress_callback(
                "done",
                "completed",
                "Video generation completed!",
                1.0,
                {"video_url": video_url} if video_url else {},
            )

    except PipelineShutdown:
        logger.info(f"[Pipeline] Task {pipeline.task_id} stopped by user — failing & refunding credits")
        await asyncio.shield(_safe_fail_and_refund(pipeline.task_id, "Stopped by user", actor="user"))
    except asyncio.CancelledError:
        logger.warning(f"[Pipeline] Task {pipeline.task_id} cancelled — failing & refunding credits")
        await asyncio.shield(_safe_fail_and_refund(pipeline.task_id, "Generation cancelled", actor="system"))
        raise
    except Exception as e:
        logger.error(f"[Pipeline] Task {pipeline.task_id} failed: {e}", exc_info=True)
        await asyncio.shield(_safe_fail_and_refund(pipeline.task_id, str(e), actor="system"))
    finally:
        if pipeline.task_id in active_pipelines:
            del active_pipelines[pipeline.task_id]


# ═══════════════════════════════════════════════════
# WebSocket Endpoint
# ═══════════════════════════════════════════════════

@ws_router.websocket("/{task_id}")
async def websocket_endpoint(websocket: WebSocket, task_id: str):
    # ── Auth guard: verify access_token cookie BEFORE accepting ──
    access_token = websocket.cookies.get("access_token")
    if not access_token:
        logger.warning(f"[WS] Rejected unauthenticated connection for task {task_id}")
        await websocket.close(code=4001, reason="Unauthorized: no access token")
        return

    # Verify the JWT and load the user
    try:
        from modules.auth.service import verify_access_token
        from modules.users.crud import get_user_by_id
        import uuid as _uuid

        payload = verify_access_token(access_token)
        user_id_str = payload.get("user_id")
        if not user_id_str:
            raise ValueError("Missing user_id in token")

        async with AsyncSessionLocal() as db:
            user = await get_user_by_id(db, _uuid.UUID(user_id_str))
            if not user or not user.is_active:
                raise ValueError("User not found or inactive")

            # Ownership check: task must belong to this user
            from modules.tasks.crud import get_task_by_internal_id
            db_task = await get_task_by_internal_id(db, task_id)
            if not db_task or db_task.user_id != user.id:
                logger.warning(f"[WS] Rejected: task {task_id} does not belong to user {user.id}")
                await websocket.close(code=4003, reason="Forbidden: task not owned by user")
                return

    except Exception as e:
        logger.warning(f"[WS] Rejected invalid token for task {task_id}: {e}")
        await websocket.close(code=4001, reason="Unauthorized: invalid token")
        return
    # ─────────────────────────────────────────────────

    await websocket.accept()
    logger.info(f"[WS] Client connected for task {task_id} (user={user.id})")
    active_connections[task_id] = websocket

    if task_id in active_pipelines:
        logger.info(f"[WS] Binding existing pipeline for task {task_id}")
        active_pipelines[task_id].progress_callback = _make_progress_callback(task_id)

    cached_event = latest_task_progress.get(task_id)
    if cached_event:
        try:
            await websocket.send_json(cached_event)
        except Exception:
            pass

    try:
        while True:
            msg = await websocket.receive_text()
            if not msg or msg.strip().lower() in ("ping", "pong"):
                continue
    except WebSocketDisconnect:
        logger.info(f"[WS] Client disconnected for task {task_id}")
    except Exception as e:
        logger.warning(f"[WS] Error for task {task_id}: {e}")
    finally:
        if task_id in active_connections:
            del active_connections[task_id]



# ═══════════════════════════════════════════════════
# Task Listing & Detailed View Endpoints
# ═══════════════════════════════════════════════════

@router.get("")
async def list_tasks(
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    category: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import count_tasks_by_user, get_tasks_by_user

    normalized_category = category if category in ("image", "video") else None
    counts = await count_tasks_by_user(db, current_user.id)
    db_tasks = await get_tasks_by_user(
        db,
        current_user.id,
        limit=limit,
        offset=offset,
        category=normalized_category,
    )
    
    tasks = []
    for dt in db_tasks:
        t: Dict[str, Any] = {
            "task_id": dt.task_id,
            "task_type": dt.task_type,
            "status": dt.status,
            "prompt": dt.prompt,
            "video_url": dt.video_url,
        }
        dir_name = _find_dir_name(dt.task_id)
        t["dir_name"] = dir_name
        
        task_tm = TaskManager(dt.task_id, dir_name=dir_name)
        state = task_tm.load()
        if state:
            t["final_video_file"] = state.final_video_file
            t["cloudinary_url"] = getattr(state, "cloudinary_url", "")
            t["reference_cloudinary_url"] = getattr(state, "reference_cloudinary_url", "")
            t["end_frame_cloudinary_url"] = getattr(state, "end_frame_cloudinary_url", "")
            t["creative_name"] = getattr(state, "creative_name", "")
            t["chaining_mode"] = getattr(state, "chaining_mode", "none")
            
            if isinstance(state, CreativeVideoTask):
                t["scene_count"] = state.scene_count
                t["idea"] = state.idea[:100] if state.idea else ""
            elif isinstance(state, ManuscriptVideoTask):
                t["paragraph_count"] = len(state.paragraphs)
                t["manuscript_text"] = state.manuscript_text[:100] if state.manuscript_text else ""
            elif isinstance(state, SimpleVideoTask):
                t["prompt"] = state.prompt[:100] if state.prompt else ""
                t["mode"] = state.mode
        else:
            t["final_video_file"] = ""
            t["cloudinary_url"] = dt.video_url or ""
            t["reference_cloudinary_url"] = dt.first_img_url or ""
            t["end_frame_cloudinary_url"] = dt.second_img_url or ""
            t["creative_name"] = f"Task {dt.task_id}"
            t["chaining_mode"] = "none"
            if dt.task_type == "creative":
                t["scene_count"] = 0
                t["idea"] = dt.prompt[:100] if dt.prompt else ""
            elif dt.task_type == "manuscript":
                t["paragraph_count"] = 0
                t["manuscript_text"] = dt.prompt[:100] if dt.prompt else ""
            elif dt.task_type == "simple":
                t["prompt"] = dt.prompt[:100] if dt.prompt else ""
                t["mode"] = "t2v"
            elif dt.task_type == "image":
                params = dt.parameters or {}
                ref_urls = params.get("reference_image_urls") or (
                    [dt.first_img_url] if dt.first_img_url else []
                )
                t["reference_image_urls"] = ref_urls
                t["prompt"] = dt.prompt[:100] if dt.prompt else ""
                t["mode"] = "i2i" if ref_urls else "t2i"
                t["tool"] = params.get("tool") or "image"
                t["workflow"] = params.get("workflow")
                t["model_category"] = params.get("model_category")
                t["scene_id"] = params.get("scene_id")
                t["source_brand"] = getattr(dt, "source_brand", "amberlydigital")
        tasks.append(t)
    category_total = counts[normalized_category or "all"]
    return {
        "ok": True,
        "tasks": tasks,
        "total": counts["all"],
        "counts": counts,
        "limit": limit,
        "offset": offset,
        "has_more": (offset + len(tasks)) < category_total,
    }



# ═══════════════════════════════════════════════════
# Task Creation Endpoints
# ═══════════════════════════════════════════════════

_RATIO_TO_SIZE_MAP = {
    "1:1": "1024x1024",
    "3:4": "768x1024",
    "4:3": "1024x768",
    "2:3": "680x1024",
    "3:2": "1024x680",
    "9:16": "576x1024",
    "16:9": "1024x576",
}


async def _run_image_generation_task(
    *,
    request: Request,
    generation_prompt: str,
    stored_prompt: str,
    size: str,
    aspect_ratio: Optional[str],
    image_model: Optional[str],
    client_task_id: Optional[str],
    uploaded_refs: List[UploadFile],
    extra_parameters: Optional[dict[str, Any]],
    current_user: User,
    db: AsyncSession,
    auto_match_ratio: bool = False,
    num_images: int = 1,
    generation_prompts: Optional[List[str]] = None,
    batch_slots: Optional[List[ClothingBatchSlot]] = None,
    garment_ref_indices: Optional[List[int]] = None,
    has_custom_model_ref: bool = False,
) -> dict[str, Any]:
    """Shared execution flow for Image Studio and AI Clothing Photoshoot tasks."""
    api_key = get_api_key()
    if not api_key:
        raise HTTPException(status_code=400, detail="Please configure API Key first")

    from modules.billing.pricing import resolve_image_spec
    from modules.billing.service import adjust_user_credits, reserve_generation_quota

    spec, denial = resolve_image_spec(image_model, size, num_images=num_images)
    if denial:
        raise HTTPException(status_code=400, detail=denial)

    image_model_val = spec.model
    task_id = await _resolve_task_id(db, client_task_id)
    cancel_key = (str(current_user.id), task_id)
    cancel_event = asyncio.Event()
    if cancel_key in cancelled_task_ids:
        cancel_event.set()
    active_image_tasks[task_id] = cancel_event

    if cancel_event.is_set() or await request.is_disconnected():
        active_image_tasks.pop(task_id, None)
        cancelled_task_ids.discard(cancel_key)
        raise HTTPException(status_code=499, detail="Generation cancelled by user")

    if len(uploaded_refs) > MAX_IMAGE_REFERENCES:
        active_image_tasks.pop(task_id, None)
        cancelled_task_ids.discard(cancel_key)
        raise HTTPException(
            status_code=400,
            detail=f"You can attach up to {MAX_IMAGE_REFERENCES} reference images.",
        )

    ref_paths: List[str] = []
    for idx, upload in enumerate(uploaded_refs):
        img_bytes = await upload.read()
        if len(img_bytes) > MAX_IMAGE_REFERENCE_BYTES:
            _cleanup_temp_files(ref_paths)
            active_image_tasks.pop(task_id, None)
            cancelled_task_ids.discard(cancel_key)
            raise HTTPException(
                status_code=413,
                detail="Each reference image must be 15 MB or smaller.",
            )
        safe_name = os.path.basename(upload.filename or f"ref_{idx}.png")
        upload_path = os.path.join(
            UPLOAD_DIR, f"tmp_img_{uuid.uuid4().hex[:8]}_{idx}_{safe_name}"
        )
        with open(upload_path, "wb") as f:
            f.write(img_bytes)
        ref_paths.append(upload_path)

    # Scan uploaded reference images locally (NudeNet) before reserving credits
    for idx, ref_path in enumerate(ref_paths):
        try:
            await validate_image_safety_async(ref_path, f"Reference image {idx + 1}")
        except HTTPException:
            _cleanup_temp_files(ref_paths)
            active_image_tasks.pop(task_id, None)
            cancelled_task_ids.discard(cancel_key)
            raise

    if cancel_event.is_set() or cancel_key in cancelled_task_ids or await request.is_disconnected():
        active_image_tasks.pop(task_id, None)
        cancelled_task_ids.discard(cancel_key)
        _cleanup_temp_files(ref_paths)
        raise HTTPException(status_code=499, detail="Generation cancelled by user")

    resolved_ratio = aspect_ratio
    resolved_size = size
    if auto_match_ratio and ref_paths:
        try:
            matched_ratio, matched_size = await asyncio.to_thread(
                resolve_closest_aspect_ratio, ref_paths[0]
            )
            resolved_ratio = matched_ratio
            if image_model_val != "agnes-image-2.5-flash":
                resolved_size = matched_size
        except Exception as ratio_err:
            logger.warning(f"[ClothingPhotoshoot] Ratio auto-match failed: {ratio_err}")
            resolved_ratio = resolved_ratio or "3:4"
    elif resolved_ratio and image_model_val != "agnes-image-2.5-flash":
        resolved_size = _RATIO_TO_SIZE_MAP.get(resolved_ratio, resolved_size)

    from modules.tasks.crud import update_task
    from modules.tasks.schemas import TaskUpdate

    source_brand = resolve_brand_from_request(request)
    task_params = {
        "image_model": image_model_val,
        "size": resolved_size,
        "aspect_ratio": resolved_ratio,
        "quality_tier": spec.quality,
        "reference_count": len(ref_paths),
        "num_images": num_images,
        **(extra_parameters or {}),
    }

    db_task = await reserve_generation_quota(
        db=db,
        user_id=current_user.id,
        spec=spec,
        task_id=task_id,
        task_type="image",
        prompt=stored_prompt,
        duration_seconds=0,
        parameters=task_params,
        initial_status="running",
        source_brand=source_brand,
    )

    from core.api.agnes_image import AgnesImageAPI, ImageOutput
    image_api = AgnesImageAPI(api_key=api_key, model=image_model_val)
    temp_cleanup_paths: List[str] = []

    async def _is_user_cancelled() -> bool:
        return cancel_event.is_set() or (cancel_key in cancelled_task_ids) or await request.is_disconnected()

    try:
        ref_urls: List[str] = []
        if ref_paths and cloudinary.config().cloud_name:
            try:
                for idx, ref_path in enumerate(ref_paths):
                    public_id = "reference_image" if idx == 0 else f"reference_image_{idx + 1}"
                    response = await asyncio.to_thread(
                        upload_and_moderate_image,
                        ref_path,
                        folder=f"agnes_video_tool/{task_id}",
                        public_id=public_id,
                        skip_local_scan=True,
                    )
                    secure_url = response.get("secure_url", "")
                    if secure_url:
                        ref_urls.append(secure_url)
                if ref_urls:
                    db_task.first_img_url = ref_urls[0]
                    if len(ref_urls) > 1:
                        db_task.second_img_url = ref_urls[1]
                    db_task.parameters = {
                        **(db_task.parameters or {}),
                        "reference_image_urls": ref_urls,
                    }
                    await db.commit()
            except HTTPException as he:
                await _fail_and_refund_task(db, task_id, he.detail)
                raise
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[Cloudinary] Failed to upload image gen reference: {e}")

        if await _is_user_cancelled():
            raise asyncio.CancelledError("Cancelled before image API call")

        async def _run_cancellable(awaitable):
            gen_task = asyncio.ensure_future(awaitable)
            cancel_wait_task = asyncio.create_task(cancel_event.wait())
            try:
                while not gen_task.done():
                    await asyncio.wait(
                        {gen_task, cancel_wait_task},
                        timeout=0.3,
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                    if await _is_user_cancelled():
                        gen_task.cancel()
                        raise asyncio.CancelledError("Cancelled during image generation")
                return await gen_task
            finally:
                cancel_wait_task.cancel()

        async def _safe_generate_single(slot_prompt: str, slot_refs: List[str]) -> BaseException | ImageOutput:
            try:
                return await image_api.generate_single_image(
                    prompt=slot_prompt,
                    reference_image_paths=slot_refs,
                    size=resolved_size,
                    ratio=resolved_ratio,
                )
            except BaseException as exc:
                return exc

        effective_slots: List[ClothingBatchSlot]
        if batch_slots and len(batch_slots) == num_images:
            effective_slots = batch_slots
        else:
            prompts_for_batch = (
                generation_prompts
                if generation_prompts and len(generation_prompts) == num_images
                else [generation_prompt] * num_images
            )
            effective_slots = [
                ClothingBatchSlot(
                    prompt=p,
                    label=stored_prompt if num_images == 1 else f"{stored_prompt} ({i + 1}/{num_images})",
                    slot_type="image",
                    uses_model=True,
                )
                for i, p in enumerate(prompts_for_batch)
            ]

        garment_refs = (
            [ref_paths[i] for i in garment_ref_indices if 0 <= i < len(ref_paths)]
            if garment_ref_indices is not None
            else list(ref_paths)
        )
        model_refs = list(ref_paths)
        needs_anchor_lock = (
            not has_custom_model_ref
            and num_images > 1
            and any(s.uses_model and s.locked_prompt for s in effective_slots)
        )

        slot_results: dict[int, BaseException | ImageOutput] = {}
        anchor_temp_path: Optional[str] = None

        if needs_anchor_lock:
            anchor_candidates = [idx for idx, s in enumerate(effective_slots) if s.slot_type == "on_model"]
            for anchor_idx in anchor_candidates:
                anchor_slot = effective_slots[anchor_idx]
                anchor_res = await _run_cancellable(
                    _safe_generate_single(anchor_slot.prompt, model_refs)
                )
                slot_results[anchor_idx] = anchor_res
                if isinstance(anchor_res, ImageOutput):
                    anchor_ext = anchor_res.ext or "png"
                    candidate_path = os.path.join(
                        UPLOAD_DIR, f"tmp_anchor_{task_id}_{uuid.uuid4().hex[:6]}.{anchor_ext}"
                    )
                    try:
                        await asyncio.to_thread(anchor_res.save, candidate_path)
                        if os.path.exists(candidate_path) and os.path.getsize(candidate_path) > 0:
                            temp_cleanup_paths.append(candidate_path)
                            anchor_temp_path = candidate_path
                    except Exception as save_err:
                        logger.warning(f"[ClothingPhotoshoot] Failed to persist anchor model ref: {save_err}")
                    break

        remaining_indices = [idx for idx in range(len(effective_slots)) if idx not in slot_results]
        if remaining_indices:
            locked_model_refs = (
                garment_refs[: MAX_IMAGE_REFERENCES - 1] + [anchor_temp_path]
                if anchor_temp_path
                else model_refs
            )

            def _resolve_slot_call(slot: ClothingBatchSlot) -> tuple[str, List[str]]:
                if not slot.uses_model:
                    return slot.prompt, garment_refs
                if not has_custom_model_ref and anchor_temp_path and slot.locked_prompt:
                    return slot.locked_prompt, locked_model_refs
                return slot.prompt, model_refs

            async def _run_remaining_batch():
                return await asyncio.gather(
                    *[
                        _safe_generate_single(*_resolve_slot_call(effective_slots[idx]))
                        for idx in remaining_indices
                    ]
                )

            remaining_outputs = await _run_cancellable(_run_remaining_batch())
            for idx, item in zip(remaining_indices, remaining_outputs):
                slot_results[idx] = item

        valid_entries: List[tuple[ClothingBatchSlot, ImageOutput]] = []
        first_error: Optional[Exception] = None
        for idx in range(len(effective_slots)):
            item = slot_results.get(idx)
            if isinstance(item, ImageOutput):
                valid_entries.append((effective_slots[idx], item))
            elif isinstance(item, Exception) and first_error is None:
                first_error = item

        if not valid_entries:
            raise first_error or RuntimeError("Image generation returned no outputs")

        if await _is_user_cancelled():
            raise asyncio.CancelledError("Cancelled before saving image")

        if len(valid_entries) < num_images:
            failed_count = num_images - len(valid_entries)
            unit_cost = spec.credit_cost // max(1, num_images)
            partial_refund = failed_count * unit_cost
            if partial_refund > 0:
                await adjust_user_credits(
                    db=db,
                    user_id=current_user.id,
                    amount=partial_refund,
                    action="add",
                    reason=f"Partial batch refund ({failed_count} of {num_images} image(s) failed)",
                    actor="system",
                    idempotency_key=f"partial-refund:{task_id}",
                )
                db_task.credits_charged = max(0, db_task.credits_charged - partial_refund)

        async def _upload_generated_output(
            idx: int, slot: ClothingBatchSlot, item_out: ImageOutput
        ) -> tuple[Optional[str], Optional[str], str, str, ClothingBatchSlot]:
            c_url = ""
            if cloudinary.config().cloud_name:
                try:
                    logger.info(
                        f"[Cloudinary] Uploading generated image {idx + 1}/{len(valid_entries)} for task {task_id}..."
                    )
                    upload_source = item_out.data
                    if item_out.fmt == "b64":
                        upload_source = f"data:image/{item_out.ext or 'png'};base64,{item_out.data}"
                    pub_id = "generated_image" if idx == 0 else f"generated_image_{idx + 1}"
                    c_res = await asyncio.to_thread(
                        cloudinary.uploader.upload,
                        upload_source,
                        folder=f"agnes_video_tool/{task_id}",
                        public_id=pub_id,
                        overwrite=True,
                        invalidate=True,
                    )
                    c_url = c_res.get("secure_url", "")
                    if c_url:
                        logger.info(f"[Cloudinary] Generated image uploaded successfully: {c_url}")
                except Exception as ce:
                    logger.error(f"[Cloudinary] Failed to upload generated image {idx + 1}: {ce}")
            item_url = c_url or (item_out.data if item_out.fmt == "url" else None)
            item_b64 = None if c_url else (item_out.data if item_out.fmt == "b64" else None)
            item_fmt = "url" if item_url else item_out.fmt
            return item_url, item_b64, item_fmt, item_out.ext, slot

        uploaded_results = await asyncio.gather(
            *[
                _upload_generated_output(idx, slot, out)
                for idx, (slot, out) in enumerate(valid_entries)
            ]
        )

        if await _is_user_cancelled():
            raise asyncio.CancelledError("Cancelled before completing image task")

        primary_url, primary_b64, primary_fmt, primary_ext, _ = uploaded_results[0]
        all_urls = [u for (u, _, _, _, _) in uploaded_results if u]
        if all_urls:
            db_task.parameters = {
                **(db_task.parameters or {}),
                "generated_image_urls": all_urls,
                "generated_shot_labels": [slot.label for (_, _, _, _, slot) in uploaded_results],
                "generated_count": len(uploaded_results),
            }

        await update_task(db, db_task, TaskUpdate(
            status="completed",
            video_url=primary_url or "",
        ))

    except HTTPException:
        raise
    except asyncio.CancelledError:
        logger.warning(f"[ImageGen] Task {task_id} cancelled — refunding credits")
        await asyncio.shield(_safe_fail_and_refund(task_id, "Cancelled by user", actor="user"))
        raise HTTPException(status_code=499, detail="Generation cancelled by user")
    except Exception as e:
        logger.error(f"[ImageGen] Failed: {e}")
        await asyncio.shield(_safe_fail_and_refund(task_id, str(e), actor="system"))
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        active_image_tasks.pop(task_id, None)
        cancelled_task_ids.discard(cancel_key)
        _cleanup_temp_files(ref_paths + temp_cleanup_paths)

    return {
        "ok": True,
        "task_id": task_id,
        "format": primary_fmt,
        "ext": primary_ext,
        "url": primary_url,
        "base64": primary_b64,
        "images": [
            {
                "url": u,
                "base64": b,
                "format": f,
                "ext": e,
                "label": slot.label,
                "shot_type": slot.slot_type,
            }
            for (u, b, f, e, slot) in uploaded_results
        ],
        "requested_count": num_images,
        "generated_count": len(uploaded_results),
        "aspect_ratio": resolved_ratio,
        "prompt_summary": stored_prompt,
    }


@router.post("/image")
async def create_image_task(
    request: Request,
    prompt: str = Form(...),
    size: str = Form("1024x1024"),
    resolution: Optional[str] = Form(None),
    aspect_ratio: Optional[str] = Form(None),
    image_model: Optional[str] = Form(None),
    client_task_id: Optional[str] = Form(None),
    reference_images: List[UploadFile] = File(default=[]),
    reference_image: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Synchronously generate an image (t2i or i2i) with immediate cancel & refund support."""
    effective_size = resolution or size
    uploaded_refs: List[UploadFile] = [
        f for f in (reference_images or []) if f is not None and bool(f.filename)
    ]
    if reference_image is not None and reference_image.filename:
        uploaded_refs.append(reference_image)

    await validate_prompt_safety_async(
        prompt,
        "Prompt",
        has_reference_image=len(uploaded_refs) > 0,
        context="image",
    )

    return await _run_image_generation_task(
        request=request,
        generation_prompt=prompt,
        stored_prompt=prompt,
        size=effective_size,
        aspect_ratio=aspect_ratio,
        image_model=image_model,
        client_task_id=client_task_id,
        uploaded_refs=uploaded_refs,
        extra_parameters={"tool": "image"},
        current_user=current_user,
        db=db,
    )


@router.post("/clothing-photoshoot")
async def create_clothing_photoshoot_task(
    request: Request,
    workflow: str = Form("flat_lay_to_model"),
    model_category: str = Form("female"),
    framing: str = Form("three_quarter"),
    pose: str = Form("standing_front"),
    scene_id: str = Form("studio_white"),
    custom_notes: Optional[str] = Form(None),
    aspect_ratio: str = Form("auto"),
    num_images: int = Form(1),
    image_model: Optional[str] = Form("agnes-image-2.0-flash"),
    client_task_id: Optional[str] = Form(None),
    main_garment: Optional[UploadFile] = File(None),
    secondary_garment: Optional[UploadFile] = File(None),
    model_reference: Optional[UploadFile] = File(None),
    reference_images: List[UploadFile] = File(default=[]),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate commercial garment photography (On-Model, Ghost Mannequin, or Backdrop Swap)."""
    normalized_cat = model_category.strip().lower()
    if custom_notes and custom_notes.strip():
        await validate_prompt_safety_async(
            custom_notes,
            "Styling Notes",
            has_reference_image=True,
            context="clothing_photoshoot",
            is_minor_category=normalized_cat.startswith("kids"),
        )

    normalized_wf = workflow.strip().lower()
    if normalized_wf not in SUPPORTED_WORKFLOWS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported workflow '{workflow}'. Allowed: {', '.join(sorted(SUPPORTED_WORKFLOWS))}.",
        )

    uploaded_refs: List[UploadFile] = []
    garment_ref_indices: List[int] = []
    if main_garment is not None and main_garment.filename:
        garment_ref_indices.append(len(uploaded_refs))
        uploaded_refs.append(main_garment)
    has_secondary = bool(secondary_garment is not None and secondary_garment.filename)
    if has_secondary and secondary_garment is not None:
        garment_ref_indices.append(len(uploaded_refs))
        uploaded_refs.append(secondary_garment)
    has_model_ref = bool(model_reference is not None and model_reference.filename)
    if has_model_ref and model_reference is not None:
        uploaded_refs.append(model_reference)
    for extra in (reference_images or []):
        if extra is not None and bool(extra.filename):
            garment_ref_indices.append(len(uploaded_refs))
            uploaded_refs.append(extra)

    if not uploaded_refs:
        raise HTTPException(status_code=400, detail="Please upload at least one garment or apparel photo.")

    if not has_secondary and len(uploaded_refs) > 1 and not has_model_ref:
        has_secondary = True

    normalized_scene = scene_id.strip().lower()
    if normalized_scene == "custom" and not (custom_notes and custom_notes.strip()):
        raise HTTPException(
            status_code=400,
            detail="Please describe your custom background or environment.",
        )

    batch_slots, summary = build_clothing_batch_plan(
        num_images=num_images,
        workflow=normalized_wf,
        model_category=model_category.strip().lower(),
        framing=framing.strip().lower(),
        pose=pose.strip().lower(),
        scene_id=normalized_scene,
        custom_notes=custom_notes,
        has_secondary_garment=has_secondary,
        has_custom_model_ref=has_model_ref,
    )
    generation_prompt = batch_slots[0].prompt
    stored_summary = f"{summary} — {custom_notes.strip()[:80]}" if (custom_notes and custom_notes.strip()) else summary

    locked_model = "agnes-image-2.0-flash"
    raw_ratio = (aspect_ratio or "auto").strip().lower()
    auto_match = raw_ratio == "auto"
    explicit_ratio = None if auto_match else aspect_ratio.strip()
    mapped_size = _RATIO_TO_SIZE_MAP.get(explicit_ratio or "3:4", "768x1024")

    return await _run_image_generation_task(
        request=request,
        generation_prompt=generation_prompt,
        stored_prompt=stored_summary,
        size=mapped_size,
        aspect_ratio=explicit_ratio,
        image_model=locked_model,
        client_task_id=client_task_id,
        uploaded_refs=uploaded_refs,
        extra_parameters={
            "tool": "clothing_photoshoot",
            "workflow": normalized_wf,
            "model_category": model_category.strip().lower(),
            "framing": framing.strip().lower(),
            "pose": pose.strip().lower(),
            "scene_id": normalized_scene,
        },
        current_user=current_user,
        db=db,
        auto_match_ratio=auto_match,
        num_images=num_images,
        batch_slots=batch_slots,
        garment_ref_indices=garment_ref_indices,
        has_custom_model_ref=has_model_ref,
    )

@router.post("/simple")
async def create_simple_task(
    request: Request,
    prompt: str = Form(...),
    mode: str = Form("t2v"),
    duration: int = Form(5),
    video_width: int = Form(768),
    video_height: int = Form(1152),
    resolution: Optional[str] = Form(None),
    video_quality: Optional[str] = Form(None),
    seed: Optional[int] = Form(None),
    negative_prompt: Optional[str] = Form(None),
    client_task_id: Optional[str] = Form(None),
    reference_image: UploadFile = File(None),
    end_frame_image: UploadFile = File(None),
    video_model: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create simple video task (Type 1)."""
    # Validate prompt for NSFW / prohibited content (Layer 1 rules + Layer 2 semantic check)
    has_ref_media = bool(
        (reference_image is not None and reference_image.filename)
        or (end_frame_image is not None and end_frame_image.filename)
    )
    await validate_prompt_safety_async(
        prompt,
        "Prompt",
        has_reference_image=has_ref_media,
        context="video",
    )
    validate_prompt_safety(negative_prompt, "Negative prompt")

    if resolution and "x" in resolution:
        try:
            w_str, h_str = resolution.split("x", 1)
            video_width = int(w_str.strip())
            video_height = int(h_str.strip())
        except ValueError:
            pass
    api_key = get_api_key()
    if not api_key:
        raise HTTPException(status_code=400, detail="Please configure API Key first")

    from modules.billing.pricing import resolve_video_spec
    from modules.billing.service import reserve_generation_quota

    spec, denial = resolve_video_spec(
        requested_model=video_model,
        video_quality=video_quality,
        width=video_width,
        height=video_height,
        duration=duration,
        pipeline_type="simple",
        user_plan=current_user.plan,
    )
    if denial:
        status_code = 403 if "Pro" in denial else 400
        raise HTTPException(status_code=status_code, detail=denial)

    video_model_val = spec.model
    video_width, video_height = _hd_dimensions_for_quality(spec.quality, video_width, video_height)

    task_id = await _resolve_task_id(db, client_task_id)
    cancel_key = (str(current_user.id), task_id)
    if cancel_key in cancelled_task_ids or await request.is_disconnected():
        cancelled_task_ids.discard(cancel_key)
        raise HTTPException(status_code=499, detail="Generation cancelled by user")

    dir_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{task_id}"

    # Reserve quota / credits atomically BEFORE uploading media or running Agnes pipeline
    db_task = await reserve_generation_quota(
        db=db,
        user_id=current_user.id,
        spec=spec,
        task_id=task_id,
        task_type="simple",
        prompt=prompt,
        duration_seconds=duration,
        parameters={
            "video_model": video_model_val,
            "mode": mode,
            "video_quality": spec.quality,
        },
        initial_status="pending",
        source_brand=resolve_brand_from_request(request),
    )

    try:
        # Map mode
        video_mode = VideoMode.T2V
        if mode in ("i2v", "ti2vid"):
            video_mode = VideoMode.I2V if mode == "i2v" else VideoMode.TI2VID
        elif mode == "keyframes":
            video_mode = VideoMode.KEYFRAMES

        # Upload & moderate reference image directly to Cloudinary (Strictly Cloudinary URLs, zero base64)
        ref_url = ""
        if reference_image and reference_image.filename:
            ref_local_path = os.path.join(UPLOAD_DIR, f"{task_id}_ref_{reference_image.filename}")
            ref_bytes = await reference_image.read()
            if len(ref_bytes) > 15 * 1024 * 1024:
                await _fail_and_refund_task(db, task_id, "Reference image exceeds 15 MB limit.")
                raise HTTPException(status_code=413, detail="Reference image must be 15 MB or smaller.")
            with open(ref_local_path, "wb") as f:
                f.write(ref_bytes)
            try:
                c_res = await asyncio.to_thread(
                    upload_and_moderate_image,
                    ref_local_path,
                    folder=f"agnes_video_tool/{task_id}",
                    public_id="reference_image"
                )
                ref_url = c_res.get("secure_url", "")
                if not ref_url:
                    raise HTTPException(status_code=500, detail="Failed to obtain Cloudinary URL for reference image")
                logger.info(f"[Cloudinary] Reference image uploaded: {ref_url}")
            except HTTPException as he:
                await _fail_and_refund_task(db, task_id, he.detail)
                raise
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[Cloudinary] Failed to upload reference image: {e}")
                await _fail_and_refund_task(db, task_id, f"Failed to upload reference image: {e}")
                raise HTTPException(status_code=500, detail=f"Failed to upload reference image: {e}")
            finally:
                if os.path.exists(ref_local_path):
                    try:
                        os.remove(ref_local_path)
                    except Exception:
                        pass

        # Upload & moderate end frame image directly to Cloudinary (keyframes mode)
        end_url = ""
        if end_frame_image and end_frame_image.filename:
            end_local_path = os.path.join(UPLOAD_DIR, f"{task_id}_end_{end_frame_image.filename}")
            end_bytes = await end_frame_image.read()
            if len(end_bytes) > 15 * 1024 * 1024:
                await _fail_and_refund_task(db, task_id, "End frame image exceeds 15 MB limit.")
                raise HTTPException(status_code=413, detail="End frame image must be 15 MB or smaller.")
            with open(end_local_path, "wb") as f:
                f.write(end_bytes)
            try:
                c_res = await asyncio.to_thread(
                    upload_and_moderate_image,
                    end_local_path,
                    folder=f"agnes_video_tool/{task_id}",
                    public_id="end_frame_image"
                )
                end_url = c_res.get("secure_url", "")
                if not end_url:
                    raise HTTPException(status_code=500, detail="Failed to obtain Cloudinary URL for end frame image")
                logger.info(f"[Cloudinary] End frame image uploaded: {end_url}")
            except HTTPException as he:
                await _fail_and_refund_task(db, task_id, he.detail)
                raise
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[Cloudinary] Failed to upload end frame image: {e}")
                await _fail_and_refund_task(db, task_id, f"Failed to upload end frame image: {e}")
                raise HTTPException(status_code=500, detail=f"Failed to upload end frame image: {e}")
            finally:
                if os.path.exists(end_local_path):
                    try:
                        os.remove(end_local_path)
                    except Exception:
                        pass

        if ref_url or end_url:
            db_task.first_img_url = ref_url or None
            db_task.second_img_url = end_url or None
            await db.commit()

        state = SimpleVideoTask(
            task_id=task_id,
            creative_name=f"simple_{task_id}",
            prompt=prompt,
            mode=video_mode,
            duration=duration,
            video_width=video_width,
            video_height=video_height,
            seed=seed,
            negative_prompt=negative_prompt,
            reference_image=ref_url,
            end_frame_image=end_url,
            reference_cloudinary_url=ref_url,
            end_frame_cloudinary_url=end_url,
            video_model=video_model_val,
            video_quality=spec.quality,
        )

        if cancel_key in cancelled_task_ids or await request.is_disconnected():
            raise asyncio.CancelledError("Request cancelled before pipeline start")

        pipeline = _create_pipeline_for_type(TaskType.SIMPLE, api_key, task_id, dir_name, video_model=video_model_val)
        active_pipelines[task_id] = pipeline
        pipeline.progress_callback = _make_progress_callback(task_id)

        asyncio.create_task(_run_pipeline(pipeline, state))
    except HTTPException:
        raise
    except asyncio.CancelledError:
        cancelled_task_ids.discard(cancel_key)
        await asyncio.shield(_safe_fail_and_refund(task_id, "Request cancelled before pipeline start", actor="user"))
        raise HTTPException(status_code=499, detail="Generation cancelled by user")
    except Exception as e:
        logger.error(f"[Simple] Failed after reservation for task {task_id}: {e}", exc_info=True)
        await asyncio.shield(_safe_fail_and_refund(task_id, str(e), actor="system"))
        raise HTTPException(status_code=500, detail=str(e))
    logger.info(f"[Simple] Task created: {task_id}, model={video_model_val}, quality={spec.quality}, mode={mode}, duration={duration}s")
    return {"ok": True, "task_id": task_id, "dir_name": dir_name}



@router.post("/creative")
async def create_creative_task(
    request: Request,
    idea: str = Form(...),
    creative_name: str = Form(""),
    user_requirement: str = Form("3 scenes, 10 seconds per scene, cinematic"),
    style: str = Form("cinematic realistic style"),
    chaining_mode: str = Form("keyframes"),
    video_width: int = Form(768),
    video_height: int = Form(1152),
    video_duration: int = Form(5),
    reference_image: UploadFile = File(None),
    end_frame_images: list | None = None,
    use_custom_end_frames: bool = Form(False),
    generate_end_frames_from_ref: bool = Form(False),
    # v2.0 audio configuration
    audio_enabled: bool = Form(True),
    audio_voice: str = Form("zh-CN-XiaoxiaoNeural"),
    audio_rate: str = Form("+0%"),
    subtitle_font: str = Form("Roboto-Bold.ttf"),
    subtitle_color: str = Form("white"),
    subtitle_fontsize: int = Form(48),
    subtitle_position: str = Form("bottom"),
    subtitle_stroke_color: str = Form("black"),
    subtitle_stroke_width: int = Form(2),
    subtitle_bg_color: str = Form("black@0.5"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create creative long video task (Type 2)."""
    # Validate all prompt-bearing fields for NSFW / prohibited content
    has_ref_media = bool(reference_image is not None and reference_image.filename)
    combined_creative = f"{idea.strip()}\nStyle: {style.strip()}" if style and style.strip() else idea
    await validate_prompt_safety_async(
        combined_creative,
        "Idea / Style",
        has_reference_image=has_ref_media,
        context="creative_video",
    )
    validate_prompt_safety(user_requirement, "User Requirements")
    validate_prompt_safety(creative_name, "Project Title")

    api_key = get_api_key()
    if not api_key:
        raise HTTPException(status_code=400, detail="Please configure API Key first")

    task_id = uuid.uuid4().hex[:12]
    name = creative_name.strip() if creative_name else f"video_{task_id}"
    dir_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{task_id}"

    # Parse duration
    parsed_duration = _parse_duration(user_requirement)

    from modules.billing.pricing import resolve_video_spec
    from modules.billing.service import reserve_generation_quota

    spec, denial = resolve_video_spec(
        requested_model=None,
        video_quality=None,
        width=video_width,
        height=video_height,
        duration=parsed_duration,
        pipeline_type="creative",
        user_plan=current_user.plan,
    )
    if denial:
        status_code = 403 if "Pro" in denial else 400
        raise HTTPException(status_code=status_code, detail=denial)

    # Build audio configuration
    subtitle_style = SubtitleStyle(
        font=subtitle_font,
        color=subtitle_color,
        fontsize=subtitle_fontsize,
        position=_build_position(subtitle_position),
        stroke_color=subtitle_stroke_color,
        stroke_width=subtitle_stroke_width,
        bg_color=_parse_bg_color(subtitle_bg_color),
    )
    audio_config = AudioConfig(
        enabled=audio_enabled,
        voice=audio_voice,
        rate=audio_rate,
        subtitle_style=subtitle_style,
    )

    state = CreativeVideoTask(
        task_id=task_id,
        creative_name=name,
        idea=idea,
        user_requirement=user_requirement,
        style=style,
        chaining_mode=chaining_mode,
        video_width=video_width,
        video_height=video_height,
        video_duration=parsed_duration,
        use_custom_end_frames=use_custom_end_frames,
        generate_end_frames_from_ref=generate_end_frames_from_ref,
        audio_config=audio_config,
    )

    logger.info(f"[Pipeline] Parsed video_duration={parsed_duration}s from user_requirement={user_requirement!r}")

    # Handle reference image upload
    if reference_image and reference_image.filename:
        upload_path = os.path.join(UPLOAD_DIR, f"{task_id}_ref_{reference_image.filename}")
        with open(upload_path, "wb") as f:
            f.write(await reference_image.read())
        try:
            await validate_image_safety_async(upload_path, "Reference image")
        except HTTPException:
            if os.path.exists(upload_path):
                try:
                    os.remove(upload_path)
                except Exception:
                    pass
            raise
        state.reference_image = upload_path

    # Reserve quota / credits and save to database
    await reserve_generation_quota(
        db=db,
        user_id=current_user.id,
        spec=spec,
        task_id=task_id,
        task_type="creative",
        prompt=idea,
        duration_seconds=parsed_duration,
        first_img_url=state.reference_image,
        initial_status="pending",
        source_brand=resolve_brand_from_request(request),
    )

    try:
        pipeline = _create_pipeline_for_type(TaskType.CREATIVE, api_key, task_id, dir_name)
        active_pipelines[task_id] = pipeline
        pipeline.progress_callback = _make_progress_callback(task_id)

        asyncio.create_task(_run_pipeline(pipeline, state))
    except asyncio.CancelledError:
        await asyncio.shield(_safe_fail_and_refund(task_id, "Request cancelled before pipeline start", actor="system"))
        raise
    except Exception as e:
        await asyncio.shield(_safe_fail_and_refund(task_id, str(e), actor="system"))
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True, "task_id": task_id, "dir_name": dir_name}


@router.post("/manuscript")
async def create_manuscript_task(
    request: Request,
    manuscript_text: str = Form(...),
    creative_name: str = Form(""),
    video_width: int = Form(768),
    video_height: int = Form(1152),
    video_duration: int = Form(10),
    # v2.0 audio configuration
    audio_enabled: bool = Form(True),
    audio_voice: str = Form("zh-CN-XiaoxiaoNeural"),
    audio_rate: str = Form("+0%"),
    subtitle_font: str = Form("Roboto-Bold.ttf"),
    subtitle_color: str = Form("white"),
    subtitle_fontsize: int = Form(48),
    subtitle_position: str = Form("bottom"),
    subtitle_stroke_color: str = Form("black"),
    subtitle_stroke_width: int = Form(2),
    subtitle_bg_color: str = Form("black@0.5"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create manuscript long video task (Type 3)."""
    if not manuscript_text.strip():
        raise HTTPException(status_code=400, detail="Manuscript content cannot be empty")

    # Validate manuscript script and title for NSFW / prohibited content
    await validate_prompt_safety_async(
        manuscript_text,
        "Manuscript Script",
        context="manuscript_video",
    )
    validate_prompt_safety(creative_name, "Title / Prompt")

    api_key = get_api_key()
    if not api_key:
        raise HTTPException(status_code=400, detail="Please configure API Key first")

    from modules.billing.pricing import resolve_video_spec
    from modules.billing.service import reserve_generation_quota

    spec, denial = resolve_video_spec(
        requested_model=None,
        video_quality=None,
        width=video_width,
        height=video_height,
        duration=video_duration,
        pipeline_type="manuscript",
        user_plan=current_user.plan,
    )
    if denial:
        status_code = 403 if "Pro" in denial else 400
        raise HTTPException(status_code=status_code, detail=denial)

    task_id = uuid.uuid4().hex[:12]
    name = creative_name.strip() if creative_name else f"manuscript_{task_id}"
    dir_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{task_id}"

    # Build audio configuration
    subtitle_style = SubtitleStyle(
        font=subtitle_font,
        color=subtitle_color,
        fontsize=subtitle_fontsize,
        position=_build_position(subtitle_position),
        stroke_color=subtitle_stroke_color,
        stroke_width=subtitle_stroke_width,
        bg_color=_parse_bg_color(subtitle_bg_color),
    )
    audio_config = AudioConfig(
        enabled=audio_enabled,
        voice=audio_voice,
        rate=audio_rate,
        subtitle_style=subtitle_style,
    )

    state = ManuscriptVideoTask(
        task_id=task_id,
        creative_name=name,
        manuscript_text=manuscript_text.strip(),
        video_width=video_width,
        video_height=video_height,
        video_duration=video_duration,
        audio_config=audio_config,
    )

    # Reserve quota / credits and save to database
    await reserve_generation_quota(
        db=db,
        user_id=current_user.id,
        spec=spec,
        task_id=task_id,
        task_type="manuscript",
        prompt=manuscript_text,
        duration_seconds=video_duration,
        initial_status="pending",
        source_brand=resolve_brand_from_request(request),
    )

    try:
        pipeline = _create_pipeline_for_type(TaskType.MANUSCRIPT, api_key, task_id, dir_name)
        active_pipelines[task_id] = pipeline
        pipeline.progress_callback = _make_progress_callback(task_id)

        asyncio.create_task(_run_pipeline(pipeline, state))
    except asyncio.CancelledError:
        await asyncio.shield(_safe_fail_and_refund(task_id, "Request cancelled before pipeline start", actor="system"))
        raise
    except Exception as e:
        await asyncio.shield(_safe_fail_and_refund(task_id, str(e), actor="system"))
        raise HTTPException(status_code=500, detail=str(e))
    logger.info(f"[Manuscript] Task created: {task_id}, text_len={len(manuscript_text)}")
    return {"ok": True, "task_id": task_id, "dir_name": dir_name}


@router.post("")
async def create_task_legacy(
    request: Request,
    idea: str = Form(...),
    creative_name: str = Form(""),
    user_requirement: str = Form("3 scenes, 10 seconds per scene, cinematic"),
    style: str = Form("cinematic realistic style"),
    chaining_mode: str = Form("keyframes"),
    video_width: int = Form(768),
    video_height: int = Form(1152),
    reference_image: UploadFile = File(None),
    end_frame_images: list | None = None,
    use_custom_end_frames: bool = Form(False),
    generate_end_frames_from_ref: bool = Form(False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Backward compatibility for legacy endpoint, maps to create_creative_task."""
    return await create_creative_task(
        request=request,
        idea=idea,
        creative_name=creative_name,
        user_requirement=user_requirement,
        style=style,
        chaining_mode=chaining_mode,
        video_width=video_width,
        video_height=video_height,
        reference_image=reference_image,
        end_frame_images=end_frame_images,
        use_custom_end_frames=use_custom_end_frames,
        generate_end_frames_from_ref=generate_end_frames_from_ref,
        # Provide default audio/subtitle values (legacy endpoint does not pass these parameters)
        audio_enabled=True,
        audio_voice="zh-CN-XiaoxiaoNeural",
        audio_rate="+0%",
        subtitle_font="Roboto-Bold.ttf",
        subtitle_color="white",
        subtitle_fontsize=48,
        subtitle_position="bottom",
        subtitle_stroke_color="black",
        subtitle_stroke_width=2,
        subtitle_bg_color="black@0.5",
        current_user=current_user,
        db=db
    )


# ═══════════════════════════════════════════════════
# Task Control Endpoints (Resume, Stop)
# ═══════════════════════════════════════════════════

@router.post("/{task_id}/resume")
async def resume_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import get_task_by_internal_id
    db_task = await get_task_by_internal_id(db, task_id)
    if not db_task or db_task.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to resume this task")

    if db_task.status == "failed" or db_task.refunded_at is not None:
        raise HTTPException(status_code=400, detail="Failed tasks were refunded. Please start a new generation.")

    api_key = get_api_key()
    if not api_key:
        raise HTTPException(status_code=400, detail="Please configure API Key first")

    if task_id in active_pipelines:
        existing = active_pipelines[task_id]
        if existing._stop_event.is_set():
            logger.info(f"[Resume] Replacing stopped pipeline for task {task_id}")
            del active_pipelines[task_id]
        else:
            raise HTTPException(status_code=400, detail="Task is already running")

    dir_name = _find_dir_name(task_id)
    tm = TaskManager(task_id, dir_name=dir_name)
    state = tm.load()
    if not state:
        raise HTTPException(status_code=404, detail="Task not found")

    if state.status == StepStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="Task is already completed")

    logger.info(f"[Resume] Starting resume for task {task_id}, type={state.task_type}, status={state.status}")

    # v2.0: Select corresponding pipeline based on task_type
    pipeline = _create_pipeline_for_type(
        state.task_type,
        api_key,
        task_id,
        dir_name,
        video_model=getattr(state, "video_model", None),
    )
    active_pipelines[task_id] = pipeline
    pipeline.progress_callback = _make_progress_callback(task_id)

    asyncio.create_task(_run_pipeline(pipeline, state))
    return {"ok": True, "task_id": task_id, "dir_name": dir_name}


@router.post("/{task_id}/stop")
async def stop_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import get_task_by_internal_id
    db_task = await get_task_by_internal_id(db, task_id)
    if db_task and db_task.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to stop this task")

    if db_task and db_task.status == "completed":
        raise HTTPException(status_code=400, detail="Task already completed")

    cancel_key = (str(current_user.id), task_id)
    cancelled_task_ids.add(cancel_key)

    stopped_any = False

    # 1. Signal active synchronous image task if running
    img_cancel_ev = active_image_tasks.get(task_id)
    if img_cancel_ev is not None:
        img_cancel_ev.set()
        stopped_any = True

    # 2. Signal active video pipeline if running
    if task_id in active_pipelines:
        pipeline = active_pipelines[task_id]
        pipeline.stop()
        stopped_any = True

        dir_name = _find_dir_name(task_id)
        tm = TaskManager(task_id, dir_name=dir_name)
        state = tm.load()
        if state and state.status in (StepStatus.PENDING, StepStatus.RUNNING):
            tm.update_state(status=StepStatus.FAILED)
            logger.info(f"[Stop] Task {task_id} status -> failed (stop requested)")

    # 3. Immediately fail & refund held credits if the DB task exists and is still pending/running
    if db_task and db_task.status in ("pending", "running"):
        await _safe_fail_and_refund(task_id, "Stopped by user", actor="user")
        stopped_any = True

    logger.info(f"[Stop] Task {task_id} stop processed (stopped_any={stopped_any})")
    return {"ok": True, "task_id": task_id, "stopped": stopped_any}


# ═══════════════════════════════════════════════════
# Video Streaming Endpoint
# ═══════════════════════════════════════════════════

@video_router.get("/{task_id}")
async def serve_video(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import get_task_by_internal_id
    db_task = await get_task_by_internal_id(db, task_id)
    if not db_task or db_task.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this video")

    dir_name = _find_dir_name(task_id)
    task_dir = os.path.join(get_working_dir(), dir_name)
    video_path = os.path.join(task_dir, "final_video.mp4")
    if not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="Video not found")
    return FileResponse(video_path, media_type="video/mp4")


@router.get("/{task_id}")
async def get_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import get_task_by_internal_id
    db_task = await get_task_by_internal_id(db, task_id)
    if not db_task or db_task.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this task")

    if db_task.task_type == "image":
        params = db_task.parameters or {}
        ref_urls = params.get("reference_image_urls") or (
            [db_task.first_img_url] if db_task.first_img_url else []
        )
        return {
            "task_id": db_task.task_id,
            "task_type": "image",
            "status": db_task.status,
            "prompt": db_task.prompt,
            "final_video_file": db_task.video_url,
            "reference_image_urls": ref_urls,
            "tool": params.get("tool") or "image",
            "workflow": params.get("workflow"),
            "model_category": params.get("model_category"),
            "scene_id": params.get("scene_id"),
            "dir_name": db_task.task_id,
            "ok": True
        }

    dir_name = _find_dir_name(task_id)
    tm = TaskManager(task_id, dir_name=dir_name)
    state = tm.load()
    if not state:
        raise HTTPException(status_code=404, detail="Task not found")
    data = state.model_dump()
    data["dir_name"] = dir_name
    data["ok"] = True
    return data

# ═══════════════════════════════════════════════════
# Admin Endpoints
# ═══════════════════════════════════════════════════

@router.get("/admin/all", response_model=list[schemas.TaskRead])
async def admin_list_all_tasks(
    limit: int = 50,
    offset: int = 0,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db)
):
    """Admin-only endpoint to view all tasks across all users."""
    return await crud.list_all_tasks(db, limit=limit, offset=offset)
