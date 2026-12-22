"""core.api.agnes_video — Agnes Video API wrapper (Agnes Video 2.5 / 2.5 Flash)."""

import asyncio
import logging
import os
from typing import List, Optional

import requests  # type: ignore

from core.moderation import is_prompt_safe
from utils.video import download_video

logger = logging.getLogger(__name__)

# Global semaphore: max 7 concurrent Agnes Video API submissions across all users
_submission_semaphore = asyncio.Semaphore(7)

BASE_URL = "https://apihub.agnes-ai.com/v1"
API_ROOT = "https://apihub.agnes-ai.com"


class VideoOutput:
    def __init__(self, fmt: str, ext: str, data: str):
        self.fmt = fmt
        self.ext = ext
        self.data = data

    def save(self, path: str) -> None:
        if self.fmt == "url":
            download_video(self.data, path)
        else:
            with open(path, "wb") as f:
                f.write(self.data if isinstance(self.data, bytes) else self.data.encode())


class VideoCancelledError(Exception):
    """Raised immediately when a video task is stopped/cancelled by the user or server."""
    pass


class AgnesVideoAPI:
    """Agnes Video generation API wrapper for Agnes Video 2.5 and Agnes Video 2.5 Flash."""

    def __init__(
        self,
        api_key: str,
        model: str = "agnes-video-2.5-flash",
        default_duration: int = 5,
        max_retries: int = 5,
        retry_base_delay: float = 30.0,
    ):
        self.api_key = api_key
        self.model = model
        self.default_duration = default_duration
        self.max_retries = max_retries
        self.retry_base_delay = retry_base_delay
        self.shutdown_event = None
        self.stop_event: Optional[asyncio.Event] = None
        self.headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    def _is_cancelled(self) -> bool:
        return bool(
            (self.shutdown_event and self.shutdown_event.is_set())
            or (self.stop_event and self.stop_event.is_set())
        )

    async def _sleep_interruptible(self, seconds: float) -> None:
        if self._is_cancelled():
            raise VideoCancelledError("Video generation cancelled by user")
        wait_events = [ev for ev in (self.stop_event, self.shutdown_event) if ev is not None]
        if not wait_events:
            await asyncio.sleep(seconds)
            return
        waiters = [asyncio.create_task(ev.wait()) for ev in wait_events]
        try:
            done, pending = await asyncio.wait(
                waiters, timeout=seconds, return_when=asyncio.FIRST_COMPLETED
            )
            for p in pending:
                p.cancel()
        except Exception:
            for w in waiters:
                w.cancel()
            raise
        if self._is_cancelled():
            raise VideoCancelledError("Video generation cancelled by user")

    async def _resolve_image_ref(self, ref: str) -> str:
        """Ensure reference image is a publicly accessible URL (Cloudinary). Strictly no base64."""
        if not ref:
            return ""
        if ref.startswith(("http://", "https://")):
            return ref
        raise ValueError(
            f"Agnes video generation strictly requires a public HTTP/HTTPS (Cloudinary) URL, got local path or invalid reference: {ref[:60]}"
        )

    @staticmethod
    def _derive_aspect_ratio_and_size(
        width: int,
        height: int,
        model: str,
        video_quality: Optional[str] = None,
    ) -> tuple[str, str]:
        """Derive aspect ratio and Agnes Video 2.5 size tier ('720P', '1080P', '1K', '2K')."""
        ratio = (width / height) if height > 0 else 1.0
        if ratio >= 2.0:
            aspect_ratio = "21:9"
        elif ratio >= 1.4:
            aspect_ratio = "16:9"
        elif ratio > 1.1:
            aspect_ratio = "4:3"
        elif ratio >= 0.9:
            aspect_ratio = "1:1"
        elif ratio > 0.7:
            aspect_ratio = "3:4"
        else:
            aspect_ratio = "9:16"

        if "flash" in model.lower():
            return aspect_ratio, "720P"

        tier_map = {
            "720P": "720P",
            "1080P": "1080P",
            "1K": "1K",
            "2K": "2K",
        }
        if video_quality:
            normalized = tier_map.get(video_quality.strip().upper())
            if normalized:
                # Docs: "1K means 1024x1024"
                if normalized == "1K":
                    aspect_ratio = "1:1"
                return aspect_ratio, normalized

        pixels = width * height
        if pixels >= 2560 * 1440:
            size = "2K"
        elif pixels >= 1280 * 720:
            size = "1080P"
        else:
            size = "720P"

        return aspect_ratio, size

    async def _poll_task(self, video_id: str, interval: int = 5, progress_callback=None) -> dict:
        last_status = ""
        poll_count = 0
        poll_url = f"{API_ROOT}/agnesapi?video_id={video_id}&model_name={self.model}"
        curl_cmd = (
            f'curl -s -H "Authorization: Bearer $AGNES_API_KEY" '
            f'"{poll_url}"'
        )
        while True:
            if self._is_cancelled():
                raise VideoCancelledError("Video generation cancelled by user")
            try:
                if poll_count % 10 == 0:
                    logger.info(f"[AgnesVideo] Polling video {video_id[:16]}... (poll #{poll_count + 1})")
                resp = await asyncio.to_thread(
                    requests.get,
                    poll_url,
                    headers=self.headers,
                    timeout=15,
                )
                if self._is_cancelled():
                    raise VideoCancelledError("Video generation cancelled by user")
                resp.raise_for_status()
                result = resp.json()
                status = result.get("status", "")
                progress = result.get("progress", 0)
                poll_count += 1

                if status != last_status:
                    logger.info(f"[AgnesVideo] Video {video_id[:16]}... status={status} progress={progress}%")
                    last_status = status

                if progress_callback:
                    progress_callback(status, progress, curl_cmd)

                if status in ("completed", "COMPLETED"):
                    return result

                if status in ("failed", "FAILED"):
                    err = result.get("error") or "unknown error"
                    if isinstance(err, dict):
                        err = err.get("message") or str(err)
                    raise RuntimeError(f"Video generation failed: {err}")
            except requests.exceptions.RequestException as e:
                logger.warning(f"[AgnesVideo] Poll error: {e}")

            await self._sleep_interruptible(interval)

    async def _submit_with_retry(self, payload: dict, mode_desc: str) -> str:
        async with _submission_semaphore:  # max 7 concurrent submissions globally
            return await self._submit_with_retry_inner(payload, mode_desc)

    async def _submit_with_retry_inner(self, payload: dict, mode_desc: str) -> str:
        for attempt in range(self.max_retries):
            if self._is_cancelled():
                raise VideoCancelledError("Video generation cancelled by user")
            try:
                logger.info(f"[AgnesVideo] Submitting {mode_desc} to {self.model} (attempt {attempt + 1}/{self.max_retries})...")
                resp = await asyncio.to_thread(
                    requests.post,
                    f"{BASE_URL}/videos",
                    headers=self.headers,
                    json=payload,
                    timeout=(30, 180),
                )
                if self._is_cancelled():
                    raise VideoCancelledError("Video generation cancelled by user")

                if resp.status_code == 200:
                    result = resp.json()
                    video_id = result.get("video_id") or result.get("task_id") or result.get("id")
                    if video_id:
                        return video_id

                error_text = resp.text[:1000]

                if resp.status_code == 429:
                    delay = self.retry_base_delay * (attempt + 1)
                    logger.warning(
                        f"[AgnesVideo] 429 rate limit on {mode_desc}: {error_text}, "
                        f"retry {attempt + 1}/{self.max_retries} in {delay:.0f}s..."
                    )
                    await self._sleep_interruptible(delay)
                    continue

                if resp.status_code >= 500:
                    if "model_not_found" in error_text:
                        logger.error(f"[AgnesVideo] Fatal 503 model_not_found: {error_text}")
                        raise RuntimeError(f"Agnes video model error: {error_text}")

                    delay = self.retry_base_delay * (attempt + 1)
                    logger.warning(
                        f"[AgnesVideo] {resp.status_code} server error on {mode_desc}: {error_text}, "
                        f"retry {attempt + 1}/{self.max_retries} in {delay:.0f}s..."
                    )
                    await self._sleep_interruptible(delay)
                    continue

                logger.error(f"[AgnesVideo] HTTP {resp.status_code}: {error_text}")
                raise RuntimeError(f"Agnes video submit failed (HTTP {resp.status_code}): {error_text}")

            except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as e:
                delay = self.retry_base_delay * (attempt + 1)
                logger.warning(
                    f"[AgnesVideo] Network error ({type(e).__name__}) on {mode_desc}, "
                    f"retry {attempt + 1}/{self.max_retries} in {delay:.0f}s..."
                )
                await self._sleep_interruptible(delay)
                continue

        raise RuntimeError(
            f"[AgnesVideo] {mode_desc}: max retries ({self.max_retries}) exceeded"
        )

    async def generate_single_video(
        self,
        prompt: str,
        reference_image_paths: List[str] = [],
        duration: Optional[int] = None,
        width: int = 1152,
        height: int = 768,
        video_quality: Optional[str] = None,
        seed: Optional[int] = None,
        negative_prompt: Optional[str] = None,
        progress_callback=None,
        **kwargs,
    ) -> VideoOutput:
        video_id = await self.submit_video(
            prompt=prompt,
            reference_image_paths=reference_image_paths,
            duration=duration,
            width=width,
            height=height,
            video_quality=video_quality,
            seed=seed,
            negative_prompt=negative_prompt,
            **kwargs,
        )
        return await self.wait_for_video(video_id, progress_callback)

    async def submit_video(
        self,
        prompt: str,
        reference_image_paths: List[str] = [],
        duration: Optional[int] = None,
        width: int = 1152,
        height: int = 768,
        video_quality: Optional[str] = None,
        seed: Optional[int] = None,
        negative_prompt: Optional[str] = None,
        **kwargs,
    ) -> str:
        aspect_ratio, size = self._derive_aspect_ratio_and_size(
            width, height, self.model, video_quality=video_quality
        )
        dur_int = max(4, min(12, int(duration or self.default_duration)))
        dur_sec = str(dur_int)

        resolved_refs = []
        for p in reference_image_paths:
            if p:
                resolved_refs.append(await self._resolve_image_ref(p))
        n_refs = len(resolved_refs)

        safe, reason = is_prompt_safe(prompt, has_reference_image=n_refs > 0)
        if not safe:
            logger.warning(f"[Moderation] Rejected prompt in AgnesVideoAPI: {reason}")
            raise ValueError("Your prompt violates our content moderation policy. Please adjust your prompt and try again.")

        payload: dict = {
            "model": self.model,
            "prompt": prompt,
            "seconds": dur_sec,
            "size": size,
        }

        if seed is not None:
            payload["seed"] = seed
        if negative_prompt:
            payload["negative_prompt"] = negative_prompt

        if n_refs == 0:
            payload["mode"] = "text"
            payload["aspect_ratio"] = aspect_ratio
            mode_desc = "text-to-video"
        elif n_refs == 1:
            payload["mode"] = "keyframe"
            payload["first_frame"] = resolved_refs[0]
            mode_desc = "image-to-video (keyframe)"
        else:
            payload["mode"] = "keyframe"
            payload["first_frame"] = resolved_refs[0]
            payload["last_frame"] = resolved_refs[1]
            mode_desc = f"keyframes ({n_refs} frames)"

        logger.info(f"[AgnesVideo] {mode_desc} (model={self.model}): {prompt[:80]}...")
        video_id = await self._submit_with_retry(payload, mode_desc)
        logger.info(f"[AgnesVideo] Video submitted: {video_id[:20]}...")
        return video_id

    async def wait_for_video(self, video_id: str, progress_callback=None) -> VideoOutput:
        final = await self._poll_task(video_id, progress_callback=progress_callback)

        video_url = (
            final.get("remixed_from_video_id")
            or final.get("video_url")
            or final.get("url")
        )
        if not video_url:
            data = final.get("data", {})
            if isinstance(data, dict):
                video_url = data.get("video_url") or data.get("url")
            if not video_url:
                raise RuntimeError(f"Agnes video: no URL in completed task: {final}")

        logger.info(f"[AgnesVideo] Done: {video_url[:80]}...")
        return VideoOutput(fmt="url", ext="mp4", data=video_url)
