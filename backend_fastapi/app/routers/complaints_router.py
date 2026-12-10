import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from ..auth import get_current_user
from ..config import settings
from ..database import get_db
from ..models import COMPLAINT_CATEGORIES, COMPLAINT_PRIORITIES, Complaint, ComplaintUpdate, User
from ..schemas import ComplaintOut
from ..websocket_manager import ws_manager

router = APIRouter(prefix="/api/complaints", tags=["Student Complaints"])

ALLOWED_MIME_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
}


def generate_tracking_id() -> str:
    year = datetime.now(timezone.utc).year
    suffix = secrets.token_hex(3).upper()
    return f"UCMS-{year}-{suffix}"


@router.post("", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
async def submit_complaint(
    category: str = Form(...),
    title: str = Form(..., min_length=3, max_length=160),
    description: str = Form(..., min_length=10, max_length=5000),
    priority: str = Form("Medium"),
    attachment: UploadFile | None = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if category not in COMPLAINT_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid complaint category.")
    if priority not in COMPLAINT_PRIORITIES:
        raise HTTPException(status_code=400, detail="Invalid priority value.")

    attachment_path: str | None = None
    attachment_name: str | None = None

    if attachment and attachment.filename:
        ext = ALLOWED_MIME_TYPES.get(attachment.content_type or "")
        if not ext:
            raise HTTPException(status_code=400, detail="Only PNG, JPG, WEBP, or PDF files allowed.")
        raw = await attachment.read()
        if len(raw) > settings.MAX_UPLOAD_MB * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"Attachment exceeds {settings.MAX_UPLOAD_MB} MB limit.")

        upload_dir = Path(settings.UPLOAD_DIR).resolve()
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"{secrets.token_hex(16)}{ext}"
        dest = (upload_dir / safe_name).resolve()
        if not str(dest).startswith(str(upload_dir) + os.sep):
            raise HTTPException(status_code=400, detail="Invalid attachment destination.")
        dest.write_bytes(raw)
        attachment_path = f"/uploads/{safe_name}"
        attachment_name = attachment.filename[:200]

    complaint = Complaint(
        tracking_id=generate_tracking_id(),
        student_id=current_user.id,
        category=category,
        title=title.strip(),
        description=description.strip(),
        priority=priority,
        status="Pending",
        attachment_path=attachment_path,
        attachment_name=attachment_name,
    )
    db.add(complaint)
    db.flush()

    initial_log = ComplaintUpdate(
        complaint_id=complaint.id,
        updated_by=current_user.id,
        old_status="New",
        new_status="Pending",
        remarks="Complaint registered in portal.",
    )
    db.add(initial_log)
    db.commit()
    db.refresh(complaint)

    await ws_manager.broadcast_admins(
        {
            "event": "complaint:created",
            "tracking_id": complaint.tracking_id,
            "status": complaint.status,
            "category": complaint.category,
        }
    )
    return complaint


@router.get("", response_model=list[ComplaintOut])
def list_my_complaints(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Complaint)
        .filter(Complaint.student_id == current_user.id)
        .order_by(Complaint.created_at.desc())
        .all()
    )


@router.get("/track/{tracking_id}", response_model=ComplaintOut)
def track_complaint(
    tracking_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    complaint = db.query(Complaint).filter(Complaint.tracking_id == tracking_id.strip().upper()).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Tracking ID not found.")
    if current_user.role != "admin" and complaint.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You are not authorized to view this complaint.")
    return complaint
