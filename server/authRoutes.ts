import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  SESSION_TTL_MS,
  checkRateLimit,
  db,
  sanitizeUserForClient,
  signSessionToken,
  verifySignedSessionToken,
  type DbUserRow,
} from './ucmsDb.ts';

export const SESSION_COOKIE_NAME = 'ucms_session';

const EMAIL_REGEX = /^[^\s@]+@(?:[^\s@.]{1,}\.)+[^\s@.]{2,}$/;
// Precomputed dummy hash so unknown-email login checks take comparable bcrypt work
const DUMMY_PASSWORD_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO9z0uF7gQ2sP3N6rT1zD5H8m3q3r3u3G';

export interface SessionAuthedRequest extends Request {
  sessionUser?: DbUserRow;
  sessionId?: string;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '');
  return req.secure || proto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function getAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>();
  const raw = [process.env.CORS_ORIGINS, process.env.FRONTEND_ORIGIN]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(',');
  for (const item of raw.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) {
      origins.add(trimmed);
    }
  }
  return origins;
}

export function verifySameOriginCsrf(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  if (getAllowedCorsOrigins().has(normalizedOrigin)) {
    next();
    return;
  }
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  try {
    const originHost = new URL(origin).host;
    if (hostHeader && originHost !== hostHeader) {
      res.status(403).json({ detail: 'Cross-origin state-changing request rejected.' });
      return;
    }
  } catch {
    res.status(403).json({ detail: 'Invalid request origin.' });
    return;
  }
  next();
}

export function getAuthenticatedSession(req: Request): { user: DbUserRow; sessionId: string } | null {
  const cookies = parseCookies(req);
  const rawCookie = cookies[SESSION_COOKIE_NAME];
  if (!rawCookie) return null;

  const sessionId = verifySignedSessionToken(rawCookie);
  if (!sessionId) return null;

  const now = Date.now();
  const row = db
    .prepare(
      `SELECT s.id AS sid, s.expires_at AS s_expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .get(sessionId) as (DbUserRow & { sid: string; s_expires_at: number }) | undefined;

  if (!row || now >= row.s_expires_at || row.is_active !== 1) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    }
    return null;
  }

  return { user: row, sessionId: row.sid };
}

export function requireSessionAuth(
  req: SessionAuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const auth = getAuthenticatedSession(req);
  if (!auth) {
    res.status(401).json({ detail: 'Authentication required. Please log in.' });
    return;
  }
  req.sessionUser = auth.user;
  req.sessionId = auth.sessionId;
  next();
}

export function requireSessionAdmin(
  req: SessionAuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.sessionUser || req.sessionUser.role !== 'admin') {
    res.status(403).json({ detail: 'Administrator privileges required.' });
    return;
  }
  next();
}

export const authRouter = Router();

authRouter.use(verifySameOriginCsrf);

async function handleSignup(req: Request, res: Response): Promise<void> {
  const body = (req.body || {}) as Record<string, unknown>;
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
  const department = typeof body.department === 'string' ? body.department.trim() : '';
  const program =
    typeof body.program === 'string' && body.program.trim()
      ? body.program.trim().slice(0, 120)
      : 'University Degree Program';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (fullName.length < 2 || fullName.length > 120) {
    res.status(400).json({ detail: 'Full name must be between 2 and 120 characters.' });
    return;
  }
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    res.status(400).json({ detail: 'Please enter a valid email address.' });
    return;
  }
  if (studentId.length < 3 || studentId.length > 40) {
    res.status(400).json({
      detail: 'Student ID / Registration Number must be between 3 and 40 characters.',
    });
    return;
  }
  if (department.length < 2 || department.length > 120) {
    res.status(400).json({ detail: 'Please enter your university department.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ detail: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ detail: 'Password and Confirm Password do not match.' });
    return;
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`signup_ip:${clientIp}`, 20, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      detail: `Too many registration requests. Please try again in ${ipLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
    return;
  }

  const existingByEmail = db
    .prepare('SELECT id FROM users WHERE lower(email) = ?')
    .get(email) as { id: number } | undefined;

  if (existingByEmail) {
    res.status(409).json({
      detail: 'This email is already registered. Please log in.',
      code: 'EMAIL_EXISTS',
    });
    return;
  }

  const existingByStudentId = db
    .prepare('SELECT id FROM users WHERE lower(student_id) = ?')
    .get(studentId.toLowerCase()) as { id: number } | undefined;

  if (existingByStudentId) {
    res.status(409).json({
      detail: 'This Student ID / Registration Number is already registered.',
      code: 'STUDENT_ID_EXISTS',
    });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const nowIso = new Date().toISOString();
  const uid = `usr_${crypto.randomUUID().replace(/-/g, '')}`;
  const role = email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'student';

  try {
    db.prepare(
      `INSERT INTO users (
        uid, full_name, email, student_id, program, department, phone,
        password_hash, email_verified, role, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
    ).run(
      uid,
      fullName,
      email,
      studentId,
      program,
      department,
      phone,
      passwordHash,
      role,
      nowIso,
      nowIso,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('users.email')) {
      res.status(409).json({
        detail: 'This email is already registered. Please log in.',
        code: 'EMAIL_EXISTS',
      });
      return;
    }
    if (msg.includes('users.student_id')) {
      res.status(409).json({
        detail: 'This Student ID / Registration Number is already registered.',
        code: 'STUDENT_ID_EXISTS',
      });
      return;
    }
    res.status(500).json({ detail: 'Failed to create account. Please try again.' });
    return;
  }

  const createdUser = db
    .prepare('SELECT * FROM users WHERE uid = ?')
    .get(uid) as DbUserRow | undefined;

  res.status(201).json({
    message: 'Account created successfully. Please log in.',
    user: createdUser ? sanitizeUserForClient(createdUser) : undefined,
  });
}

authRouter.post('/signup', (req, res) => {
  void handleSignup(req, res);
});

authRouter.post('/register', (req, res) => {
  void handleSignup(req, res);
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email) || !password) {
    res.status(400).json({ detail: 'Please enter both your email address and password.' });
    return;
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`login_ip:${clientIp}`, 25, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      detail: `Too many login attempts. Please wait ${ipLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE lower(email) = ?')
    .get(email) as DbUserRow | undefined;

  if (!user) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }

  const passwordValid = await bcrypt.compare(password, user.password_hash);
  if (!passwordValid) {
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ detail: 'Account is deactivated. Contact campus administration.' });
    return;
  }

  const nowMs = Date.now();
  const sessionId = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowMs);
  db.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    sessionId,
    user.id,
    nowMs + SESSION_TTL_MS,
    nowMs,
  );

  const signedToken = signSessionToken(sessionId);
  setSessionCookie(req, res, signedToken);

  res.json({
    message: 'Login successful.',
    user: sanitizeUserForClient(user),
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const cookies = parseCookies(req);
  const rawCookie = cookies[SESSION_COOKIE_NAME];
  if (rawCookie) {
    const sessionId = verifySignedSessionToken(rawCookie);
    if (sessionId) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    }
  }
  clearSessionCookie(req, res);
  res.json({ message: 'Logged out successfully.' });
});

authRouter.get('/me', (req: Request, res: Response) => {
  const auth = getAuthenticatedSession(req);
  if (!auth) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: sanitizeUserForClient(auth.user),
  });
});

authRouter.use((req: Request, res: Response) => {
  res.status(404).json({
    detail: `Authentication endpoint not found: ${req.method} ${req.originalUrl || req.url}`,
    code: 'ENDPOINT_NOT_FOUND',
  });
});
