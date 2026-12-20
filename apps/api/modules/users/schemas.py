import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict
from .models import UserRole
from modules.billing.schemas import QuotaStatus

class UserBase(BaseModel):
    name: str | None = None
    avatar_url: str | None = None

class UserRead(UserBase):
    model_config = ConfigDict(from_attributes=True)
    
    id: uuid.UUID
    email: str
    role: UserRole
    source_brand: str = "amberlydigital"
    plan: str = "free"
    plan_status: str = "active"
    plan_interval: str | None = None
    credits: int = 0
    credits_reset_at: datetime | None = None
    created_at: datetime
    last_login_at: datetime

class UserProfile(UserRead):
    """Returned by /users/me, includes computed fields."""
    tasks_today: int
    quota: QuotaStatus

class UserUpdate(BaseModel):
    name: str | None = None
    avatar_url: str | None = None

class UserAdminUpdate(BaseModel):
    """For admins to update a user's role or active status."""
    is_active: bool | None = None
    role: UserRole | None = None
