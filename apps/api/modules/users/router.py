import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from db.database import get_db
from dependencies import get_current_user, require_admin
from . import crud, schemas
from .models import User

router = APIRouter()

def _derive_source_label(utm_source: str | None, referrer: str | None) -> str | None:
    if utm_source and utm_source.strip():
        return utm_source.strip()[:120]
    if referrer and referrer.strip():
        try:
            host = (urlparse(referrer.strip()).hostname or "").lower()
            if host:
                if host.startswith("www."):
                    host = host[4:]
                return host[:120]
        except Exception:
            pass
    return None

# --- Public/User Endpoints ---

@router.get("/me", response_model=schemas.UserProfile)
async def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from modules.tasks.crud import count_tasks_today  # Avoid circular import
    from modules.billing.service import get_user_quota

    tasks_count = await count_tasks_today(db, current_user.id)
    quota = await get_user_quota(db, current_user)
    base = schemas.UserRead.model_validate(current_user)
    return schemas.UserProfile(**base.model_dump(), tasks_today=tasks_count, quota=quota)

@router.patch("/me", response_model=schemas.UserRead)
async def update_my_profile(
    updates: schemas.UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    return await crud.update_user(db, current_user, updates)


@router.post("/me/telemetry", status_code=status.HTTP_204_NO_CONTENT)
async def record_my_telemetry(
    payload: schemas.UserTelemetryPing,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Increment active webapp time and capture first-touch attribution if unset."""
    clamped_seconds = max(0, min(300, int(payload.active_seconds or 0)))
    current_user.total_time_seconds = max(0, int(current_user.total_time_seconds or 0)) + clamped_seconds
    current_user.last_seen_at = datetime.now(timezone.utc).replace(tzinfo=None)

    if payload.current_path:
        current_user.last_page = payload.current_path.strip()[:255]

    if not current_user.landing_page and payload.landing_page:
        current_user.landing_page = payload.landing_page.strip()[:255]
    if not current_user.referrer_url and payload.referrer:
        current_user.referrer_url = payload.referrer.strip()[:512]
    if not current_user.acquisition_medium and payload.utm_medium:
        current_user.acquisition_medium = payload.utm_medium.strip()[:120]
    if not current_user.acquisition_campaign and payload.utm_campaign:
        current_user.acquisition_campaign = payload.utm_campaign.strip()[:120]
    if not current_user.acquisition_source:
        derived = _derive_source_label(payload.utm_source, payload.referrer)
        if derived:
            current_user.acquisition_source = derived

    await db.commit()
    return None


# --- Admin Endpoints ---

@router.get("/admin/users", response_model=list[schemas.UserRead])
async def admin_list_users(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db)
):
    return await crud.list_all_users(db)

@router.get("/admin/users/{user_id}", response_model=schemas.UserRead)
async def admin_get_user(
    user_id: uuid.UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db)
):
    user = await crud.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.patch("/admin/users/{user_id}", response_model=schemas.UserRead)
async def admin_update_user(
    user_id: uuid.UUID,
    updates: schemas.UserAdminUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db)
):
    user = await crud.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    update_data = updates.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(user, key, value)
    
    await db.commit()
    await db.refresh(user)
    return user
