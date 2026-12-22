"""Single source of truth for unified credit pricing and plan allocations."""

from dataclasses import dataclass
from typing import Any

# ── Plan Identifiers & Credit Allocations ───────────────────────────
PLAN_FREE = "free"
PLAN_PRO = "pro"
SUPPORTED_PLANS = {PLAN_FREE, PLAN_PRO}

SIGNUP_BONUS_CREDITS = 50
PRO_MONTHLY_PRICE_USD = 15
PRO_MONTHLY_CREDITS = 1000

# ── Concurrency Guards ──────────────────────────────────────────────
MAX_CONCURRENT_JOBS = {
    PLAN_FREE: 1,
    PLAN_PRO: 3,
}

# ── Supported Models, Qualities & Durations (All Unlocked) ──────────
DEFAULT_IMAGE_MODEL = "agnes-image-2.0-flash"
SUPPORTED_IMAGE_MODELS = {
    "agnes-image-2.0-flash",
    "agnes-image-2.1-flash",
    "agnes-image-2.5-flash",
}

DEFAULT_VIDEO_MODEL = "agnes-video-2.5"
SUPPORTED_VIDEO_MODELS = {"agnes-video-2.5", "agnes-video-2.5-flash"}
SUPPORTED_VIDEO_QUALITIES = {"720p", "1080p", "1K", "2K"}
SUPPORTED_VIDEO_DURATIONS = {5, 8, 12}

# ── Weighted Credit Cost Tables ─────────────────────────────────────
IMAGE_MODEL_CREDIT_COSTS: dict[str, int] = {
    "agnes-image-2.0-flash": 4,
    "agnes-image-2.1-flash": 6,
    "agnes-image-2.5-flash": 10,
}

IMAGE_TIER_SURCHARGE: dict[str, int] = {
    "1K": 0,
    "2K": 2,
    "3K": 4,
    "4K": 6,
}

VIDEO_CREDIT_COSTS: dict[str, dict[int, int]] = {
    "720p": {5: 20, 8: 30, 12: 45},
    "1080p": {5: 30, 8: 50, 12: 75},
    "1K": {5: 30, 8: 50, 12: 75},
    "2K": {5: 40, 8: 65, 12: 100},
}


@dataclass(frozen=True)
class GenerationSpec:
    kind: str  # "image" | "video"
    model: str
    quality: str
    duration: int
    credit_cost: int


def normalize_video_quality(
    video_quality: str | None = None,
    width: int | None = None,
    height: int | None = None,
) -> str:
    """Normalize client-supplied quality/resolution to canonical keys."""
    if video_quality:
        upper = video_quality.strip().upper()
        if upper == "720P":
            return "720p"
        if upper == "1080P":
            return "1080p"
        if upper == "1K":
            return "1K"
        if upper == "2K":
            return "2K"
    if width and height:
        pixels = width * height
        if pixels >= 2560 * 1440:
            return "2K"
        if pixels >= 1920 * 1080:
            return "1080p"
    return "720p"


def normalize_image_tier(size: str | None) -> str:
    """Map tier or WxH size strings to canonical image tier for pricing."""
    if not size:
        return "1K"
    upper = size.strip().upper()
    if upper in IMAGE_TIER_SURCHARGE:
        return upper
    if "X" in upper:
        try:
            w_s, h_s = upper.split("X", 1)
            max_dim = max(int(w_s.strip()), int(h_s.strip()))
            if max_dim >= 3840:
                return "4K"
            if max_dim >= 2800:
                return "3K"
            if max_dim >= 1900:
                return "2K"
        except ValueError:
            pass
    return "1K"


def calculate_image_cost(model: str = DEFAULT_IMAGE_MODEL, size: str | None = None) -> int:
    base = IMAGE_MODEL_CREDIT_COSTS.get(model, IMAGE_MODEL_CREDIT_COSTS[DEFAULT_IMAGE_MODEL])
    tier = normalize_image_tier(size)
    return base + IMAGE_TIER_SURCHARGE.get(tier, 0)


