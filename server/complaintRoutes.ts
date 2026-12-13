import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import {
  requireSessionAdmin,
  requireSessionAuth,
  verifySameOriginCsrf,
  type SessionAuthedRequest,
} from './authRoutes.ts';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, sanitizeUserForClient, type DbUserRow } from './ucmsDb.ts';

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
const VALID_STATUSES = new Set(['Pending', 'Under Review', 'Resolved', 'Rejected']);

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

export const complaintRouter = Router();
complaintRouter.use(verifySameOriginCsrf);
complaintRouter.use(requireSessionAuth);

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

complaintRouter.get('/complaints', (req: SessionAuthedRequest, res: Response) => {
  const user = req.sessionUser!;
  const rows =
    user.role === 'admin'
      ? (db.prepare('SELECT * FROM complaints ORDER BY created_at DESC LIMIT 200').all() as Record<
          string,
          unknown
        >[])
      : (db
          .prepare(
            'SELECT * FROM complaints WHERE student_uid = ? ORDER BY created_at DESC LIMIT 200',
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
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', '', '', ?, ?, ?, ?)`,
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
      ) VALUES (?, ?, ?, ?, 'student', 'New', 'Pending', '', 'Complaint submitted via student portal.', ?)`,
    ).run(updateId, complaintId, user.uid, user.full_name, nowIso);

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
  const row =
    user.role === 'admin'
      ? (db.prepare('SELECT * FROM complaints WHERE upper(tracking_id) = ?').get(trackingId) as
          | Record<string, unknown>
          | undefined)
      : (db
          .prepare(
            'SELECT * FROM complaints WHERE upper(tracking_id) = ? AND student_uid = ?',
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
      .prepare('SELECT id, student_uid FROM complaints WHERE id = ?')
      .get(complaintId) as { id: string; student_uid: string } | undefined;

    if (!complaint) {
      res.status(404).json({ detail: 'Complaint not found.' });
      return;
    }
    if (user.role !== 'admin' && complaint.student_uid !== user.uid) {
      res.status(403).json({ detail: 'Access denied.' });
      return;
    }

    const rows = db
      .prepare('SELECT * FROM complaint_updates WHERE complaint_id = ? ORDER BY created_at ASC')
      .all(complaintId) as Record<string, unknown>[];
    res.json(rows.map(mapUpdateRow));
  },
);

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

complaintRouter.patch(
  '/admin/complaints/:complaintId',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const admin = req.sessionUser!;
    const complaintId = String(req.params.complaintId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const newStatus = typeof body.newStatus === 'string' ? body.newStatus.trim() : '';
    const newPriority = typeof body.newPriority === 'string' ? body.newPriority.trim() : '';
    const departmentId =
      typeof body.departmentId === 'string' ? body.departmentId.trim().slice(0, 64) : '';
    const departmentName =
      typeof body.departmentName === 'string' ? body.departmentName.trim().slice(0, 120) : '';
    const adminRemarks =
      typeof body.adminRemarks === 'string' ? body.adminRemarks.trim().slice(0, 2000) : '';

    if (!VALID_STATUSES.has(newStatus) || !VALID_PRIORITIES.has(newPriority)) {
      res.status(400).json({ detail: 'Invalid complaint status or priority.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM complaints WHERE id = ?')
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ detail: 'Complaint not found.' });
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
         SET status = ?, priority = ?, assigned_department_id = ?,
             assigned_department_name = ?, admin_remarks = ?, updated_at = ?
         WHERE id = ?`,
      ).run(newStatus, newPriority, departmentId, departmentName, adminRemarks, nowIso, complaintId);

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

complaintRouter.get(
  '/admin/students',
  requireSessionAdmin,
  (_req: SessionAuthedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200')
      .all() as unknown as DbUserRow[];
    res.json(rows.map(sanitizeUserForClient));
  },
);

complaintRouter.patch(
  '/admin/students/:uid/role',
  requireSessionAdmin,
  (req: SessionAuthedRequest, res: Response) => {
    const currentAdmin = req.sessionUser!;
    const targetUid = String(req.params.uid || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const grantAdmin = Boolean(body.grantAdmin);

    const target = db
      .prepare('SELECT * FROM users WHERE uid = ?')
      .get(targetUid) as DbUserRow | undefined;

    if (!target) {
      res.status(404).json({ detail: 'User not found.' });
      return;
    }
    if (
      target.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
      target.uid === currentAdmin.uid
    ) {
      res.status(400).json({ detail: 'Cannot modify primary administrator role.' });
      return;
    }

    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE uid = ?').run(
      grantAdmin ? 'admin' : 'student',
      new Date().toISOString(),
      targetUid,
    );
    res.json({ ok: true });
  },
);
