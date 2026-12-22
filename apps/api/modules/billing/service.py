"""Transactional credit holds, refunds, and ledger adjustments."""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from modules.billing.models import CreditTransaction, WebhookEvent
from modules.billing.pricing import (
    MAX_CONCURRENT_JOBS,
    PLAN_FREE,
    PLAN_PRO,
    PRO_MONTHLY_CREDITS,
    GenerationSpec,
)
from modules.billing.schemas import QuotaStatus
from modules.tasks.models import Task
from modules.users.models import User

logger = logging.getLogger(__name__)


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class QuotaError(Exception):
    """Structured domain error mapped to HTTP 402/403/429."""

    def __init__(
        self,
        status_code: int,
        error_code: str,
        message: str,
        extra: dict[str, Any] | None = None,
    ):
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.message = message
        self.extra = extra or {}

    def to_detail(self) -> dict[str, Any]:
        return {
            "error_code": self.error_code,
            "message": self.message,
            **self.extra,
        }


async def _count_active_jobs(db: AsyncSession, user_id: uuid.UUID) -> int:
    stmt = (
        select(func.count(Task.id))
        .where(Task.user_id == user_id)
        .where(Task.status.in_(("pending", "running")))
    )
    res = await db.execute(stmt)
    return int(res.scalar_one() or 0)


async def get_user_quota(db: AsyncSession, user: User) -> QuotaStatus:
    """Build live unified credit wallet snapshot for `/users/me` and `/billing/me`."""
    plan = (user.plan or PLAN_FREE).lower()
    active_jobs = await _count_active_jobs(db, user.id)
    max_jobs = MAX_CONCURRENT_JOBS.get(plan, MAX_CONCURRENT_JOBS[PLAN_FREE])

    return QuotaStatus(
        plan=plan,
        plan_status=user.plan_status or "active",
        plan_interval=user.plan_interval,
        credits=max(0, user.credits),
        credits_reset_at=user.credits_reset_at,
        active_jobs=active_jobs,
        max_concurrent_jobs=max_jobs,
    )


async def reserve_generation_quota(
    db: AsyncSession,
    user_id: uuid.UUID,
    spec: GenerationSpec,
    task_id: str,
    task_type: str,
    prompt: str | None,
    duration_seconds: int | None,
    first_img_url: str | None = None,
    second_img_url: str | None = None,
    parameters: dict[str, Any] | None = None,
    initial_status: str = "pending",
    source_brand: str = "amberlydigital",
) -> Task:
    """Atomically lock user row, verify credit balance, deduct credits, and insert Task."""
    user_res = await db.execute(
        select(User).where(User.id == user_id).with_for_update()
    )
    user = user_res.scalars().first()
    if not user or not user.is_active:
        raise QuotaError(403, "ACCOUNT_DISABLED", "Account is inactive or unavailable.")

    plan = (user.plan or PLAN_FREE).lower()
    active_jobs = await _count_active_jobs(db, user.id)
    max_jobs = MAX_CONCURRENT_JOBS.get(plan, MAX_CONCURRENT_JOBS[PLAN_FREE])
    if active_jobs >= max_jobs:
        raise QuotaError(
            429,
            "CONCURRENT_LIMIT_REACHED",
            f"You already have {active_jobs} active generation(s). Please wait for one to finish.",
            {"active_jobs": active_jobs, "max_concurrent_jobs": max_jobs},
        )

    available = max(0, user.credits)
    if available < spec.credit_cost:
        raise QuotaError(
            402,
            "INSUFFICIENT_CREDITS",
            f"This generation requires {spec.credit_cost} credits, and you have {available}.",
            {
                "required_credits": spec.credit_cost,
                "available_credits": available,
                "plan": plan,
            },
        )

    user.credits -= spec.credit_cost

    db_task = Task(
        task_id=task_id,
        task_type=task_type,
        status=initial_status,
        prompt=prompt,
        duration_seconds=duration_seconds,
        first_img_url=first_img_url,
        second_img_url=second_img_url,
        parameters=parameters,
        user_id=user.id,
        credits_charged=spec.credit_cost,
        source_brand=source_brand,
    )
    db.add(db_task)
    await db.flush()

    tx = CreditTransaction(
        user_id=user.id,
        task_db_id=db_task.id,
        task_ref=task_id,
        delta=-spec.credit_cost,
        balance_after=user.credits,
        reason="generation_hold",
        actor="user",
        note=f"{spec.kind}:{spec.model} ({spec.quality}, {spec.duration}s)",
        idempotency_key=f"hold:{task_id}",
    )
    db.add(tx)

    await db.commit()
    await db.refresh(db_task)
    return db_task


