import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class ConsultationCreate(BaseModel):
    contact_name: str = Field(..., min_length=1, max_length=200)
    email: str = Field(..., min_length=3, max_length=320)
    business_name: str = Field(..., min_length=1, max_length=255)
    interested_service: str = Field(..., min_length=1, max_length=150)
    phone: Optional[str] = Field(None, max_length=50)
    message: Optional[str] = Field(None, max_length=4000)
    booking_date: Optional[str] = Field(None, max_length=40)
    booking_time: Optional[str] = Field(None, max_length=40)


class ConsultationRead(BaseModel):
    id: uuid.UUID
    contact_name: str
    email: str
    business_name: str
    phone: Optional[str] = None
    interested_service: str
    message: Optional[str] = None
    booking_date: Optional[str] = None
    booking_time: Optional[str] = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}
