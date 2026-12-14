import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY ||
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT,
);

function resolveDataDir(): string {
  const preferred = IS_SERVERLESS
    ? path.resolve(os.tmpdir(), 'ucms-data')
    : path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallback = path.resolve(os.tmpdir(), 'ucms-data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const DATA_DIR = resolveDataDir();

const DB_PATH = path.join(DATA_DIR, 'ucms.sqlite');
const SECRET_PATH = path.join(DATA_DIR, '.ucms_secret');

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mryousaf065@gmail.com';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function loadOrCreateSecret(): string {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_PATH, generated, { mode: 0o600 });
  return generated;
}

export const SERVER_SECRET = loadOrCreateSecret();

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    student_id TEXT NOT NULL UNIQUE,
    program TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL,
    semester TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 1,
    role TEXT NOT NULL DEFAULT 'student',
    is_active INTEGER NOT NULL DEFAULT 1,
    account_status TEXT NOT NULL DEFAULT 'active',
    deleted_at TEXT NOT NULL DEFAULT '',
    removed_at TEXT NOT NULL DEFAULT '',
    removed_by TEXT NOT NULL DEFAULT '',
    status_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  DROP TABLE IF EXISTS pending_signups;
  DROP TABLE IF EXISTS email_otps;

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS rate_limits (
    rl_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    contact_office TEXT NOT NULL,
    sla_hours INTEGER NOT NULL DEFAULT 48,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY,
    tracking_id TEXT NOT NULL UNIQUE,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_email TEXT NOT NULL,
    student_id_number TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'Medium',
    status TEXT NOT NULL DEFAULT 'Submitted',
    assigned_department_id TEXT NOT NULL DEFAULT '',
    assigned_department_name TEXT NOT NULL DEFAULT '',
    admin_remarks TEXT NOT NULL DEFAULT '',
    attachment_url TEXT NOT NULL DEFAULT '',
    attachment_name TEXT NOT NULL DEFAULT '',
    deleted_at TEXT NOT NULL DEFAULT '',
    deleted_by TEXT NOT NULL DEFAULT '',
    deleted_by_name TEXT NOT NULL DEFAULT '',
    deleted_by_role TEXT NOT NULL DEFAULT '',
    delete_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_complaints_student ON complaints(student_uid);
  CREATE INDEX IF NOT EXISTS idx_complaints_tracking ON complaints(tracking_id);

  CREATE TABLE IF NOT EXISTS complaint_updates (
    id TEXT PRIMARY KEY,
    complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    actor_uid TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    old_status TEXT NOT NULL,
    new_status TEXT NOT NULL,
    department_name TEXT NOT NULL DEFAULT '',
    remarks TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_updates_complaint ON complaint_updates(complaint_id);

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_uid TEXT NOT NULL,
    complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    tracking_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    new_status TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_uid);

  CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id TEXT PRIMARY KEY,
    admin_uid TEXT NOT NULL,
    admin_name TEXT NOT NULL,
    admin_email TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    target_label TEXT NOT NULL DEFAULT '',
    previous_values TEXT NOT NULL DEFAULT '',
    updated_values TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_activity_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_activity_logs(action_type);

  CREATE TABLE IF NOT EXISTS system_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
`);

// Safe additive column migrations for pre-existing databases (preserves all existing records)
function ensureColumn(tableName: string, columnName: string, alterSql: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(alterSql);
  }
}

ensureColumn('users', 'semester', "ALTER TABLE users ADD COLUMN semester TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'avatar_url', "ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'deleted_at', "ALTER TABLE users ADD COLUMN deleted_at TEXT NOT NULL DEFAULT ''");
ensureColumn(
  'users',
  'account_status',
  "ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active'",
);
ensureColumn('users', 'removed_at', "ALTER TABLE users ADD COLUMN removed_at TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'removed_by', "ALTER TABLE users ADD COLUMN removed_by TEXT NOT NULL DEFAULT ''");
ensureColumn(
  'users',
  'status_reason',
  "ALTER TABLE users ADD COLUMN status_reason TEXT NOT NULL DEFAULT ''",
);
ensureColumn(
  'complaints',
  'deleted_at',
  "ALTER TABLE complaints ADD COLUMN deleted_at TEXT NOT NULL DEFAULT ''",
);
ensureColumn(
  'complaints',
  'deleted_by',
  "ALTER TABLE complaints ADD COLUMN deleted_by TEXT NOT NULL DEFAULT ''",
);
ensureColumn(
  'complaints',
  'deleted_by_name',
  "ALTER TABLE complaints ADD COLUMN deleted_by_name TEXT NOT NULL DEFAULT ''",
);
ensureColumn(
  'complaints',
  'deleted_by_role',
  "ALTER TABLE complaints ADD COLUMN deleted_by_role TEXT NOT NULL DEFAULT ''",
);
ensureColumn(
  'complaints',
  'delete_reason',
  "ALTER TABLE complaints ADD COLUMN delete_reason TEXT NOT NULL DEFAULT ''",
);

// Safely normalize any pre-existing soft-deleted or deactivated rows
db.exec(`
  UPDATE users
  SET account_status = 'removed',
      removed_at = CASE WHEN removed_at = '' THEN deleted_at ELSE removed_at END,
      is_active = 0
  WHERE deleted_at != '' AND account_status != 'removed';

  UPDATE users
  SET account_status = 'suspended'
  WHERE deleted_at = '' AND is_active = 0 AND account_status = 'active';
`);

// Promote bootstrapped primary administrator to super_admin safely if present
db.prepare(
  "UPDATE users SET role = 'super_admin' WHERE lower(email) = ? AND role = 'admin'",
).run(BOOTSTRAPPED_ADMIN_EMAIL);

const SEED_DEPARTMENTS = [
  {
    id: 'academic',
    name: 'Office of Academic Affairs',
    contact_office: 'Administration Block, Room 104',
    sla_hours: 48,
    description: 'Course registration, curriculum conflicts, and credit transfers.',
  },
  {
    id: 'faculty',
    name: 'Faculty & Deans Council',
    contact_office: 'Academic Wing, Suite 210',
    sla_hours: 72,
    description: 'Faculty conduct, class scheduling, and instructional grievances.',
  },
  {
    id: 'examinations',
    name: 'Controller of Examinations',
    contact_office: 'Exam Cell Building, Ground Floor',
    sla_hours: 24,
    description: 'Grade re-evaluations, exam timetables, and transcript holds.',
  },
  {
    id: 'finance',
    name: 'Student Accounts & Finance',
    contact_office: 'Bursar Hall, Counter 1-4',
    sla_hours: 48,
    description: 'Tuition invoices, scholarship disbursements, and fee refunds.',
  },
  {
    id: 'hostel',
    name: 'Residential & Hostel Services',
    contact_office: 'Student Village Warden Office',
    sla_hours: 24,
    description: 'Dormitory maintenance, utilities, and dining hall standards.',
  },
  {
    id: 'transport',
    name: 'Campus Transport Authority',
    contact_office: 'North Gate Fleet Office',
    sla_hours: 36,
    description: 'Shuttle routes, bus passes, and transit schedules.',
  },
  {
    id: 'library',
    name: 'Central Library Administration',
    contact_office: 'Main Library, Mezzanine Desk',
    sla_hours: 48,
    description: 'Digital journal access, book lending, and study hall facilities.',
  },
  {
    id: 'it_support',
    name: 'Information Technology Services',
    contact_office: 'Tech Center, Helpdesk Lab 2',
    sla_hours: 12,
    description: 'Campus Wi-Fi, LMS access, student email, and lab hardware.',
  },
  {
    id: 'student_affairs',
    name: 'Office of Student Affairs',
    contact_office: 'Student Union Building, Room 12',
    sla_hours: 48,
    description: 'General campus welfare, student organizations, and interdisciplinary matters.',
  },
];

const seedStmt = db.prepare(`
  INSERT OR IGNORE INTO departments (id, name, contact_office, sla_hours, description, created_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);
const seedTime = new Date().toISOString();
for (const d of SEED_DEPARTMENTS) {
  seedStmt.run(d.id, d.name, d.contact_office, d.sla_hours, d.description, seedTime);
}

const DEFAULT_SETTINGS: Record<string, string> = {
  portalName: 'KUST Campus Care',
  allowStudentRegistration: 'true',
  allowComplaintAttachments: 'true',
  allowAdminComplaintDelete: 'true',
  defaultSlaHours: '48',
  portalAnnouncement: '',
};
const seedSettingStmt = db.prepare(`
  INSERT OR IGNORE INTO system_settings (setting_key, setting_value, updated_by, updated_at)
  VALUES (?, ?, 'system', ?)
`);
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
  seedSettingStmt.run(k, v, seedTime);
}
// Upgrade default system-seeded value so standard Admins have complaint delete permission unless Super Admin explicitly disabled it
db.prepare(
  "UPDATE system_settings SET setting_value = 'true' WHERE setting_key = 'allowAdminComplaintDelete' AND updated_by = 'system' AND setting_value = 'false'",
).run();

export type DbUserRole = 'student' | 'admin' | 'super_admin';
export type DbAccountStatus = 'active' | 'suspended' | 'removed';

export interface DbUserRow {
  id: number;
  uid: string;
  full_name: string;
  email: string;
  student_id: string;
  program: string;
  department: string;
  semester: string;
  phone: string;
  avatar_url: string;
  password_hash: string;
  email_verified: number;
  role: DbUserRole;
  is_active: number;
  account_status: string;
  deleted_at: string;
  removed_at: string;
  removed_by: string;
  status_reason: string;
  created_at: string;
  updated_at: string;
}

export function resolveUserAccountStatus(
  user: Pick<DbUserRow, 'account_status' | 'is_active' | 'deleted_at' | 'removed_at'>,
): DbAccountStatus {
  if (user.account_status === 'removed' || Boolean(user.deleted_at) || Boolean(user.removed_at)) {
    return 'removed';
  }
  if (user.account_status === 'suspended' || user.is_active !== 1) {
    return 'suspended';
  }
  return 'active';
}

export function isAdminRole(role: string): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isSuperAdminUser(user: Pick<DbUserRow, 'role' | 'email'>): boolean {
  return user.role === 'super_admin' || user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
}

export function signSessionToken(sessionId: string): string {
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

export function verifySignedSessionToken(cookieVal: string): string | null {
  const parts = cookieVal.split('.');
  if (parts.length !== 2) return null;
  const [sessionId, sig] = parts;
  if (!/^[a-f0-9]{64}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(sig)) return null;
  const expectedSig = crypto.createHmac('sha256', SERVER_SECRET).update(sessionId).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sessionId;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const row = db
    .prepare('SELECT rl_key, count, reset_at FROM rate_limits WHERE rl_key = ?')
    .get(key) as { rl_key: string; count: number; reset_at: number } | undefined;

  if (!row || now >= row.reset_at) {
    db.prepare(
      'INSERT INTO rate_limits (rl_key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(rl_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at',
    ).run(key, now + windowMs);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (row.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((row.reset_at - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  db.prepare('UPDATE rate_limits SET count = count + 1 WHERE rl_key = ?').run(key);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function sanitizeUserForClient(user: DbUserRow) {
  const accountStatus = resolveUserAccountStatus(user);
  return {
    uid: user.uid,
    fullName: user.full_name,
    email: user.email,
    studentId: user.student_id,
    program: user.program,
    department: user.department,
    semester: user.semester || '',
    phone: user.phone,
    avatarUrl: user.avatar_url || '',
    role: user.role,
    accountStatus,
    isActive: accountStatus === 'active',
    deletedAt: user.deleted_at || user.removed_at || '',
    removedAt: user.removed_at || user.deleted_at || '',
    removedBy: user.removed_by || '',
    statusReason: user.status_reason || '',
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

export function recordAdminAuditLog(input: {
  admin: Pick<DbUserRow, 'uid' | 'full_name' | 'email'>;
  actionType: string;
  targetType: 'student' | 'complaint' | 'admin' | 'department' | 'system';
  targetId: string;
  targetLabel?: string;
  previousValues?: Record<string, unknown> | null;
  updatedValues?: Record<string, unknown> | null;
}): void {
  const id = `aud_${crypto.randomUUID().replace(/-/g, '')}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO admin_activity_logs (
      id, admin_uid, admin_name, admin_email, action_type,
      target_type, target_id, target_label, previous_values, updated_values, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.admin.uid,
    input.admin.full_name.slice(0, 120),
    input.admin.email.slice(0, 160),
    input.actionType.slice(0, 64),
    input.targetType,
    input.targetId.slice(0, 128),
    (input.targetLabel || '').slice(0, 200),
    input.previousValues ? JSON.stringify(input.previousValues).slice(0, 4000) : '',
    input.updatedValues ? JSON.stringify(input.updatedValues).slice(0, 4000) : '',
    nowIso,
  );
}

export function getSystemSettingsMap(): Record<string, string> {
  const rows = db
    .prepare('SELECT setting_key, setting_value FROM system_settings')
    .all() as { setting_key: string; setting_value: string }[];
  const result: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    result[r.setting_key] = r.setting_value;
  }
  return result;
}
