import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import {
  isValidSafeAvatarUrl,
  requireSessionAdmin,
  requireSessionAuth,
  requireSessionSuperAdmin,
  verifySameOriginCsrf,
  type SessionAuthedRequest,
} from './authRoutes.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  getSystemSettingsMap,
  isAdminRole,
  isSuperAdminUser,
  recordAdminAuditLog,
  resolveUserAccountStatus,
  sanitizeUserForClient,
  type DbUserRole,
  type DbUserRow,
} from './ucmsDb.ts';

const VALID_CATEGORIES = new Set([
  'Academic Issues',
  'Teachers and Faculty',
  'Examination Issues',
  'Fee and Accounts',
  'Hostel Issues',
  'Transport Issues',
  'Library Issues',
  'IT and Internet Issues',
  'Other Issues',
]);

const VALID_PRIORITIES = new Set(['Low', 'Medium', 'High', 'Urgent']);
const VALID_STATUSES = new Set([
  'Submitted',
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
]);
const EMAIL_REGEX = /^[^\s@]+@(?:[^\s@.]{1,}\.)+[^\s@.]{2,}$/;

function generateTrackingId(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `UCMS-${year}-${suffix}`;
}

function mapComplaintRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    trackingId: row.tracking_id,
    studentUid: row.student_uid,
    studentName: row.student_name,
    studentEmail: row.student_email,
    studentIdNumber: row.student_id_number,
    category: row.category,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    assignedDepartmentId: row.assigned_department_id,
    assignedDepartmentName: row.assigned_department_name,
    adminRemarks: row.admin_remarks,
    attachmentUrl: row.attachment_url,
    attachmentName: row.attachment_name,
    deletedAt: row.deleted_at || '',
    deletedBy: row.deleted_by || '',
    deletedByName: row.deleted_by_name || '',
    deletedByRole: row.deleted_by_role || '',
    deleteReason: row.delete_reason || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapUpdateRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    complaintId: row.complaint_id,
    actorUid: row.actor_uid,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    oldStatus: row.old_status,
    newStatus: row.new_status,
    departmentName: row.department_name,
    remarks: row.remarks,
    createdAt: row.created_at,
  };
}

function mapNotificationRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    recipientUid: row.recipient_uid,
    complaintId: row.complaint_id,
    trackingId: row.tracking_id,
    title: row.title,
    message: row.message,
    newStatus: row.new_status,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

function mapAuditLogRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    adminUid: row.admin_uid,
    adminName: row.admin_name,
    adminEmail: row.admin_email,
    actionType: row.action_type,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    previousValues: row.previous_values,
    updatedValues: row.updated_values,
    createdAt: row.created_at,
  };
}

function countActiveSuperAdmins(): number {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM users WHERE role = 'super_admin' AND is_active = 1 AND deleted_at = ''",
    )
    .get() as { cnt: number };
  return row.cnt;
}

export const complaintRouter = Router();
complaintRouter.use(verifySameOriginCsrf);
complaintRouter.use(requireSessionAuth);

// ---------------------------------------------------------------------------
// Departments (authenticated read, admin manage)
// ---------------------------------------------------------------------------
complaintRouter.get('/departments', (_req: SessionAuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM departments ORDER BY name ASC').all() as Record<
    string,
    unknown
  >[];
  res.json(
    rows.map((d) => ({
      id: d.id,
      name: d.name,
      contactOffice: d.contact_office,
      slaHours: d.sla_hours,
      description: d.description,
      createdAt: d.created_at,
    })),
  );
});

complaintRouter.post(
  '/admin/departments',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const contactOffice = typeof body.contactOffice === 'string' ? body.contactOffice.trim() : '';
    const slaHours = Number(body.slaHours);
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';

    if (name.length < 2 || name.length > 120) {
      res.status(400).json({ detail: 'Department name must be between 2 and 120 characters.' });
      return;
    }
    if (contactOffice.length < 2 || contactOffice.length > 160) {
      res.status(400).json({ detail: 'Contact office must be between 2 and 160 characters.' });
      return;
    }
    if (!Number.isInteger(slaHours) || slaHours < 1 || slaHours > 720) {
      res.status(400).json({ detail: 'SLA hours must be a whole number between 1 and 720.' });
      return;
    }

    const id = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || `dept_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const existing = db
      .prepare('SELECT id FROM departments WHERE id = ? OR lower(name) = ?')
      .get(id, name.toLowerCase()) as { id: string } | undefined;
    if (existing) {
      res.status(409).json({ detail: 'A department with this name already exists.' });
      return;
    }

    db.prepare(
      `INSERT INTO departments (id, name, contact_office, sla_hours, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, name, contactOffice, slaHours, description, nowIso);

    recordAdminAuditLog({
      admin,
      actionType: 'DEPARTMENT_CREATED',
      targetType: 'department',
      targetId: id,
      targetLabel: name,
      updatedValues: { name, contactOffice, slaHours, description },
    });

    res.status(201).json({ id, name, contactOffice, slaHours, description, createdAt: nowIso });
  },
);