async def refund_task_credits(
    db: AsyncSession,
    task_id: str,
    reason: str = "Generation failed",
    actor: str = "system",
) -> bool:
    """Idempotently refund held credits when a task fails before external execution completes."""
    task_res = await db.execute(
        select(Task).where(Task.task_id == task_id).with_for_update()
    )
    task = task_res.scalars().first()
    if not task or not task.user_id:
        return False

    if task.refunded_at is not None or task.credits_charged <= 0:
        return False

    idem_key = f"refund:{task_id}"
    existing_tx = await db.execute(
        select(CreditTransaction.id).where(CreditTransaction.idempotency_key == idem_key)
    )
    if existing_tx.scalar_one_or_none() is not None:
        return False

    user_res = await db.execute(
        select(User).where(User.id == task.user_id).with_for_update()
    )
    user = user_res.scalars().first()
    if not user:
        return False

    restore_amount = task.credits_charged
    user.credits += restore_amount
    task.refunded_at = utc_now()

    tx = CreditTransaction(
        user_id=user.id,
        task_db_id=task.id,
        task_ref=task.task_id,
        delta=restore_amount,
        balance_after=user.credits,
        reason="generation_refund",
        actor=actor,
        note=reason[:255] if reason else "Generation failed",
        idempotency_key=idem_key,
    )
    db.add(tx)
    await db.commit()
    logger.info(
        f"[Billing] Refunded task {task_id} to {user.email}: +{restore_amount} credits"
    )
    return True


async def adjust_user_credits(
    db: AsyncSession,
    user_id: uuid.UUID,
    amount: int,
    action: str = "add",
    reason: str = "Admin manual adjustment",
    actor: str = "admin",
    idempotency_key: str | None = None,
) -> User:
    """Safely mutate a user's credit balance and write an audit transaction."""
    if idempotency_key:
        existing = await db.execute(
            select(CreditTransaction.id).where(CreditTransaction.idempotency_key == idempotency_key)
        )
        if existing.scalar_one_or_none() is not None:
            res = await db.execute(select(User).where(User.id == user_id))
            user_obj = res.scalars().first()
            if user_obj:
                return user_obj

    user_res = await db.execute(
        select(User).where(User.id == user_id).with_for_update()
    )
    user = user_res.scalars().first()
    if not user:
        raise ValueError("User not found")

    amt = max(0, int(amount))
    prev_credits = user.credits

    if action == "add":
        user.credits = prev_credits + amt
    elif action == "deduct":
        user.credits = max(0, prev_credits - amt)
    elif action == "set":
        user.credits = amt
    else:
        raise ValueError("Invalid action")

    delta = user.credits - prev_credits

    tx = CreditTransaction(
        user_id=user.id,
        delta=delta,
        balance_after=user.credits,
        reason="admin_adjustment",
        actor=actor,
        note=reason,
        idempotency_key=idempotency_key,
    )
    db.add(tx)
    await db.commit()
    await db.refresh(user)
    return user


async def set_user_plan(
    db: AsyncSession,
    user_id: uuid.UUID,
    plan: str,
    plan_interval: str | None = "monthly",
    grant_cycle_credits: bool = True,
    actor: str = "admin",
    reason: str = "Manual plan update",
    billing_provider: str | None = "manual",
    idempotency_key: str | None = None,
) -> User:
    """Upgrade/downgrade a user's plan and grant additive cycle credits safely."""
    target_plan = plan.lower()
    if target_plan not in (PLAN_FREE, PLAN_PRO):
        raise ValueError(f"Unsupported plan: {plan}")

    user_res = await db.execute(
        select(User).where(User.id == user_id).with_for_update()
    )
    user = user_res.scalars().first()
    if not user:
        raise ValueError("User not found")

    prev_credits = user.credits
    now = utc_now()

    if target_plan == PLAN_PRO:
        user.plan = PLAN_PRO
        user.plan_status = "active"
        user.plan_interval = plan_interval or "monthly"
        if billing_provider:
            user.billing_provider = billing_provider
        days = 365 if user.plan_interval == "yearly" else 30
        user.credits_reset_at = now + timedelta(days=days)
        if grant_cycle_credits:
            user.credits += PRO_MONTHLY_CREDITS
    else:
        user.plan = PLAN_FREE
        user.plan_status = "active"
        user.plan_interval = None
        user.credits_reset_at = None

    delta = user.credits - prev_credits
    if delta != 0 or idempotency_key:
        tx = CreditTransaction(
            user_id=user.id,
            delta=delta,
            balance_after=user.credits,
            reason="plan_cycle_grant" if target_plan == PLAN_PRO else "plan_downgrade",
            actor=actor,
            note=f"{reason} (plan={target_plan})",
            idempotency_key=idempotency_key,
        )
        db.add(tx)

    await db.commit()
    await db.refresh(user)
    return user


async def record_webhook_event_once(
    db: AsyncSession,
    event_id: str,
    provider: str,
    event_type: str,
    payload_summary: dict[str, Any] | None = None,
) -> bool:
    """Return True if event_id has not been seen yet and mark it recorded."""
    existing = await db.execute(
        select(WebhookEvent.event_id).where(WebhookEvent.event_id == event_id)
    )
    if existing.scalar_one_or_none() is not None:
        return False

    db.add(
        WebhookEvent(
            event_id=event_id,
            provider=provider,
            event_type=event_type,
            payload_summary=payload_summary,
        )
    )
    await db.flush()
    return True
