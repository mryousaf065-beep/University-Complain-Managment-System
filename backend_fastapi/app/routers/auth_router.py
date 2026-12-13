from collections import defaultdict
from datetime import datetime, timedelta, timezone
import time
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session
from ..auth import (
    create_access_token,
    generate_numeric_otp,
    get_current_user,
    hash_otp,
    hash_password,
    verify_otp_hash,
    verify_password,
)
from ..config import settings
from ..database import get_db
from ..email_service import EmailDeliveryError, send_otp_email
from ..models import EmailOTP, User
from ..schemas import (
    LoginRequest,
    OtpDispatchResponse,
    ResendOtpRequest,
    StudentRegisterRequest,
    TokenResponse,
    UserOut,
    VerifyOtpRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

OTP_EXPIRY_MINUTES = 5
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_ATTEMPTS = 5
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


def _register_impl(payload: StudentRegisterRequest, request: Request, db: Session) -> OtpDispatchResponse:
    client_ip = request.client.host if request.client else "unknown"
    normalized_email = payload.email.lower().strip()
    _check_rate_limit(f"otp_ip:{client_ip}", 20, 900)
    _check_rate_limit(f"otp_email:{normalized_email}", 5, 900)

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

    otp = generate_numeric_otp()
    otp_hash = hash_otp(normalized_email, otp)

    try:
        send_otp_email(normalized_email, payload.full_name.strip(), otp)
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        student_id=payload.student_id.strip(),
        program=payload.program.strip(),
        department=payload.department.strip(),
        phone=payload.phone.strip(),
        role="student",
        email_verified=False,
    )
    db.add(user)
    db.flush()

    otp_record = EmailOTP(
        user_id=user.id,
        email=normalized_email,
        otp_hash=otp_hash,
        expires_at=now + timedelta(minutes=OTP_EXPIRY_MINUTES),
        attempts=0,
        max_attempts=OTP_MAX_ATTEMPTS,
        last_sent_at=now,
        invalidated=False,
    )
    db.add(otp_record)
    db.commit()

    return OtpDispatchResponse(
        message="Verification code sent to your email address.",
        email=normalized_email,
        expires_in_seconds=OTP_EXPIRY_MINUTES * 60,
        resend_cooldown_seconds=OTP_RESEND_COOLDOWN_SECONDS,
    )


@router.post("/signup", response_model=OtpDispatchResponse, status_code=status.HTTP_201_CREATED)
def signup_student(payload: StudentRegisterRequest, request: Request, db: Session = Depends(get_db)):
    return _register_impl(payload, request, db)


@router.post("/register", response_model=OtpDispatchResponse, status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, request: Request, db: Session = Depends(get_db)):
    return _register_impl(payload, request, db)


@router.post("/verify-otp")
def verify_email_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(f"verify_ip:{client_ip}", 30, 900)

    normalized_email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="No account found for this email address.")
    if user.email_verified:
        return {"message": "Email is already verified. Please log in.", "verified": True}

    otp_record = (
        db.query(EmailOTP)
        .filter(EmailOTP.user_id == user.id, EmailOTP.invalidated.is_(False))
        .order_by(EmailOTP.id.desc())
        .first()
    )
    if not otp_record:
        raise HTTPException(status_code=400, detail="No active OTP found. Please request a new OTP.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if now > otp_record.expires_at:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(status_code=400, detail="Verification code has expired. Please request a new OTP.")

    if otp_record.attempts >= otp_record.max_attempts:
        otp_record.invalidated = True
        db.commit()
        raise HTTPException(status_code=429, detail="Maximum 5 verification attempts exceeded. Please request a new OTP.")

    if not verify_otp_hash(normalized_email, payload.otp, otp_record.otp_hash):
        otp_record.attempts += 1
        remaining = max(0, otp_record.max_attempts - otp_record.attempts)
        if remaining == 0:
            otp_record.invalidated = True
            db.commit()
            raise HTTPException(status_code=429, detail="Incorrect OTP. Maximum 5 attempts reached. Please request a new OTP.")
        db.commit()
        raise HTTPException(status_code=400, detail=f"Incorrect verification code. {remaining} attempt(s) remaining.")

    user.email_verified = True
    db.query(EmailOTP).filter(EmailOTP.user_id == user.id).delete()
    db.commit()
    return {"message": "Email verified successfully. Please log in.", "verified": True}


@router.post("/resend-otp", response_model=OtpDispatchResponse)
def resend_email_otp(payload: ResendOtpRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    normalized_email = payload.email.lower().strip()
    _check_rate_limit(f"otp_ip:{client_ip}", 20, 900)
    _check_rate_limit(f"otp_email:{normalized_email}", 5, 900)

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="No registered account found for this email address.")
    if user.email_verified:
        raise HTTPException(status_code=400, detail="This email is already verified. Please log in.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    latest = (
        db.query(EmailOTP)
        .filter(EmailOTP.user_id == user.id)
        .order_by(EmailOTP.id.desc())
        .first()
    )
    if latest:
        elapsed = (now - latest.last_sent_at).total_seconds()
        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            remaining = int(OTP_RESEND_COOLDOWN_SECONDS - elapsed) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Please wait {remaining} seconds before requesting another OTP.",
            )

    otp = generate_numeric_otp()
    otp_hash = hash_otp(normalized_email, otp)

    try:
        send_otp_email(normalized_email, user.full_name, otp)
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)

    db.query(EmailOTP).filter(EmailOTP.user_id == user.id).delete()
    db.add(
        EmailOTP(
            user_id=user.id,
            email=normalized_email,
            otp_hash=otp_hash,
            expires_at=now + timedelta(minutes=OTP_EXPIRY_MINUTES),
            attempts=0,
            max_attempts=OTP_MAX_ATTEMPTS,
            last_sent_at=now,
            invalidated=False,
        )
    )
    db.commit()

    return OtpDispatchResponse(
        message="A new 6-digit verification code has been sent to your email.",
        email=normalized_email,
        expires_in_seconds=OTP_EXPIRY_MINUTES * 60,
        resend_cooldown_seconds=OTP_RESEND_COOLDOWN_SECONDS,
    )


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
    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email Verification Required. Please verify your email address before logging in.",
        )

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
