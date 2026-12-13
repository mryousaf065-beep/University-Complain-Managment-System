from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field, model_validator

CategoryType = Literal[
    "Academic Issues",
    "Teachers and Faculty",
    "Examination Issues",
    "Fee and Accounts",
    "Hostel Issues",
    "Transport Issues",
    "Library Issues",
    "IT and Internet Issues",
    "Other Issues",
]

StatusType = Literal["Pending", "Under Review", "Resolved", "Rejected"]
PriorityType = Literal["Low", "Medium", "High", "Urgent"]


class StudentRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str | None = Field(default=None, min_length=8, max_length=128)
    student_id: str = Field(min_length=3, max_length=40)
    program: str = Field(default="University Degree Program", min_length=2, max_length=120)
    department: str = Field(min_length=2, max_length=120)
    phone: str = Field(default="", max_length=30)

    @model_validator(mode="after")
    def validate_passwords(self):
        if self.confirm_password is not None and self.password != self.confirm_password:
            raise ValueError("Password and Confirm Password do not match.")
        return self


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(pattern=r"^\d{6}$")


class ResendOtpRequest(BaseModel):
    email: EmailStr


class OtpDispatchResponse(BaseModel):
    message: str
    email: EmailStr
    expires_in_seconds: int = 300
    resend_cooldown_seconds: int = 60


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    student_id: str | None
    program: str | None
    department: str | None
    phone: str | None
    role: Literal["student", "admin"]
    email_verified: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class DepartmentOut(BaseModel):
    id: int
    code: str
    name: str
    contact_office: str
    sla_hours: int
    description: str | None

    model_config = {"from_attributes": True}


class ComplaintUpdateOut(BaseModel):
    id: int
    old_status: str
    new_status: StatusType
    department_name: str | None
    remarks: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class ComplaintOut(BaseModel):
    id: int
    tracking_id: str
    student_id: int
    department_id: int | None
    category: CategoryType
    title: str
    description: str
    priority: PriorityType
    status: StatusType
    admin_remarks: str | None
    attachment_path: str | None
    attachment_name: str | None
    created_at: datetime
    updated_at: datetime
    updates: list[ComplaintUpdateOut] = []

    model_config = {"from_attributes": True}


class AdminComplaintUpdateRequest(BaseModel):
    status: StatusType
    department_id: int | None = None
    priority: PriorityType | None = None
    admin_remarks: str = Field(default="", max_length=2000)


class DashboardStatsOut(BaseModel):
    total: int
    pending: int
    under_review: int
    resolved: int
    rejected: int


class NotificationOut(BaseModel):
    id: int
    complaint_id: int
    tracking_id: str
    title: str
    message: str
    new_status: StatusType
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}
