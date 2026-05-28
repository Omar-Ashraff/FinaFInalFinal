from pydantic import BaseModel
from typing import Optional


class LoginRequest(BaseModel):
    email: str
    password: str


class CreateUserRequest(BaseModel):
    email: str
    name: str
    password: str
    role: str
    company_id: Optional[int] = None


class UpdateUserRequest(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    company_id: Optional[int] = None


class CreateCompanyRequest(BaseModel):
    name: str
    subscription_tier: str = "starter"
    billing_email: Optional[str] = None
    api_calls_limit: int = 100


class UpdateCompanyRequest(BaseModel):
    name: Optional[str] = None
    subscription_tier: Optional[str] = None
    subscription_status: Optional[str] = None
    billing_email: Optional[str] = None
    api_calls_limit: Optional[int] = None


class AssignModeratorRequest(BaseModel):
    moderator_id: int
    company_id: int
