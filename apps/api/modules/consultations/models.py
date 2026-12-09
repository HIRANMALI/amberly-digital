import uuid
from datetime import datetime, timezone
from sqlalchemy import Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func
from db.database import Base


def get_utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Consultation(Base):
    """Persistent storage for strategy/discovery call bookings."""

    __tablename__ = "consultations"
    __table_args__ = (
        Index("ix_consultations_created_at", "created_at"),
        Index("ix_consultations_email", "email"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    contact_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    business_name: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    interested_service: Mapped[str] = mapped_column(String(150), nullable=False)
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    booking_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    booking_time: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(40), default="Confirmed", server_default="Confirmed")
    source_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=get_utc_now, server_default=func.now())
