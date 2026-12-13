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
export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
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
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'student',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pending_signups (
    email TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    student_id TEXT NOT NULL,
    program TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    last_sent_at INTEGER NOT NULL,
    invalidated INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_otps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    last_sent_at INTEGER NOT NULL,
    invalidated INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_email_otps_email ON email_otps(email);
  CREATE INDEX IF NOT EXISTS idx_email_otps_user ON email_otps(user_id);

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
    status TEXT NOT NULL DEFAULT 'Pending',
    assigned_department_id TEXT NOT NULL DEFAULT '',
    assigned_department_name TEXT NOT NULL DEFAULT '',
    admin_remarks TEXT NOT NULL DEFAULT '',
    attachment_url TEXT NOT NULL DEFAULT '',
    attachment_name TEXT NOT NULL DEFAULT '',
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
`);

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

export interface DbUserRow {
  id: number;
  uid: string;
  full_name: string;
  email: string;
  student_id: string;
  program: string;
  department: string;
  phone: string;
  password_hash: string;
  email_verified: number;
  role: 'student' | 'admin';
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface DbOtpRow {
  id: number;
  user_id: number;
  email: string;
  otp_hash: string;
  expires_at: number;
  attempts: number;
  max_attempts: number;
  last_sent_at: number;
  invalidated: number;
  created_at: number;
}

export function hashOtp(email: string, otp: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(`${salt}:${email.toLowerCase()}:${otp}`)
    .digest('hex');
  return `${salt}:${digest}`;
}

export function verifyOtpHash(email: string, otp: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, storedDigest] = parts;
  const computedDigest = crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(`${salt}:${email.toLowerCase()}:${otp}`)
    .digest('hex');
  const a = Buffer.from(computedDigest, 'hex');
  const b = Buffer.from(storedDigest, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateNumericOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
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
  return {
    uid: user.uid,
    fullName: user.full_name,
    email: user.email,
    studentId: user.student_id,
    program: user.program,
    department: user.department,
    phone: user.phone,
    role: user.role,
    emailVerified: Boolean(user.email_verified),
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}
