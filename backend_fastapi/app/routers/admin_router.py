from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session
from ..auth import require_admin
from ..database import get_db
from ..models import Complaint, ComplaintUpdate, Department, Notification, User
from ..schemas import (
    AdminComplaintUpdateRequest,
    ComplaintOut,
    DashboardStatsOut,
    DepartmentOut,
    UserOut,
)
from ..websocket_manager import ws_manager

router = APIRouter(prefix="/api/admin", tags=["Admin Management"])


@router.get("/stats", response_model=DashboardStatsOut)
def get_stats(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Complaint.status, func.count(Complaint.id)).group_by(Complaint.status).all()
    counts = {status_name: count for status_name, count in rows}
    total = sum(counts.values())
    return DashboardStatsOut(
        total=total,
        pending=counts.get("Pending", 0),
        under_review=counts.get("Under Review", 0),
        resolved=counts.get("Resolved", 0),
        rejected=counts.get("Rejected", 0),
    )


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return db.query(Department).order_by(Department.name.asc()).all()


@router.get("/students", response_model=list[UserOut])
def list_students(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return (
        db.query(User)
        .filter(User.role == "student")
        .order_by(User.created_at.desc())
        .all()
    )


@router.get("/complaints", response_model=list[ComplaintOut])
def list_all_complaints(
    tracking_id: str | None = Query(None),
    category: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Complaint)
    if tracking_id:
        query = query.filter(Complaint.tracking_id.ilike(f"%{tracking_id.strip()}%"))
    if category:
        query = query.filter(Complaint.category == category)
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    return query.order_by(Complaint.created_at.desc()).all()


@router.patch("/complaints/{complaint_id}", response_model=ComplaintOut)
async def update_complaint(
    complaint_id: int,
    payload: AdminComplaintUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    department_name: str | None = complaint.department.name if complaint.department else None
    if payload.department_id is not None:
        dept = db.query(Department).filter(Department.id == payload.department_id).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Department not found.")
        complaint.department_id = dept.id
        department_name = dept.name

    old_status = complaint.status
    complaint.status = payload.status
    if payload.priority:
        complaint.priority = payload.priority
    if payload.admin_remarks:
        complaint.admin_remarks = payload.admin_remarks.strip()

    history = ComplaintUpdate(
        complaint_id=complaint.id,
        updated_by=admin.id,
        old_status=old_status,
        new_status=payload.status,
        department_name=department_name,
        remarks=payload.admin_remarks.strip() if payload.admin_remarks else None,
    )
    db.add(history)

    notification = Notification(
        user_id=complaint.student_id,
        complaint_id=complaint.id,
        tracking_id=complaint.tracking_id,
        title=f"Complaint {complaint.tracking_id} updated to {payload.status}",
        message=payload.admin_remarks.strip()[:480]
        if payload.admin_remarks.strip()
        else f"Your complaint status changed from {old_status} to {payload.status}.",
        new_status=payload.status,
    )
    db.add(notification)
    db.commit()
    db.refresh(complaint)

    await ws_manager.send_to_user(
        complaint.student_id,
        {
            "event": "complaint:updated",
            "complaint_id": complaint.id,
            "tracking_id": complaint.tracking_id,
            "status": complaint.status,
            "admin_remarks": complaint.admin_remarks,
        },
    )
    return complaint
