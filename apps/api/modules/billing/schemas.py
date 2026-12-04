import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class QuotaStatus(BaseModel):
    plan: str = "free"
    plan_status: str = "active"
    plan_interval: str | None = None
    credits: int = 0
    credits_reset_at: datetime | None = None
    active_jobs: int = 0
    max_concurrent_jobs: int = 1


class CreditTransactionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    task_ref: str | None = None
    delta: int
    balance_after: int
    reason: str
    actor: str
    note: str | None = None
    created_at: datetime


class AdminPlanUpdateRequest(BaseModel):
    plan: Literal["free", "pro"]
    plan_interval: Literal["monthly", "yearly"] | None = "monthly"
    grant_cycle_credits: bool = True
    reason: str = "Admin manual plan update"


class AdminCreditAdjustmentRequest(BaseModel):
    amount: int = Field(..., ge=0)
    action: Literal["add", "deduct", "set"] = "add"
    reason: str = "Admin manual adjustment"
