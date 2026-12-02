"""Billing, quota, and ledger endpoints (`/api/v1/billing`)."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import get_db
from dependencies import get_current_user
from modules.billing.models import CreditTransaction
from modules.billing.pricing import get_public_billing_config
from modules.billing.schemas import CreditTransactionRead, QuotaStatus
from modules.billing.service import get_user_quota
from modules.users.models import User

router = APIRouter()


@router.get("/config")
async def get_billing_config():
    """Public plans, entitlements, and credit cost table."""
    return get_public_billing_config()


@router.get("/me", response_model=QuotaStatus)
async def get_my_quota(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return authenticated user's live plan, credit balance, and weekly free quota."""
    return await get_user_quota(db, current_user)


@router.get("/transactions", response_model=list[CreditTransactionRead])
async def list_my_transactions(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return paginated credit ledger history for the authenticated user."""
    res = await db.execute(
        select(CreditTransaction)
        .where(CreditTransaction.user_id == current_user.id)
        .order_by(desc(CreditTransaction.created_at))
        .limit(limit)
        .offset(offset)
    )
    return list(res.scalars().all())


@router.post("/checkout")
async def create_checkout_session(current_user: User = Depends(get_current_user)):
    """Placeholder until Stripe/Razorpay payment gateway is connected in Phase 3."""
    raise HTTPException(
        status_code=501,
        detail={
            "error_code": "PAYMENT_GATEWAY_PENDING",
            "message": "Online checkout is being connected. Contact support or ask an admin to enable Pro on your account.",
        },
    )


@router.post("/portal")
async def create_billing_portal(current_user: User = Depends(get_current_user)):
    """Placeholder until Stripe/Razorpay customer portal is connected in Phase 3."""
    raise HTTPException(
        status_code=501,
        detail={
            "error_code": "PAYMENT_GATEWAY_PENDING",
            "message": "Self-serve billing portal will be available once payments go live.",
        },
    )
