"""
FastAPI Admin Router — Amberly Digital
Provides comprehensive admin telemetry, user management, credit allocations, and task monitoring.
"""

import os
import uuid
import base64
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Any, Dict

from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, Header, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, or_, desc, asc, cast, Text

from db.database import get_db
from modules.users.models import User, UserRole
from modules.tasks.models import Task
from modules.billing.models import CreditTransaction
from modules.billing.schemas import AdminCreditAdjustmentRequest, AdminPlanUpdateRequest
from modules.billing.service import adjust_user_credits, set_user_plan

logger = logging.getLogger(__name__)

router = APIRouter()

# Admin secret key loaded strictly from environment (no hardcoded fallbacks)
_admin_secret_env = os.getenv("ADMIN_SECRET", "").strip()
ADMIN_SECRETS = {_admin_secret_env} if _admin_secret_env else set()


async def verify_admin_access(
    request: Request,
    x_admin_key: Optional[str] = Header(None, alias="x-admin-key"),
    db: AsyncSession = Depends(get_db)
) -> bool:
    """
    Verify admin request via x-admin-key, Authorization header (Bearer or Basic),
    or JWT session token for user with admin role.
    """
    # 1. Check custom header x-admin-key
    if x_admin_key and x_admin_key in ADMIN_SECRETS:
        return True

    # 2. Check Authorization header
    auth_header = request.headers.get("Authorization")
    if auth_header:
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
            if token in ADMIN_SECRETS:
                return True
            # Check if token is a valid JWT with role == admin
            try:
                from modules.auth.service import verify_access_token
                from modules.users.crud import get_user_by_id
                payload = verify_access_token(token)
                user_id = payload.get("user_id")
                if user_id:
                    user = await get_user_by_id(db, uuid.UUID(user_id))
                    if user and user.role == UserRole.ADMIN and user.is_active:
                        return True
            except Exception:
                pass

        elif auth_header.startswith("Basic "):
            try:
                b64_creds = auth_header[6:].strip()
                decoded = base64.b64decode(b64_creds).decode("utf-8")
                username, password = decoded.split(":", 1)
                if username == "admin" and password in ADMIN_SECRETS:
                    return True
            except Exception:
                pass

    # 3. Check access_token cookie
    access_token = request.cookies.get("access_token")
    if access_token:
        try:
            from modules.auth.service import verify_access_token
            from modules.users.crud import get_user_by_id
            payload = verify_access_token(access_token)
            user_id = payload.get("user_id")
            if user_id:
                user = await get_user_by_id(db, uuid.UUID(user_id))
                if user and user.role == UserRole.ADMIN and user.is_active:
                    return True
        except Exception:
            pass

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unauthorized: Admin secret or credentials required."
    )


# ═══════════════════════════════════════════════════
# 1. System & Global Stats
# ═══════════════════════════════════════════════════