complaintRouter.patch(
  '/admin/departments/:deptId',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const deptId = String(req.params.deptId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    const existing = db
      .prepare('SELECT * FROM departments WHERE id = ?')
      .get(deptId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ detail: 'Department not found.' });
      return;
    }

    const name =
      typeof body.name === 'string' ? body.name.trim() : String(existing.name);
    const contactOffice =
      typeof body.contactOffice === 'string'
        ? body.contactOffice.trim()
        : String(existing.contact_office);
    const slaHours =
      body.slaHours !== undefined ? Number(body.slaHours) : Number(existing.sla_hours);
    const description =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 400)
        : String(existing.description || '');

    if (name.length < 2 || name.length > 120) {
      res.status(400).json({ detail: 'Department name must be between 2 and 120 characters.' });
      return;
    }
    if (contactOffice.length < 2 || contactOffice.length > 160) {
      res.status(400).json({ detail: 'Contact office must be between 2 and 160 characters.' });
      return;
    }
    if (!Number.isInteger(slaHours) || slaHours < 1 || slaHours > 720) {
      res.status(400).json({ detail: 'SLA hours must be a whole number between 1 and 720.' });
      return;
    }

    db.prepare(
      'UPDATE departments SET name = ?, contact_office = ?, sla_hours = ?, description = ? WHERE id = ?',
    ).run(name, contactOffice, slaHours, description, deptId);

    recordAdminAuditLog({
      admin,
      actionType: 'DEPARTMENT_UPDATED',
      targetType: 'department',
      targetId: deptId,
      targetLabel: name,
      previousValues: {
        name: existing.name,
        contactOffice: existing.contact_office,
        slaHours: existing.sla_hours,
      },
      updatedValues: { name, contactOffice, slaHours },
    });

    res.json({ ok: true });
  },
);

// ---------------------------------------------------------------------------
// Student & Shared Complaints
// ---------------------------------------------------------------------------
complaintRouter.get('/complaints', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  const rows = isAdminRole(user.role)
    ? (db
        .prepare(
          "SELECT * FROM complaints WHERE deleted_at = '' ORDER BY created_at DESC LIMIT 300",
        )
        .all() as Record<string, unknown>[])
    : (db
        .prepare(
          "SELECT * FROM complaints WHERE student_uid = ? AND deleted_at = '' ORDER BY created_at DESC LIMIT 200",
        )
        .all(user.uid) as Record<string, unknown>[]);
  res.json(rows.map(mapComplaintRow));
});

complaintRouter.post('/complaints', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  const body = (req.body || {}) as Record<string, unknown>;
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const priority = typeof body.priority === 'string' ? body.priority.trim() : 'Medium';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const attachmentUrl =
    typeof body.attachmentUrl === 'string' ? body.attachmentUrl.trim().slice(0, 500) : '';
  const attachmentName =
    typeof body.attachmentName === 'string' ? body.attachmentName.trim().slice(0, 200) : '';

  if (!VALID_CATEGORIES.has(category)) {
    res.status(400).json({ detail: 'Invalid complaint category.' });
    return;
  }
  if (!VALID_PRIORITIES.has(priority)) {
    res.status(400).json({ detail: 'Invalid complaint priority.' });
    return;
  }
  if (title.length < 3 || title.length > 160) {
    res.status(400).json({ detail: 'Complaint title must be between 3 and 160 characters.' });
    return;
  }
  if (description.length < 10 || description.length > 5000) {
    res.status(400).json({ detail: 'Description must be between 10 and 5000 characters.' });
    return;
  }

  const complaintId = `cmp_${crypto.randomUUID().replace(/-/g, '')}`;
  const updateId = `upd_${crypto.randomUUID().replace(/-/g, '')}`;
  const trackingId = generateTrackingId();
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO complaints (
        id, tracking_id, student_uid, student_name, student_email, student_id_number,
        category, title, description, priority, status, assigned_department_id,
        assigned_department_name, admin_remarks, attachment_url, attachment_name,
        deleted_at, deleted_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', '', '', '', ?, ?, '', '', ?, ?)`,
    ).run(
      complaintId,
      trackingId,
      user.uid,
      user.full_name,
      user.email,
      user.student_id,
      category,
      title,
      description,
      priority,
      attachmentUrl,
      attachmentName,
      nowIso,
      nowIso,
    );

    db.prepare(
      `INSERT INTO complaint_updates (
        id, complaint_id, actor_uid, actor_name, actor_role,
        old_status, new_status, department_name, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, 'New', 'Submitted', '', 'Complaint submitted via student portal.', ?)`,
    ).run(
      updateId,
      complaintId,
      user.uid,
      user.full_name,
      isAdminRole(user.role) ? 'admin' : 'student',
      nowIso,
    );

    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    res.status(500).json({ detail: 'Could not save complaint.' });
    return;
  }

  res.status(201).json({ complaintId, trackingId });
});

complaintRouter.get('/complaints/track/:trackingId', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  const trackingId = String(req.params.trackingId || '').trim().toUpperCase();
  const row = isAdminRole(user.role)
    ? (db
        .prepare("SELECT * FROM complaints WHERE upper(tracking_id) = ? AND deleted_at = ''")
        .get(trackingId) as Record<string, unknown> | undefined)
    : (db
        .prepare(
          "SELECT * FROM complaints WHERE upper(tracking_id) = ? AND student_uid = ? AND deleted_at = ''",
        )
        .get(trackingId, user.uid) as Record<string, unknown> | undefined);

  if (!row) {
    res.status(404).json({ detail: `No complaint found with tracking ID "${trackingId}".` });
    return;
  }
  res.json(mapComplaintRow(row));
});

complaintRouter.get(
  '/complaints/:complaintId/updates',
  (req: SessionAuthedRequest, res: Response) => {
    const user = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const complaint = db
      .prepare("SELECT id, student_uid FROM complaints WHERE id = ? AND deleted_at = ''")
      .get(complaintId) as { id: string; student_uid: string } | undefined;

    if (!complaint) {
      res.status(404).json({ detail: 'Complaint not found.' });
      return;
    }
    if (!isAdminRole(user.role) && complaint.student_uid !== user.uid) {
      res.status(403).json({ detail: 'Access denied.' });
      return;
    }

    const rows = db
      .prepare('SELECT * FROM complaint_updates WHERE complaint_id = ? ORDER BY created_at ASC')
      .all(complaintId) as Record<string, unknown>[];
    res.json(rows.map(mapUpdateRow));
  },
);