def calculate_video_cost(quality: str, duration: int) -> int:
    tier_map = VIDEO_CREDIT_COSTS.get(quality) or VIDEO_CREDIT_COSTS["720p"]
    if duration in tier_map:
        return tier_map[duration]
    base_5s = tier_map[5]
    return max(base_5s, round((base_5s / 5.0) * max(1, duration)))


def resolve_image_spec(
    requested_model: str | None,
    size: str | None,
    num_images: int = 1,
) -> tuple[GenerationSpec, str | None]:
    """Validate and price an image generation request (no model locks; gated purely by credits)."""
    if num_images < 1 or num_images > 4:
        return GenerationSpec("image", DEFAULT_IMAGE_MODEL, "1K", 0, 0), "Number of images must be between 1 and 4."
    model = (requested_model or DEFAULT_IMAGE_MODEL).strip() or DEFAULT_IMAGE_MODEL
    if model not in SUPPORTED_IMAGE_MODELS:
        model = DEFAULT_IMAGE_MODEL

    tier = normalize_image_tier(size)
    unit_cost = calculate_image_cost(model, size)
    return GenerationSpec("image", model, tier, 0, unit_cost * num_images), None


def resolve_video_spec(
    requested_model: str | None,
    video_quality: str | None,
    width: int | None,
    height: int | None,
    duration: int,
    pipeline_type: str = "simple",
    user_plan: str | None = None,
) -> tuple[GenerationSpec, str | None]:
    """Validate and price a video generation request (2K and 12s require Pro)."""
    model = (requested_model or DEFAULT_VIDEO_MODEL).strip() or DEFAULT_VIDEO_MODEL
    if model not in SUPPORTED_VIDEO_MODELS:
        model = DEFAULT_VIDEO_MODEL

    quality = normalize_video_quality(video_quality, width, height)
    if pipeline_type == "simple" and duration not in SUPPORTED_VIDEO_DURATIONS:
        return (
            GenerationSpec("video", model, quality, duration, calculate_video_cost(quality, duration)),
            f"Unsupported video duration: {duration}s. Allowed durations are 5s, 8s, or 12s.",
        )

    plan = (user_plan or PLAN_FREE).lower()
    if user_plan is not None and plan != PLAN_PRO:
        if quality == "2K":
            return (
                GenerationSpec("video", model, quality, duration, calculate_video_cost(quality, duration)),
                "2K Ultra HD video generation is locked on the Free plan. Upgrade to Pro to unlock 2K.",
            )
        if duration > 8:
            return (
                GenerationSpec("video", model, quality, duration, calculate_video_cost(quality, duration)),
                "12s video generation is locked on the Free plan. Upgrade to Pro to unlock 12s clips.",
            )

    cost = calculate_video_cost(quality, duration)
    return GenerationSpec("video", model, quality, duration, cost), None


def get_public_billing_config() -> dict[str, Any]:
    """Serializable configuration consumed by the frontend Studio & Pricing pages."""
    return {
        "signup_bonus_credits": SIGNUP_BONUS_CREDITS,
        "plans": {
            "free": {
                "name": "Free Starter",
                "price_usd": 0,
                "signup_credits": SIGNUP_BONUS_CREDITS,
                "max_concurrent_jobs": MAX_CONCURRENT_JOBS[PLAN_FREE],
            },
            "pro": {
                "name": "Amber Pro",
                "price_usd": PRO_MONTHLY_PRICE_USD,
                "monthly_credits": PRO_MONTHLY_CREDITS,
                "max_concurrent_jobs": MAX_CONCURRENT_JOBS[PLAN_PRO],
            },
        },
        "costs": {
            "image_models": IMAGE_MODEL_CREDIT_COSTS,
            "image_tier_surcharge": IMAGE_TIER_SURCHARGE,
            "video": VIDEO_CREDIT_COSTS,
        },
    }