@router.get("/stats")
async def get_admin_stats(
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    try:
        # Total users
        total_users_res = await db.execute(select(func.count(User.id)))
        total_users = total_users_res.scalar_one() or 0

        # Total tasks
        total_tasks_res = await db.execute(select(func.count(Task.id)))
        total_tasks = total_tasks_res.scalar_one() or 0

        # Completed tasks
        completed_tasks_res = await db.execute(
            select(func.count(Task.id)).where(Task.status == "completed")
        )
        completed_tasks = completed_tasks_res.scalar_one() or 0

        # Failed tasks
        failed_tasks_res = await db.execute(
            select(func.count(Task.id)).where(Task.status == "failed")
        )
        failed_tasks = failed_tasks_res.scalar_one() or 0

        # Image tasks
        image_tasks_res = await db.execute(
            select(func.count(Task.id)).where(
                or_(Task.task_type == "image", Task.task_type == "t2i", Task.task_type == "i2i")
            )
        )
        image_tasks = image_tasks_res.scalar_one() or 0
        video_tasks = max(0, total_tasks - image_tasks)

        # Total credits granted across active wallets
        total_credits_res = await db.execute(select(func.sum(User.credits)))
        total_credits = total_credits_res.scalar_one() or 0

        users_brand_res = await db.execute(
            select(User.source_brand, func.count(User.id)).group_by(User.source_brand)
        )
        users_by_brand = {brand or "amberlydigital": cnt for brand, cnt in users_brand_res.all()}

        tasks_brand_res = await db.execute(
            select(Task.source_brand, func.count(Task.id)).group_by(Task.source_brand)
        )
        tasks_by_brand = {brand or "amberlydigital": cnt for brand, cnt in tasks_brand_res.all()}

        stats_data = {
            "totalUsers": total_users,
            "totalTasks": total_tasks,
            "imageTasks": image_tasks,
            "videoTasks": video_tasks,
            "completedTasks": completed_tasks,
            "failedTasks": failed_tasks,
            "totalCreditsGranted": total_credits or 0,
            "usersByBrand": users_by_brand,
            "tasksByBrand": tasks_by_brand,
            "backendConnected": True,
        }

        return {
            "success": True,
            "stats": stats_data,
            **stats_data
        }
    except Exception as e:
        logger.error(f"[Admin Stats] Error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to fetch stats: {str(e)}")


# ═══════════════════════════════════════════════════
# 2. Users Directory & Credit Inspection
# ═══════════════════════════════════════════════════

def _clean_media_url(u: Optional[str]) -> str:
    if not u:
        return ""
    if u.startswith("http://") or u.startswith("https://") or u.startswith("data:"):
        return u
    return ""


def _serialize_admin_task(task: Task, user: Optional[User]) -> Dict[str, Any]:
    params = task.parameters or {}
    aspect_ratio = params.get("aspect_ratio") or params.get("resolution") or params.get("size") or "16:9"
    duration = task.duration_seconds or params.get("duration") or 5
    valid_video = _clean_media_url(task.video_url)
    valid_first = _clean_media_url(task.first_img_url)
    valid_second = _clean_media_url(task.second_img_url)
    media_url = valid_video or valid_first
    return {
        "id": str(task.id),
        "task_id": task.task_id,
        "user_id": str(task.user_id) if task.user_id else None,
        "user_email": user.email if user else "Anonymous / System",
        "user_name": user.name if user else None,
        "prompt": task.prompt or "No prompt provided",
        "task_type": task.task_type,
        "tool": params.get("tool"),
        "source_brand": task.source_brand or "amberlydigital",
        "status": task.status,
        "aspect_ratio": aspect_ratio,
        "duration": duration,
        "credits_charged": int(task.credits_charged or 0),
        "refunded": task.refunded_at is not None,
        "video_url": valid_video,
        "first_img_url": valid_first,
        "second_img_url": valid_second,
        "result_url": media_url,
        "cloudinary_url": media_url,
        "media_url": media_url,
        "image_url": valid_first,
        "error": task.error_message,
        "created_at": task.created_at.isoformat() if task.created_at else None,
        "completed_at": task.completed_at.isoformat() if task.completed_at else None,
    }


@router.get("/users")
async def get_admin_users(
    search: str = Query("", description="Search term for name or email"),
    source_brand: Optional[str] = Query(None, description="Filter by signup brand"),
    plan: Optional[str] = Query(None, description="Filter by plan (free/pro)"),
    activity: Optional[str] = Query(None, description="Filter by activity (active_today/has_tasks/zero_tasks)"),
    sort_by: str = Query("newest", description="Sort order"),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    try:
        offset = (page - 1) * limit
        one_day_ago = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1)

        task_agg_sq = (
            select(
                Task.user_id.label("u_id"),
                func.count(Task.id).label("task_cnt"),
            )
            .where(Task.user_id.isnot(None))
            .group_by(Task.user_id)
            .subquery()
        )
        spent_agg_sq = (
            select(
                Task.user_id.label("u_id"),
                func.coalesce(func.sum(Task.credits_charged), 0).label("spent_sum"),
            )
            .where(Task.user_id.isnot(None))
            .where(Task.refunded_at.is_(None))
            .group_by(Task.user_id)
            .subquery()
        )

        query = (
            select(User)
            .outerjoin(task_agg_sq, User.id == task_agg_sq.c.u_id)
            .outerjoin(spent_agg_sq, User.id == spent_agg_sq.c.u_id)
        )

        if source_brand and source_brand.strip().lower() not in ("all", ""):
            query = query.where(User.source_brand == source_brand.strip().lower())

        if plan and plan.strip().lower() in ("free", "pro"):
            query = query.where(User.plan == plan.strip().lower())

        act = (activity or "").strip().lower()
        if act == "active_today":
            query = query.where(
                or_(User.last_seen_at >= one_day_ago, User.last_login_at >= one_day_ago)
            )
        elif act == "has_tasks":
            query = query.where(func.coalesce(task_agg_sq.c.task_cnt, 0) > 0)
        elif act == "zero_tasks":
            query = query.where(func.coalesce(task_agg_sq.c.task_cnt, 0) == 0)

        if search and search.strip():
            raw_term = search.strip()
            term = f"%{raw_term.lower()}%"
            try:
                search_uuid = uuid.UUID(raw_term)
                query = query.where(
                    or_(
                        User.id == search_uuid,
                        func.lower(User.email).like(term),
                        func.lower(User.name).like(term)
                    )
                )
            except ValueError:
                query = query.where(
                    or_(
                        func.lower(User.email).like(term),
                        func.lower(User.name).like(term)
                    )
                )

        count_query = select(func.count()).select_from(query.subquery())
        total_count_res = await db.execute(count_query)
        total_count = total_count_res.scalar_one() or 0

        sort_key = (sort_by or "newest").strip().lower()
        if sort_key == "oldest":
            order_clauses = [asc(User.created_at)]
        elif sort_key == "credits_desc":
            order_clauses = [desc(User.credits), desc(User.created_at)]
        elif sort_key == "credits_asc":
            order_clauses = [asc(User.credits), desc(User.created_at)]
        elif sort_key == "last_active":
            order_clauses = [desc(func.coalesce(User.last_seen_at, User.last_login_at))]
        elif sort_key == "most_tasks":
            order_clauses = [desc(func.coalesce(task_agg_sq.c.task_cnt, 0)), desc(User.created_at)]
        elif sort_key == "most_spent":
            order_clauses = [desc(func.coalesce(spent_agg_sq.c.spent_sum, 0)), desc(User.created_at)]
        else:
            order_clauses = [desc(User.created_at)]

        users_res = await db.execute(
            query.order_by(*order_clauses).offset(offset).limit(limit)
        )
        users = users_res.scalars().all()

        # Batch fetch task counts & spent credits for all users in the page
        user_ids = [u.id for u in users]
        today_map = {}
        all_map = {}
        spent_map = {}

        if user_ids:
            today_res = await db.execute(
                select(Task.user_id, func.count(Task.id))
                .where(Task.user_id.in_(user_ids))
                .where(Task.created_at >= one_day_ago)
                .group_by(Task.user_id)
            )
            for uid, cnt in today_res.all():
                if uid:
                    today_map[uid] = cnt

            all_res = await db.execute(
                select(Task.user_id, func.count(Task.id))
                .where(Task.user_id.in_(user_ids))
                .group_by(Task.user_id)
            )
            for uid, cnt in all_res.all():
                if uid:
                    all_map[uid] = cnt

            spent_res = await db.execute(
                select(Task.user_id, func.coalesce(func.sum(Task.credits_charged), 0))
                .where(Task.user_id.in_(user_ids))
                .where(Task.refunded_at.is_(None))
                .group_by(Task.user_id)
            )
            for uid, amt in spent_res.all():
                if uid:
                    spent_map[uid] = int(amt or 0)

        user_list = []
        for u in users:
            tasks_today = today_map.get(u.id, 0)
            total_tasks = all_map.get(u.id, 0)
            last_activity_dt = u.last_seen_at or u.last_login_at

            user_list.append({
                "id": str(u.id),
                "email": u.email,
                "name": u.name or u.email.split("@")[0],
                "full_name": u.name,
                "avatar_url": u.avatar_url,
                "source_brand": u.source_brand or "amberlydigital",
                "plan": u.plan or "free",
                "plan_status": u.plan_status or "active",
                "plan_interval": u.plan_interval,
                "credits": max(0, u.credits),
                "credits_spent": spent_map.get(u.id, 0),
                "credits_reset_at": u.credits_reset_at.isoformat() if u.credits_reset_at else None,
                "tasks_today": tasks_today,
                "total_tasks": total_tasks,
                "total_time_seconds": int(u.total_time_seconds or 0),
                "acquisition_source": u.acquisition_source,
                "role": u.role.value if hasattr(u.role, "value") else str(u.role),
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "last_active": last_activity_dt.isoformat() if last_activity_dt else None,
            })

        return {
            "success": True,
            "users": user_list,
            "data": user_list,
            "total": total_count,
            "page": page,
            "limit": limit
        }
    except Exception as e:
        logger.error(f"[Admin Users] Error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to fetch users: {str(e)}")


@router.get("/users/{user_id}/profile")
async def get_admin_user_profile(
    user_id: str,
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db),
):
    """Comprehensive user profile with credit spend, generation analytics, and attribution."""
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user UUID format")

    user_res = await db.execute(select(User).where(User.id == uid))
    user = user_res.scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    tasks_res = await db.execute(
        select(Task).where(Task.user_id == uid).order_by(desc(Task.created_at))
    )
    all_tasks = list(tasks_res.scalars().all())

    tx_res = await db.execute(
        select(CreditTransaction)
        .where(CreditTransaction.user_id == uid)
        .order_by(desc(CreditTransaction.created_at))
        .limit(40)
    )
    recent_txs = list(tx_res.scalars().all())

    tx_all_res = await db.execute(
        select(CreditTransaction.delta, CreditTransaction.reason)
        .where(CreditTransaction.user_id == uid)
    )
    credits_debited = 0
    credits_refunded = 0
    credits_granted = 0
    for delta, reason in tx_all_res.all():
        d = int(delta or 0)
        if d < 0:
            credits_debited += abs(d)
        elif d > 0:
            if reason == "generation_refund":
                credits_refunded += d
            else:
                credits_granted += d

    credits_spent = max(0, credits_debited - credits_refunded)

    one_day_ago = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1)
    completed_tasks = 0
    failed_tasks = 0
    image_tasks = 0
    clothing_tasks = 0
    video_tasks = 0
    tasks_today = 0
    gen_durations: list[float] = []

    for t in all_tasks:
        if t.created_at and t.created_at >= one_day_ago:
            tasks_today += 1
        if t.status == "completed":
            completed_tasks += 1
            if t.completed_at and t.created_at:
                secs = (t.completed_at - t.created_at).total_seconds()
                if 0 <= secs <= 3600:
                    gen_durations.append(secs)
        elif t.status == "failed":
            failed_tasks += 1

        tt = (t.task_type or "").lower()
        tool = ((t.parameters or {}).get("tool") or "").lower()
        if tool == "clothing_photoshoot":
            clothing_tasks += 1
        elif tt in ("image", "t2i", "i2i"):
            image_tasks += 1
        else:
            video_tasks += 1

    avg_gen_seconds = round(sum(gen_durations) / len(gen_durations), 1) if gen_durations else None

    return {
        "success": True,
        "user": {
            "id": str(user.id),
            "email": user.email,
            "name": user.name or user.email.split("@")[0],
            "full_name": user.name,
            "avatar_url": user.avatar_url,
            "source_brand": user.source_brand or "amberlydigital",
            "plan": user.plan or "free",
            "plan_status": user.plan_status or "active",
            "plan_interval": user.plan_interval,
            "credits": max(0, user.credits),
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
            "is_active": user.is_active,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
            "last_seen_at": user.last_seen_at.isoformat() if user.last_seen_at else None,
            "total_time_seconds": int(user.total_time_seconds or 0),
            "acquisition_source": user.acquisition_source,
            "acquisition_medium": user.acquisition_medium,
            "acquisition_campaign": user.acquisition_campaign,
            "referrer_url": user.referrer_url,
            "landing_page": user.landing_page,
            "last_page": user.last_page,
        },
        "analytics": {
            "credits_spent": credits_spent,
            "credits_debited": credits_debited,
            "credits_refunded": credits_refunded,
            "credits_granted": credits_granted,
            "total_tasks": len(all_tasks),
            "completed_tasks": completed_tasks,
            "failed_tasks": failed_tasks,
            "image_tasks": image_tasks,
            "clothing_tasks": clothing_tasks,
            "video_tasks": video_tasks,
            "tasks_today": tasks_today,
            "avg_generation_seconds": avg_gen_seconds,
        },
        "recent_tasks": [_serialize_admin_task(t, user) for t in all_tasks[:25]],
        "recent_transactions": [
            {
                "id": str(tx.id),
                "task_ref": tx.task_ref,
                "delta": tx.delta,
                "balance_after": tx.balance_after,
                "reason": tx.reason,
                "actor": tx.actor,
                "note": tx.note,
                "created_at": tx.created_at.isoformat() if tx.created_at else None,
            }
            for tx in recent_txs
        ],
    }


