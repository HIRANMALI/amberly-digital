import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING
from sqlalchemy import ForeignKey, Index, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func
from db.database import Base

if TYPE_CHECKING:
    from modules.users.models import User


def get_utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class CreditTransaction(Base):
    """Immutable append-only ledger tracking every credit mutation."""

    __tablename__ = "credit_transactions"
    __table_args__ = (
        Index("ix_credit_tx_user_created", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    task_db_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True, index=True
    )
    task_ref: Mapped[str | None] = mapped_column(nullable=True, index=True)

    delta: Mapped[int] = mapped_column(default=0, server_default="0")
    balance_after: Mapped[int] = mapped_column(default=0, server_default="0")

    reason: Mapped[str] = mapped_column(nullable=False)
    actor: Mapped[str] = mapped_column(default="system", server_default="system")
    note: Mapped[str | None] = mapped_column(nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(unique=True, nullable=True)

    created_at: Mapped[datetime] = mapped_column(default=get_utc_now, server_default=func.now())

    user: Mapped["User"] = relationship(back_populates="credit_transactions")


class WebhookEvent(Base):
    """Deduplication log for processed payment gateway webhook events."""

    __tablename__ = "webhook_events"

    event_id: Mapped[str] = mapped_column(primary_key=True)
    provider: Mapped[str] = mapped_column(nullable=False)
    event_type: Mapped[str] = mapped_column(nullable=False)
    payload_summary: Mapped[dict | None] = mapped_column(type_=JSON, nullable=True)
    processed_at: Mapped[datetime] = mapped_column(default=get_utc_now, server_default=func.now())
