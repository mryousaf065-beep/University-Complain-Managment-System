from collections import defaultdict
import time
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session
from ..auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from ..config import settings
from ..database import get_db
from ..models import User
from ..schemas import (
    LoginRequest,
    SignupResponse,
    StudentRegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _check_rate_limit(key: str, limit: int, window_seconds: int) -> None:
    now = time.time()
    cutoff = now - window_seconds
    entries = [t for t in _rate_buckets[key] if t > cutoff]
    if len(entries) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many authentication requests. Please try again shortly.",
        )
    entries.append(now)
    _rate_buckets[key] = entries


def _register_impl(payload: StudentRegisterRequest, request: Request, db: Session) -> SignupResponse:
    client_ip = request.client.host if request.client else "unknown"
    normalized_email = payload.email.lower().strip()
    _check_rate_limit(f"signup_ip:{client_ip}", 20, 900)

    existing_email = db.query(User).filter(User.email == normalized_email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email is already registered. Please log in.",
        )

    existing_sid = db.query(User).filter(User.student_id == payload.student_id.strip()).first()
    if existing_sid:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Student ID / Registration Number is already registered.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        student_id=payload.student_id.strip(),
        program=payload.program.strip(),
        department=payload.department.strip(),
        phone=payload.phone.strip(),
        role="student",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return SignupResponse(
        message="Account created successfully. Please log in.",
        user=UserOut.model_validate(user),
    )


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_201_CREATED)
def signup_student(payload: StudentRegisterRequest, request: Request, db: Session = Depends(get_db)):
    return _register_impl(payload, request, db)


@router.post("/register", response_model=SignupResponse, status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, request: Request, db: Session = Depends(get_db)):
    return _register_impl(payload, request, db)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(f"login_ip:{client_ip}", 25, 900)

    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    token = create_access_token(user.id, user.role)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
        path="/",
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(key=settings.COOKIE_NAME, path="/")
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user
