import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING
from enum import Enum
from sqlalchemy import CheckConstraint, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from db.database import Base

if TYPE_CHECKING:
    from modules.tasks.models import Task
    from modules.auth.models import RefreshToken
    from modules.billing.models import CreditTransaction
else:
    # Ensure these are imported at runtime so SQLAlchemy's registry finds them
    import modules.tasks.models
    import modules.auth.models
    import modules.billing.models

def get_utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class UserRole(str, Enum):
    USER = "user"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("credits >= 0", name="ck_users_credits_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    google_id: Mapped[str] = mapped_column(unique=True, index=True)
    email: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str | None]
    avatar_url: Mapped[str | None]
    
    is_active: Mapped[bool] = mapped_column(default=True)
    role: Mapped[UserRole] = mapped_column(SQLEnum(UserRole, native_enum=True), default=UserRole.USER)
    source_brand: Mapped[str] = mapped_column(default="amberlydigital", server_default="amberlydigital", index=True)

    # Plan & Credits Billing
    plan: Mapped[str] = mapped_column(default="free", server_default="free", index=True)
    plan_status: Mapped[str] = mapped_column(default="active", server_default="active")
    plan_interval: Mapped[str | None] = mapped_column(nullable=True)
    credits: Mapped[int] = mapped_column(default=0, server_default="0")
    credits_reset_at: Mapped[datetime | None] = mapped_column(nullable=True)
    billing_provider: Mapped[str | None] = mapped_column(nullable=True)
    billing_customer_id: Mapped[str | None] = mapped_column(unique=True, index=True, nullable=True)
    billing_subscription_id: Mapped[str | None] = mapped_column(unique=True, index=True, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(default=get_utc_now, server_default=func.now())
    last_login_at: Mapped[datetime] = mapped_column(default=get_utc_now, server_default=func.now())

    # Webapp engagement & acquisition analytics
    total_time_seconds: Mapped[int] = mapped_column(default=0, server_default="0")
    last_seen_at: Mapped[datetime | None] = mapped_column(nullable=True)
    acquisition_source: Mapped[str | None] = mapped_column(nullable=True)
    acquisition_medium: Mapped[str | None] = mapped_column(nullable=True)
    acquisition_campaign: Mapped[str | None] = mapped_column(nullable=True)
    referrer_url: Mapped[str | None] = mapped_column(nullable=True)
    landing_page: Mapped[str | None] = mapped_column(nullable=True)
    last_page: Mapped[str | None] = mapped_column(nullable=True)

    # Relationships
    tasks: Mapped[list["Task"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    credit_transactions: Mapped[list["CreditTransaction"]] = relationship(back_populates="user", cascade="all, delete-orphan")
