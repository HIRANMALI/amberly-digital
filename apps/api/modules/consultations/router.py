import logging
from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import get_db
from modules.admin.router import verify_admin_access
from .models import Consultation
from .schemas import ConsultationCreate, ConsultationRead

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("", response_model=ConsultationRead, status_code=status.HTTP_201_CREATED)
async def create_consultation(
    payload: ConsultationCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Persist a strategy/discovery call booking to PostgreSQL."""
    client_ip = (
        request.headers.get("cf-connecting-ip")
        or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (request.client.host if request.client else None)
    )

    record = Consultation(
        contact_name=payload.contact_name.strip(),
        email=payload.email.strip(),
        business_name=payload.business_name.strip(),
        phone=payload.phone.strip() if payload.phone else None,
        interested_service=payload.interested_service.strip(),
        message=payload.message.strip() if payload.message else None,
        booking_date=payload.booking_date.strip() if payload.booking_date else None,
        booking_time=payload.booking_time.strip() if payload.booking_time else None,
        status="Confirmed",
        source_ip=client_ip[:64] if client_ip else None,
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)
    logger.info(f"[Consultations] Saved booking {record.id} for {record.business_name}")
    return record


@router.get("", response_model=list[ConsultationRead])
async def list_consultations(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _is_admin: bool = Depends(verify_admin_access),
    db: AsyncSession = Depends(get_db),
):
    """List saved consultation bookings (admin only)."""
    res = await db.execute(
        select(Consultation)
        .order_by(desc(Consultation.created_at))
        .limit(limit)
        .offset(offset)
    )
    return list(res.scalars().all())