// Explicit API bypass guard: students can never delete any complaint directly
complaintRouter.delete('/complaints/:complaintId', (_req: SessionAuthedRequest, res: Response) => {
  res.status(403).json({
    detail: 'Students are not permitted to delete complaints. Only authorized administrators may archive or delete complaints.',
    code: 'STUDENT_DELETE_FORBIDDEN',
  });
});

complaintRouter.get('/notifications', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  const rows = db
    .prepare(
      'SELECT * FROM notifications WHERE recipient_uid = ? ORDER BY created_at DESC LIMIT 50',
    )
    .all(user.uid) as Record<string, unknown>[];
  res.json(rows.map(mapNotificationRow));
});

complaintRouter.patch(
  '/notifications/:notificationId/read',
  (req: SessionAuthedRequest, res: Response) => {
    const user = req.sessionUser!;
    const notificationId = String(req.params.notificationId || '').trim();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_uid = ?').run(
      notificationId,
      user.uid,
    );
    res.json({ ok: true });
  },
);

complaintRouter.post('/notifications/read-all', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_uid = ?').run(user.uid);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Admin Complete Complaint Control (Edit, Route, Resolve, Soft-Delete)
// ---------------------------------------------------------------------------
complaintRouter.patch(
  '/admin/complaints/:complaintId',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    const existing = db
      .prepare("SELECT * FROM complaints WHERE id = ? AND deleted_at = ''")
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ detail: 'Complaint not found.' });
      return;
    }

    const newStatus =
      typeof body.newStatus === 'string' ? body.newStatus.trim() : String(existing.status);
    const newPriority =
      typeof body.newPriority === 'string' ? body.newPriority.trim() : String(existing.priority);
    const departmentId =
      typeof body.departmentId === 'string'
        ? body.departmentId.trim().slice(0, 64)
        : String(existing.assigned_department_id || '');
    const departmentName =
      typeof body.departmentName === 'string'
        ? body.departmentName.trim().slice(0, 120)
        : String(existing.assigned_department_name || '');
    const adminRemarks =
      typeof body.adminRemarks === 'string'
        ? body.adminRemarks.trim().slice(0, 2000)
        : String(existing.admin_remarks || '');
    const title =
      typeof body.title === 'string' ? body.title.trim() : String(existing.title);
    const description =
      typeof body.description === 'string'
        ? body.description.trim()
        : String(existing.description);
    const category =
      typeof body.category === 'string' ? body.category.trim() : String(existing.category);

    if (!VALID_STATUSES.has(newStatus) || !VALID_PRIORITIES.has(newPriority)) {
      res.status(400).json({ detail: 'Invalid complaint status or priority.' });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ detail: 'Invalid complaint category.' });
      return;
    }
    if (title.length < 3 || title.length > 160) {
      res.status(400).json({ detail: 'Title must be between 3 and 160 characters.' });
      return;
    }
    if (description.length < 10 || description.length > 5000) {
      res.status(400).json({ detail: 'Description must be between 10 and 5000 characters.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updateId = `upd_${crypto.randomUUID().replace(/-/g, '')}`;
    const notifId = `ntf_${crypto.randomUUID().replace(/-/g, '')}`;
    const oldStatus = String(existing.status);
    const trackingId = String(existing.tracking_id);
    const studentUid = String(existing.student_uid);

    const remarksText =
      adminRemarks || `Status changed from ${oldStatus} to ${newStatus}.`;
    const deptSuffix = departmentName ? ` Assigned to ${departmentName}.` : '';
    const notifMessage = (
      adminRemarks
        ? `${adminRemarks.slice(0, 380)}${deptSuffix}`
        : `Status updated from ${oldStatus} to ${newStatus}.${deptSuffix}`
    ).slice(0, 500);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `UPDATE complaints
         SET title = ?, description = ?, category = ?, status = ?, priority = ?,
             assigned_department_id = ?, assigned_department_name = ?, admin_remarks = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        title,
        description,
        category,
        newStatus,
        newPriority,
        departmentId,
        departmentName,
        adminRemarks,
        nowIso,
        complaintId,
      );

      db.prepare(
        `INSERT INTO complaint_updates (
          id, complaint_id, actor_uid, actor_name, actor_role,
          old_status, new_status, department_name, remarks, created_at
        ) VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?, ?)`,
      ).run(
        updateId,
        complaintId,
        admin.uid,
        admin.full_name,
        oldStatus,
        newStatus,
        departmentName,
        remarksText,
        nowIso,
      );

      db.prepare(
        `INSERT INTO notifications (
          id, recipient_uid, complaint_id, tracking_id, title, message, new_status, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      ).run(
        notifId,
        studentUid,
        complaintId,
        trackingId,
        `${trackingId} marked ${newStatus}`.slice(0, 160),
        notifMessage,
        newStatus,
        nowIso,
      );

      recordAdminAuditLog({
        admin,
        actionType: newStatus === 'Resolved' ? 'COMPLAINT_RESOLVED' : 'COMPLAINT_UPDATED',
        targetType: 'complaint',
        targetId: complaintId,
        targetLabel: trackingId,
        previousValues: {
          title: existing.title,
          category: existing.category,
          status: oldStatus,
          priority: existing.priority,
          departmentName: existing.assigned_department_name,
        },
        updatedValues: {
          title,
          category,
          status: newStatus,
          priority: newPriority,
          departmentName,
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to update complaint.' });
      return;
    }

    res.json({ ok: true });
  },
);

// List archived / soft-deleted complaints (Super Admin ONLY)
complaintRouter.get(
  '/admin/complaints/deleted',
  requireSessionSuperAdmin,
  (_req: SessionAuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        "SELECT * FROM complaints WHERE deleted_at != '' ORDER BY deleted_at DESC LIMIT 300",
      )
      .all() as Record<string, unknown>[];
    res.json(rows.map(mapComplaintRow));
  },
);

// Soft-delete / archive complaint (Super Admin always; Admin ONLY when authorized by Super Admin)
complaintRouter.delete(
  '/admin/complaints/:complaintId',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

    // Enforce backend permission boundary: standard Admins require Super Admin authorization
    if (!isSuperAdminUser(admin)) {
      const settings = getSystemSettingsMap();
      if (settings.allowAdminComplaintDelete !== 'true') {
        res.status(403).json({
          detail:
            'Complaint deletion is currently disabled for standard Administrators. A Super Admin must enable this permission.',
          code: 'ADMIN_DELETE_NOT_AUTHORIZED',
        });
        return;
      }
    }

    const existing = db
      .prepare("SELECT * FROM complaints WHERE id = ? AND deleted_at = ''")
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ detail: 'Active complaint not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const actorRoleLabel = isSuperAdminUser(admin) ? 'super_admin' : admin.role;
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Safe archival soft-delete preserves complaint_updates, notifications & audit integrity
      db.prepare(
        `UPDATE complaints
         SET deleted_at = ?, deleted_by = ?, deleted_by_name = ?, deleted_by_role = ?, delete_reason = ?, updated_at = ?
         WHERE id = ?`,
      ).run(nowIso, admin.uid, admin.full_name, actorRoleLabel, reason, nowIso, complaintId);

      recordAdminAuditLog({
        admin,
        actionType: 'COMPLAINT_DELETED',
        targetType: 'complaint',
        targetId: complaintId,
        targetLabel: `${String(existing.tracking_id)} — ${String(existing.title)}`,
        previousValues: {
          complaintId,
          trackingId: existing.tracking_id,
          title: existing.title,
          studentName: existing.student_name,
          studentEmail: existing.student_email,
          status: existing.status,
          category: existing.category,
        },
        updatedValues: {
          complaintId,
          trackingId: existing.tracking_id,
          deletedBy: admin.full_name,
          deletedByEmail: admin.email,
          deletedByRole: actorRoleLabel,
          deletedAt: nowIso,
          state: 'archived_soft_deleted',
          ...(reason ? { reason } : {}),
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to archive/delete complaint.' });
      return;
    }

    res.json({
      ok: true,
      complaintId,
      trackingId: String(existing.tracking_id),
      deletedAt: nowIso,
      message: `Complaint ${String(existing.tracking_id)} ("${String(existing.title)}") was deleted and moved to the recovery archive.`,
    });
  },
);

// Restore soft-deleted complaint (Super Admin ONLY)
complaintRouter.post(
  '/admin/complaints/:complaintId/restore',
  requireSessionSuperAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const actor = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

    const existing = db
      .prepare("SELECT * FROM complaints WHERE id = ? AND deleted_at != ''")
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ detail: 'Archived complaint not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updateId = `upd_${crypto.randomUUID().replace(/-/g, '')}`;
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `UPDATE complaints
         SET deleted_at = '', deleted_by = '', deleted_by_name = '', deleted_by_role = '', delete_reason = '', updated_at = ?
         WHERE id = ?`,
      ).run(nowIso, complaintId);

      db.prepare(
        `INSERT INTO complaint_updates (
          id, complaint_id, actor_uid, actor_name, actor_role,
          old_status, new_status, department_name, remarks, created_at
        ) VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?, ?)`,
      ).run(
        updateId,
        complaintId,
        actor.uid,
        actor.full_name,
        String(existing.status),
        String(existing.status),
        String(existing.assigned_department_name || ''),
        reason
          ? `Complaint restored from archive by Super Admin. Note: ${reason}`
          : 'Complaint restored from archive by Super Admin.',
        nowIso,
      );

      recordAdminAuditLog({
        admin: actor,
        actionType: 'COMPLAINT_RESTORED',
        targetType: 'complaint',
        targetId: complaintId,
        targetLabel: `${String(existing.tracking_id)} — ${String(existing.title)}`,
        previousValues: {
          complaintId,
          trackingId: existing.tracking_id,
          title: existing.title,
          studentName: existing.student_name,
          deletedAt: existing.deleted_at,
          deletedByName: existing.deleted_by_name || existing.deleted_by,
        },
        updatedValues: {
          complaintId,
          trackingId: existing.tracking_id,
          restoredBy: actor.full_name,
          restoredAt: nowIso,
          status: existing.status,
          ...(reason ? { reason } : {}),
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to restore complaint.' });
      return;
    }

    const restored = db
      .prepare('SELECT * FROM complaints WHERE id = ?')
      .get(complaintId) as Record<string, unknown>;

    res.json({
      ok: true,
      complaint: mapComplaintRow(restored),
      message: `Complaint ${String(existing.tracking_id)} has been restored to the active queue.`,
    });
  },
);

// Permanently purge an archived complaint and related child records (Super Admin ONLY, explicitly authorized)
complaintRouter.delete(
  '/admin/complaints/:complaintId/permanent',
  requireSessionSuperAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const actor = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    const existing = db
      .prepare("SELECT * FROM complaints WHERE id = ? AND deleted_at != ''")
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({
        detail:
          'Archived complaint not found. Complaints must be soft-deleted/archived before permanent removal.',
      });
      return;
    }

    const expectedTrackingId = String(existing.tracking_id).trim().toUpperCase();
    const providedConfirmation =
      typeof body.confirmationTrackingId === 'string'
        ? body.confirmationTrackingId.trim().toUpperCase()
        : '';

    if (body.confirmPermanent !== true || providedConfirmation !== expectedTrackingId) {
      res.status(400).json({
        detail: `Permanent deletion requires explicit authorization and confirmation of tracking ID "${expectedTrackingId}".`,
        code: 'PERMANENT_DELETE_CONFIRMATION_REQUIRED',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      const updatesCountRow = db
        .prepare('SELECT COUNT(*) AS cnt FROM complaint_updates WHERE complaint_id = ?')
        .get(complaintId) as { cnt: number };
      const notifsCountRow = db
        .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE complaint_id = ?')
        .get(complaintId) as { cnt: number };

      // Safely remove dependent child rows inside the transaction before deleting parent complaint
      db.prepare('DELETE FROM complaint_updates WHERE complaint_id = ?').run(complaintId);
      db.prepare('DELETE FROM notifications WHERE complaint_id = ?').run(complaintId);
      db.prepare('DELETE FROM complaints WHERE id = ?').run(complaintId);

      recordAdminAuditLog({
        admin: actor,
        actionType: 'COMPLAINT_PERMANENTLY_DELETED',
        targetType: 'complaint',
        targetId: complaintId,
        targetLabel: `${String(existing.tracking_id)} — ${String(existing.title)}`,
        previousValues: {
          complaintId,
          trackingId: existing.tracking_id,
          title: existing.title,
          studentName: existing.student_name,
          studentEmail: existing.student_email,
          status: existing.status,
          category: existing.category,
          originallyDeletedAt: existing.deleted_at,
          originallyDeletedBy: existing.deleted_by_name || existing.deleted_by,
        },
        updatedValues: {
          permanentlyDeletedBy: actor.full_name,
          permanentlyDeletedByEmail: actor.email,
          permanentlyDeletedAt: nowIso,
          removedTimelineEntries: updatesCountRow.cnt,
          removedNotifications: notifsCountRow.cnt,
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to permanently delete complaint.' });
      return;
    }

    res.json({
      ok: true,
      complaintId,
      trackingId: expectedTrackingId,
      message: `Complaint ${expectedTrackingId} and its related records were permanently deleted.`,
    });
  },
);

// ---------------------------------------------------------------------------
// Admin Student Management (View, Edit, Suspend/Activate, Reset PW, Soft Remove & Restore)
// ---------------------------------------------------------------------------
complaintRouter.get(
  '/admin/students',
  requireSessionAdmin,
  (_req: SessionAuthedRequest, res: Response) => {
    // Include all student accounts (Active, Suspended, Removed) plus active admins for counts
    const rows = db
      .prepare(
        "SELECT * FROM users WHERE role = 'student' OR (deleted_at = '' AND removed_at = '') ORDER BY created_at DESC LIMIT 500",
      )
      .all() as unknown as DbUserRow[];
    const countRows = db
      .prepare(
        "SELECT student_uid, COUNT(*) AS cnt FROM complaints WHERE deleted_at = '' GROUP BY student_uid",
      )
      .all() as { student_uid: string; cnt: number }[];
    const countMap = new Map(countRows.map((c) => [c.student_uid, c.cnt]));

    res.json(
      rows.map((u) => ({
        ...sanitizeUserForClient(u),
        complaintCount: countMap.get(u.uid) || 0,
      })),
    );
  },
);

complaintRouter.get(
  '/admin/students/:uid',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const uid = String(req.params.uid || '').trim();
    const user = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbUserRow | undefined;

    if (!user) {
      res.status(404).json({ detail: 'Student account not found.' });
      return;
    }

    const complaints = db
      .prepare(
        "SELECT * FROM complaints WHERE student_uid = ? AND deleted_at = '' ORDER BY created_at DESC",
      )
      .all(uid) as Record<string, unknown>[];

    res.json({
      student: sanitizeUserForClient(user),
      complaints: complaints.map(mapComplaintRow),
    });
  },
);

complaintRouter.patch(
  '/admin/students/:uid',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const uid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    const target = db
      .prepare("SELECT * FROM users WHERE uid = ? AND deleted_at = ''")
      .get(uid) as DbUserRow | undefined;

    if (!target) {
      res.status(404).json({ detail: 'Student account not found.' });
      return;
    }
    if (isAdminRole(target.role) && !isSuperAdminUser(admin)) {
      res.status(403).json({ detail: 'Only Super Administrators can edit administrator accounts.' });
      return;
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : target.full_name;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : target.email;
    const studentId =
      typeof body.studentId === 'string' ? body.studentId.trim() : target.student_id;
    const department =
      typeof body.department === 'string' ? body.department.trim() : target.department;
    const program =
      typeof body.program === 'string' ? body.program.trim().slice(0, 120) : target.program;
    const semester =
      typeof body.semester === 'string' ? body.semester.trim().slice(0, 40) : target.semester;
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : target.phone;
    const avatarUrl =
      typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : target.avatar_url;

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ detail: 'Full name must be between 2 and 120 characters.' });
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 160) {
      res.status(400).json({ detail: 'Please enter a valid email address.' });
      return;
    }
    if (studentId.length < 2 || studentId.length > 40) {
      res.status(400).json({ detail: 'Student ID must be between 2 and 40 characters.' });
      return;
    }
    if (department.length < 2 || department.length > 120) {
      res.status(400).json({ detail: 'Department must be between 2 and 120 characters.' });
      return;
    }
    if (!isValidSafeAvatarUrl(avatarUrl)) {
      res.status(400).json({ detail: 'Invalid avatar URL.' });
      return;
    }

    const emailConflict = db
      .prepare('SELECT uid FROM users WHERE lower(email) = ? AND uid != ?')
      .get(email, uid) as { uid: string } | undefined;
    if (emailConflict) {
      res.status(409).json({ detail: 'Another account already uses this email address.' });
      return;
    }

    const sidConflict = db
      .prepare('SELECT uid FROM users WHERE lower(student_id) = ? AND uid != ?')
      .get(studentId.toLowerCase(), uid) as { uid: string } | undefined;
    if (sidConflict) {
      res.status(409).json({ detail: 'Another account already uses this Student ID.' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE users
       SET full_name = ?, email = ?, student_id = ?, department = ?, program = ?,
           semester = ?, phone = ?, avatar_url = ?, updated_at = ?
       WHERE uid = ?`,
    ).run(fullName, email, studentId, department, program, semester, phone, avatarUrl, nowIso, uid);

    recordAdminAuditLog({
      admin,
      actionType: 'STUDENT_UPDATED',
      targetType: isAdminRole(target.role) ? 'admin' : 'student',
      targetId: uid,
      targetLabel: `${fullName} (${studentId})`,
      previousValues: {
        fullName: target.full_name,
        email: target.email,
        studentId: target.student_id,
        department: target.department,
        program: target.program,
        semester: target.semester,
        phone: target.phone,
      },
      updatedValues: {
        fullName,
        email,
        studentId,
        department,
        program,
        semester,
        phone,
      },
    });

    const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
    res.json({ ok: true, user: sanitizeUserForClient(updated) });
  },
);

complaintRouter.patch(
  '/admin/students/:uid/status',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const uid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const requestedStatus =
      body.status === 'active' || body.status === 'suspended'
        ? body.status
        : body.isActive === false
          ? 'suspended'
          : 'active';
    const reason =
      typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

    const target = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as
      | DbUserRow
      | undefined;

    if (!target) {
      res.status(404).json({ detail: 'Student account not found.' });
      return;
    }
    if (isAdminRole(target.role) || target.uid === admin.uid) {
      res.status(403).json({
        detail: 'Administrator accounts cannot be modified via Student Management.',
      });
      return;
    }

    const previousStatus = resolveUserAccountStatus(target);
    if (previousStatus === 'removed') {
      res.status(400).json({
        detail: 'Removed student accounts must be restored before changing suspension status.',
      });
      return;
    }

    const nextActive = requestedStatus === 'active';
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        'UPDATE users SET is_active = ?, account_status = ?, status_reason = ?, updated_at = ? WHERE uid = ?',
      ).run(nextActive ? 1 : 0, requestedStatus, nextActive ? '' : reason, nowIso, uid);

      if (!nextActive) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      }

      recordAdminAuditLog({
        admin,
        actionType: nextActive ? 'STUDENT_ACTIVATED' : 'STUDENT_SUSPENDED',
        targetType: 'student',
        targetId: uid,
        targetLabel: `${target.full_name} (${target.student_id})`,
        previousValues: {
          studentId: target.student_id,
          accountStatus: previousStatus,
          isActive: target.is_active === 1,
        },
        updatedValues: {
          studentId: target.student_id,
          accountStatus: requestedStatus,
          isActive: nextActive,
          ...(reason ? { reason } : {}),
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to update student account status.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
    res.json({
      ok: true,
      user: sanitizeUserForClient(updated),
      message: nextActive
        ? `Student account ${target.full_name} has been activated.`
        : `Student account ${target.full_name} has been suspended and active sessions revoked.`,
    });
  },
);

complaintRouter.post(
  '/admin/students/:uid/reset-password',
  requireSessionAdmin,
  async (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const uid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ detail: 'Temporary password must be between 8 and 128 characters.' });
      return;
    }

    const target = db
      .prepare("SELECT * FROM users WHERE uid = ? AND deleted_at = '' AND removed_at = ''")
      .get(uid) as DbUserRow | undefined;
    if (!target) {
      res.status(404).json({ detail: 'Active or suspended student account not found.' });
      return;
    }
    if (isAdminRole(target.role) && !isSuperAdminUser(admin)) {
      res.status(403).json({
        detail: 'Only Super Administrators can reset another administrator password.',
      });
      return;
    }

    const hash = await bcrypt.hash(newPassword, 12);
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE uid = ?').run(
      hash,
      nowIso,
      uid,
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);

    recordAdminAuditLog({
      admin,
      actionType: 'STUDENT_PASSWORD_RESET',
      targetType: isAdminRole(target.role) ? 'admin' : 'student',
      targetId: uid,
      targetLabel: `${target.full_name} (${target.email})`,
      updatedValues: { passwordResetByAdmin: true },
    });

    res.json({ ok: true, message: 'Password reset securely. Existing sessions invalidated.' });
  },
);

function handleSoftRemoveStudent(req: SessionAuthedRequest, res: Response): void {
  const admin = req.sessionUser!;
  const uid = String(req.params.uid || '').trim();
  const body = (req.body || {}) as Record<string, unknown>;
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

  const target = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbUserRow | undefined;

  if (!target) {
    res.status(404).json({ detail: 'Student account not found.' });
    return;
  }
  if (isAdminRole(target.role) || target.uid === admin.uid) {
    res.status(403).json({
      detail: 'Administrator accounts cannot be removed via Student Management.',
    });
    return;
  }

  const previousStatus = resolveUserAccountStatus(target);
  if (previousStatus === 'removed') {
    res.status(400).json({ detail: 'This student account has already been removed.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    // Soft-delete preserves complaint history & audit references without cascading deletion
    db.prepare(
      `UPDATE users
       SET is_active = 0, account_status = 'removed', deleted_at = ?, removed_at = ?,
           removed_by = ?, status_reason = ?, updated_at = ?
       WHERE uid = ?`,
    ).run(nowIso, nowIso, admin.uid, reason, nowIso, uid);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);

    recordAdminAuditLog({
      admin,
      actionType: 'STUDENT_REMOVED',
      targetType: 'student',
      targetId: uid,
      targetLabel: `${target.full_name} (${target.student_id})`,
      previousValues: {
        studentId: target.student_id,
        fullName: target.full_name,
        email: target.email,
        department: target.department,
        accountStatus: previousStatus,
      },
      updatedValues: {
        studentId: target.student_id,
        accountStatus: 'removed',
        removedAt: nowIso,
        removedBy: admin.uid,
        ...(reason ? { reason } : {}),
      },
    });

    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    res.status(500).json({ detail: 'Failed to remove student account.' });
    return;
  }

  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
  res.json({
    ok: true,
    user: sanitizeUserForClient(updated),
    message: `Student account ${target.full_name} removed from active portal access. Complaints and audit history preserved.`,
  });
}

complaintRouter.delete('/admin/students/:uid', requireSessionAdmin, handleSoftRemoveStudent);
complaintRouter.post('/admin/students/:uid/remove', requireSessionAdmin, handleSoftRemoveStudent);

complaintRouter.post(
  '/admin/students/:uid/restore',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const uid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

    const target = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbUserRow | undefined;

    if (!target) {
      res.status(404).json({ detail: 'Student account not found.' });
      return;
    }
    if (isAdminRole(target.role) || target.uid === admin.uid) {
      res.status(403).json({
        detail: 'Administrator accounts cannot be restored via Student Management.',
      });
      return;
    }

    const previousStatus = resolveUserAccountStatus(target);
    if (previousStatus !== 'removed') {
      res.status(400).json({ detail: 'Only removed student accounts can be restored.' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Restore account to Active without recreating old sessions
      db.prepare(
        `UPDATE users
         SET is_active = 1, account_status = 'active', deleted_at = '', removed_at = '',
             removed_by = '', status_reason = '', updated_at = ?
         WHERE uid = ?`,
      ).run(nowIso, uid);

      recordAdminAuditLog({
        admin,
        actionType: 'STUDENT_RESTORED',
        targetType: 'student',
        targetId: uid,
        targetLabel: `${target.full_name} (${target.student_id})`,
        previousValues: {
          studentId: target.student_id,
          accountStatus: previousStatus,
          removedAt: target.removed_at || target.deleted_at,
        },
        updatedValues: {
          studentId: target.student_id,
          accountStatus: 'active',
          restoredAt: nowIso,
          ...(reason ? { reason } : {}),
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to restore student account.' });
      return;
    }

    const restored = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
    res.json({
      ok: true,
      user: sanitizeUserForClient(restored),
      message: `Student account ${target.full_name} has been restored to Active status.`,
    });
  },
);

// ---------------------------------------------------------------------------
// Super Admin One-Click Role Management (Promote Student <-> Admin)
// ---------------------------------------------------------------------------
complaintRouter.get(
  '/admin/admins',
  requireSessionSuperAdmin,
  (_req: SessionAuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        "SELECT * FROM users WHERE role IN ('admin', 'super_admin') AND deleted_at = '' AND removed_at = '' ORDER BY CASE WHEN role = 'super_admin' THEN 0 ELSE 1 END, created_at ASC",
      )
      .all() as unknown as DbUserRow[];
    const countRows = db
      .prepare(
        "SELECT student_uid, COUNT(*) AS cnt FROM complaints WHERE deleted_at = '' GROUP BY student_uid",
      )
      .all() as { student_uid: string; cnt: number }[];
    const countMap = new Map(countRows.map((c) => [c.student_uid, c.cnt]));
    res.json(
      rows.map((u) => ({
        ...sanitizeUserForClient(u),
        complaintCount: countMap.get(u.uid) || 0,
      })),
    );
  },
);

complaintRouter.patch(
  '/admin/students/:uid/role',
  requireSessionSuperAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const currentAdmin = req.sessionUser!;
    const targetUid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const grantAdmin =
      typeof body.grantAdmin === 'boolean'
        ? body.grantAdmin
        : body.role === 'admin';
    const requestedRole: DbUserRole = grantAdmin ? 'admin' : 'student';

    const target = db
      .prepare("SELECT * FROM users WHERE uid = ? AND deleted_at = '' AND removed_at = ''")
      .get(targetUid) as DbUserRow | undefined;

    if (!target) {
      res.status(404).json({ detail: 'Active registered user not found.' });
      return;
    }

    const accountStatus = resolveUserAccountStatus(target);
    if (accountStatus === 'removed') {
      res.status(400).json({ detail: 'Removed student accounts cannot be promoted to Admin.' });
      return;
    }
    if (grantAdmin && accountStatus === 'suspended') {
      res.status(400).json({ detail: 'Activate this suspended account before promoting to Admin.' });
      return;
    }

    if (
      target.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
      target.uid === currentAdmin.uid
    ) {
      res.status(400).json({
        detail: 'Cannot modify your own role or the primary Super Administrator account.',
      });
      return;
    }

    if (target.role === 'super_admin' && countActiveSuperAdmins() <= 1) {
      res.status(400).json({
        detail: 'Cannot demote the last active Super Administrator account.',
      });
      return;
    }

    if (target.role === 'super_admin') {
      res.status(403).json({
        detail: 'Super Administrator accounts are protected and cannot be demoted here.',
      });
      return;
    }

    if (target.role === requestedRole) {
      res.json({
        ok: true,
        user: sanitizeUserForClient(target),
        message:
          requestedRole === 'admin'
            ? `${target.full_name} already has Admin access.`
            : `${target.full_name} already has Student role.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE uid = ?').run(
        requestedRole,
        nowIso,
        targetUid,
      );

      recordAdminAuditLog({
        admin: currentAdmin,
        actionType: 'ADMIN_ROLE_CHANGED',
        targetType: 'admin',
        targetId: targetUid,
        targetLabel: `${target.full_name} (${target.email})`,
        previousValues: { role: target.role, studentId: target.student_id },
        updatedValues: {
          role: requestedRole,
          studentId: target.student_id,
          action: requestedRole === 'admin' ? 'promoted_to_admin' : 'revoked_admin_access',
        },
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to update user role.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as unknown as DbUserRow;
    res.json({
      ok: true,
      user: sanitizeUserForClient(updated),
      message:
        requestedRole === 'admin'
          ? `${target.full_name} has been promoted to Admin. Their existing account now has Admin access.`
          : `Admin access removed for ${target.full_name}. Their role is back to Student with account and complaint history preserved.`,
    });
  },
);

// ---------------------------------------------------------------------------
// Immutable Admin Activity Logs (Super Admin ONLY) & Permitted System Settings
// ---------------------------------------------------------------------------
complaintRouter.get(
  '/admin/audit-logs',
  requireSessionSuperAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const actionType = typeof req.query.actionType === 'string' ? req.query.actionType.trim() : '';
    const limitParam = Math.min(200, Math.max(10, Number(req.query.limit) || 100));

    const rows = actionType && actionType !== 'All'
      ? (db
          .prepare(
            'SELECT * FROM admin_activity_logs WHERE action_type = ? ORDER BY created_at DESC LIMIT ?',
          )
          .all(actionType, limitParam) as Record<string, unknown>[])
      : (db
          .prepare('SELECT * FROM admin_activity_logs ORDER BY created_at DESC LIMIT ?')
          .all(limitParam) as Record<string, unknown>[]);

    res.json(rows.map(mapAuditLogRow));
  },
);

complaintRouter.get(
  '/admin/settings',
  requireSessionAdmin,
  (_req: SessionAuthedRequest, res: Response) => {
    res.json(getSystemSettingsMap());
  },
);

complaintRouter.patch(
  '/admin/settings',
  requireSessionSuperAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const actor = req.sessionUser!;
    const body = (req.body || {}) as Record<string, unknown>;
    const previous = getSystemSettingsMap();

    const updates: Record<string, string> = {};
    if (typeof body.portalName === 'string' && body.portalName.trim().length >= 2) {
      updates.portalName = body.portalName.trim().slice(0, 80);
    }
    if (body.allowStudentRegistration !== undefined) {
      updates.allowStudentRegistration = body.allowStudentRegistration ? 'true' : 'false';
    }
    if (body.allowComplaintAttachments !== undefined) {
      updates.allowComplaintAttachments = body.allowComplaintAttachments ? 'true' : 'false';
    }
    if (body.allowAdminComplaintDelete !== undefined) {
      updates.allowAdminComplaintDelete = body.allowAdminComplaintDelete ? 'true' : 'false';
    }
    if (body.defaultSlaHours !== undefined) {
      const sla = Number(body.defaultSlaHours);
      if (!Number.isInteger(sla) || sla < 1 || sla > 720) {
        res.status(400).json({ detail: 'Default SLA hours must be between 1 and 720.' });
        return;
      }
      updates.defaultSlaHours = String(sla);
    }
    if (typeof body.portalAnnouncement === 'string') {
      updates.portalAnnouncement = body.portalAnnouncement.trim().slice(0, 300);
    }

    const nowIso = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET
         setting_value = excluded.setting_value,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    );

    db.exec('BEGIN IMMEDIATE;');
    try {
      for (const [k, v] of Object.entries(updates)) {
        stmt.run(k, v, actor.uid, nowIso);
      }

      const isPermissionOnly =
        Object.keys(updates).length === 1 && updates.allowAdminComplaintDelete !== undefined;

      recordAdminAuditLog({
        admin: actor,
        actionType: isPermissionOnly ? 'ADMIN_DELETE_PERMISSION_UPDATED' : 'SETTINGS_UPDATED',
        targetType: 'system',
        targetId: isPermissionOnly ? 'allowAdminComplaintDelete' : 'system_settings',
        targetLabel: isPermissionOnly
          ? `Admin Complaint Delete Permission: ${updates.allowAdminComplaintDelete === 'true' ? 'ENABLED' : 'DISABLED'}`
          : 'Portal Settings',
        previousValues: isPermissionOnly
          ? { allowAdminComplaintDelete: previous.allowAdminComplaintDelete === 'true' }
          : previous,
        updatedValues: isPermissionOnly
          ? { allowAdminComplaintDelete: updates.allowAdminComplaintDelete === 'true' }
          : updates,
      });

      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      res.status(500).json({ detail: 'Failed to update system settings.' });
      return;
    }

    res.json(getSystemSettingsMap());
  },
);
