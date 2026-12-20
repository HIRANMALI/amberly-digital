import uuid
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from .models import User
from .schemas import UserUpdate

async def get_user_by_id(db: AsyncSession, user_id: uuid.UUID) -> User | None:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalars().first()

async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(User.email == email))
    return result.scalars().first()

async def get_user_by_google_id(db: AsyncSession, google_id: str) -> User | None:
    result = await db.execute(select(User).where(User.google_id == google_id))
    return result.scalars().first()

async def upsert_user(
    db: AsyncSession,
    google_id: str,
    email: str,
    name: str | None,
    avatar_url: str | None,
    source_brand: str = "amberlydigital",
) -> User:
    """Creates a new user (with signup bonus credits) or updates last_login_at."""
    from modules.billing.models import CreditTransaction
    from modules.billing.pricing import SIGNUP_BONUS_CREDITS

    user = await get_user_by_google_id(db, google_id)
    if user:
        user.last_login_at = datetime.now(timezone.utc).replace(tzinfo=None)
        if name:
            user.name = name
        if avatar_url:
            user.avatar_url = avatar_url
    else:
        user = User(
            google_id=google_id,
            email=email,
            name=name,
            avatar_url=avatar_url,
            credits=SIGNUP_BONUS_CREDITS,
            source_brand=source_brand,
        )
        db.add(user)
        await db.flush()
        db.add(
            CreditTransaction(
                user_id=user.id,
                delta=SIGNUP_BONUS_CREDITS,
                balance_after=SIGNUP_BONUS_CREDITS,
                reason="signup_bonus",
                actor="system",
                note="Welcome bonus on account creation",
                idempotency_key=f"signup:{user.id}",
            )
        )
    
    await db.commit()
    await db.refresh(user)
    return user

async def update_user(db: AsyncSession, user: User, updates: UserUpdate) -> User:
    update_data = updates.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(user, key, value)
    
    await db.commit()
    await db.refresh(user)
    return user

async def list_all_users(db: AsyncSession) -> list[User]:
    result = await db.execute(select(User).order_by(User.created_at.desc()))
    return list(result.scalars().all())