# ═══════════════════════════════════════════════════
# 3. Tasks & Generations Feed
# ═══════════════════════════════════════════════════

@router.get("/tasks")
async def get_admin_tasks(
    user_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    task_type: Optional[str] = Query(None),
    source_brand: Optional[str] = Query(None),
    date_range: Optional[str] = Query(None),
    sort_by: str = Query("newest"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    try:
        offset = (page - 1) * limit
        query = select(Task, User).outerjoin(User, Task.user_id == User.id)

        # Filters
        if source_brand and source_brand.strip().lower() not in ("all", ""):
            query = query.where(Task.source_brand == source_brand.strip().lower())
        if user_id and user_id.strip():
            try:
                uid = uuid.UUID(user_id.strip())
                query = query.where(Task.user_id == uid)
            except ValueError:
                pass

        if status and status.lower() not in ("all", ""):
            st = status.lower()
            if st == "processing":
                query = query.where(Task.status.in_(["pending", "queued", "running", "processing"]))
            else:
                query = query.where(Task.status == st)

        if task_type and task_type.lower() not in ("all", ""):
            tt = task_type.lower()
            if tt == "clothing":
                query = query.where(cast(Task.parameters, Text).like('%"clothing_photoshoot"%'))
            elif tt == "image":
                query = query.where(or_(Task.task_type == "image", Task.task_type == "t2i", Task.task_type == "i2i"))
            elif tt == "video":
                query = query.where(Task.task_type.notin_(["image", "t2i", "i2i"]))
            else:
                query = query.where(Task.task_type == tt)

        dr = (date_range or "").strip().lower()
        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
        if dr == "today":
            query = query.where(Task.created_at >= now_utc - timedelta(days=1))
        elif dr == "7d":
            query = query.where(Task.created_at >= now_utc - timedelta(days=7))
        elif dr == "30d":
            query = query.where(Task.created_at >= now_utc - timedelta(days=30))

        if search and search.strip():
            term = f"%{search.strip().lower()}%"
            query = query.where(
                or_(
                    func.lower(Task.prompt).like(term),
                    func.lower(Task.task_id).like(term),
                    func.lower(User.email).like(term),
                    func.lower(User.name).like(term)
                )
            )

        count_query = select(func.count()).select_from(query.subquery())
        total_res = await db.execute(count_query)
        total_count = total_res.scalar_one() or 0

        sort_key = (sort_by or "newest").strip().lower()
        if sort_key == "oldest":
            order_clauses = [asc(Task.created_at)]
        elif sort_key == "credits_desc":
            order_clauses = [desc(Task.credits_charged), desc(Task.created_at)]
        elif sort_key == "status":
            order_clauses = [asc(Task.status), desc(Task.created_at)]
        else:
            order_clauses = [desc(Task.created_at)]

        result = await db.execute(
            query.order_by(*order_clauses).offset(offset).limit(limit)
        )
        rows = result.all()

        task_list = [_serialize_admin_task(task, user) for task, user in rows]

        return {
            "success": True,
            "tasks": task_list,
            "data": task_list,
            "total": total_count,
            "page": page,
            "limit": limit
        }
    except Exception as e:
        logger.error(f"[Admin Tasks] Error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to fetch tasks: {str(e)}")


# ═══════════════════════════════════════════════════
# 4. User Credit & Plan Adjustments
# ═══════════════════════════════════════════════════

@router.post("/users/{user_id}/credits")
async def update_user_credits(
    user_id: str,
    payload: AdminCreditAdjustmentRequest,
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user UUID format")

    try:
        user = await adjust_user_credits(
            db=db,
            user_id=uid,
            amount=payload.amount,
            action=payload.action,
            reason=payload.reason,
            actor="admin",
        )
    except ValueError as e:
        msg = str(e)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg)

    credits_balance = max(0, user.credits)
    logger.info(
        f"[Admin Credits] User {user.email} updated via '{payload.action}': credits={user.credits}"
    )

    return {
        "success": True,
        "message": f"Successfully updated credits for {user.email}",
        "user_id": str(user.id),
        "plan": user.plan,
        "credits": credits_balance,
    }


@router.post("/users/{user_id}/plan")
async def update_user_plan(
    user_id: str,
    payload: AdminPlanUpdateRequest,
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user UUID format")

    try:
        user = await set_user_plan(
            db=db,
            user_id=uid,
            plan=payload.plan,
            plan_interval=payload.plan_interval,
            grant_cycle_credits=payload.grant_cycle_credits,
            actor="admin",
            reason=payload.reason,
        )
    except ValueError as e:
        msg = str(e)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg)

    credits_balance = max(0, user.credits)
    logger.info(f"[Admin Plan] User {user.email} switched to plan={user.plan} (credits={credits_balance})")

    return {
        "success": True,
        "message": f"Updated {user.email} to {user.plan.upper()} plan",
        "user_id": str(user.id),
        "plan": user.plan,
        "credits": credits_balance,
    }


@router.get("/users/{user_id}/transactions")
async def get_user_transactions_admin(
    user_id: str,
    limit: int = Query(50, ge=1, le=200),
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db),
):
    try:
        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user UUID format")

    res = await db.execute(
        select(CreditTransaction)
        .where(CreditTransaction.user_id == uid)
        .order_by(desc(CreditTransaction.created_at))
        .limit(limit)
    )
    rows = res.scalars().all()
    return {
        "success": True,
        "transactions": [
            {
                "id": str(tx.id),
                "task_ref": tx.task_ref,
                "delta": tx.delta,
                "balance_after": tx.balance_after,
                "reason": tx.reason,
                "actor": tx.actor,
                "note": tx.note,
                "created_at": tx.created_at.isoformat() if tx.created_at else None,
            }
            for tx in rows
        ],
    }


# ═══════════════════════════════════════════════════
# 5. Task Action Endpoints (Retry / Delete)
# ═══════════════════════════════════════════════════

@router.post("/tasks/{task_id}/retry")
async def retry_task(
    task_id: str,
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    # Search by task_id or UUID
    conditions = [Task.task_id == task_id]
    try:
        task_uuid = uuid.UUID(task_id)
        conditions.append(Task.id == task_uuid)
    except ValueError:
        pass

    task_res = await db.execute(select(Task).where(or_(*conditions)))
    task = task_res.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.status = "pending"
    task.error_message = None
    await db.commit()
    await db.refresh(task)

    return {"success": True, "message": f"Task {task.task_id} reset to pending status."}


@router.delete("/tasks/{task_id}")
async def delete_task(
    task_id: str,
    is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db)
):
    conditions = [Task.task_id == task_id]
    try:
        task_uuid = uuid.UUID(task_id)
        conditions.append(Task.id == task_uuid)
    except ValueError:
        pass

    task_res = await db.execute(select(Task).where(or_(*conditions)))
    task = task_res.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    await db.delete(task)
    await db.commit()

    return {"success": True, "message": f"Task {task_id} deleted successfully."}
