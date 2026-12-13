import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { EmailDeliveryError, sendOtpEmail } from './emailService.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  SESSION_TTL_MS,
  checkRateLimit,
  db,
  generateNumericOtp,
  hashOtp,
  sanitizeUserForClient,
  signSessionToken,
  verifyOtpHash,
  verifySignedSessionToken,
  type DbOtpRow,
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

  if (!row || now >= row.s_expires_at || row.is_active !== 1 || row.email_verified !== 1) {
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

interface PendingSignupRow {
  email: string;
  full_name: string;
  student_id: string;
  program: string;
  department: string;
  phone: string;
  password_hash: string;
  otp_hash: string;
  expires_at: number;
  attempts: number;
  max_attempts: number;
  last_sent_at: number;
  invalidated: number;
  created_at: number;
}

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
  const ipLimit = checkRateLimit(`otp_send_ip:${clientIp}`, 20, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      detail: `Too many registration requests. Please try again in ${ipLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
    return;
  }

  const existingByEmail = db
    .prepare('SELECT id, email_verified FROM users WHERE lower(email) = ?')
    .get(email) as { id: number; email_verified: number } | undefined;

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

  const emailLimit = checkRateLimit(`otp_send_email:${email}`, 5, 15 * 60 * 1000);
  if (!emailLimit.allowed) {
    res.status(429).json({
      detail: `Too many OTP requests for this email. Please wait ${emailLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: emailLimit.retryAfterSeconds,
    });
    return;
  }

  const nowMs = Date.now();
  // Clean up expired pending signups before checking pending conflicts
  db.prepare('DELETE FROM pending_signups WHERE expires_at < ?').run(nowMs - OTP_EXPIRY_MS);

  const existingPendingSameEmail = db
    .prepare('SELECT last_sent_at FROM pending_signups WHERE lower(email) = ?')
    .get(email) as { last_sent_at: number } | undefined;

  if (existingPendingSameEmail && nowMs - existingPendingSameEmail.last_sent_at < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (nowMs - existingPendingSameEmail.last_sent_at)) / 1000,
    );
    res.status(429).json({
      detail: `A verification code was already sent to this email. Please wait ${retryAfterSeconds}s before requesting a new code.`,
      code: 'COOLDOWN_ACTIVE',
      retryAfterSeconds,
    });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const otp = generateNumericOtp();
  const otpHash = hashOtp(email, otp);

  try {
    await sendOtpEmail({
      toEmail: email,
      recipientName: fullName,
      otp,
    });
  } catch (err) {
    if (err instanceof EmailDeliveryError) {
      res.status(err.statusCode).json({ detail: err.message, code: err.code });
      return;
    }
    res.status(502).json({
      detail: 'Unable to send verification email. Please try again.',
      code: 'EMAIL_DELIVERY_FAILED',
    });
    return;
  }

  db.prepare(
    `INSERT INTO pending_signups (
      email, full_name, student_id, program, department, phone,
      password_hash, otp_hash, expires_at, attempts, max_attempts,
      last_sent_at, invalidated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?)
    ON CONFLICT(email) DO UPDATE SET
      full_name = excluded.full_name,
      student_id = excluded.student_id,
      program = excluded.program,
      department = excluded.department,
      phone = excluded.phone,
      password_hash = excluded.password_hash,
      otp_hash = excluded.otp_hash,
      expires_at = excluded.expires_at,
      attempts = 0,
      invalidated = 0,
      last_sent_at = excluded.last_sent_at`,
  ).run(
    email,
    fullName,
    studentId,
    program,
    department,
    phone,
    passwordHash,
    otpHash,
    nowMs + OTP_EXPIRY_MS,
    OTP_MAX_ATTEMPTS,
    nowMs,
    nowMs,
  );

  res.status(201).json({
    message: 'Verification code sent to your email address.',
    email,
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
  });
}

authRouter.post('/signup', (req, res) => {
  void handleSignup(req, res);
});

authRouter.post('/register', (req, res) => {
  void handleSignup(req, res);
});

authRouter.post('/verify-otp', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ detail: 'Please provide a valid email address.' });
    return;
  }
  if (!/^\d{6}$/.test(otp)) {
    res.status(400).json({ detail: 'Please enter the complete 6-digit verification code.' });
    return;
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`otp_verify_ip:${clientIp}`, 30, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      detail: `Too many verification attempts. Please wait ${ipLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
    return;
  }

  const existingUser = db
    .prepare('SELECT * FROM users WHERE lower(email) = ?')
    .get(email) as DbUserRow | undefined;

  if (existingUser?.email_verified === 1) {
    res.json({
      message: 'Email is already verified. Please log in.',
      verified: true,
      alreadyVerified: true,
    });
    return;
  }

  const nowMs = Date.now();
  const pending = db
    .prepare('SELECT * FROM pending_signups WHERE lower(email) = ?')
    .get(email) as PendingSignupRow | undefined;

  if (pending) {
    if (pending.invalidated === 1 || pending.attempts >= pending.max_attempts) {
      res.status(429).json({
        detail: 'Maximum 5 verification attempts exceeded. Please request a new OTP.',
        code: 'OTP_LOCKED',
        attemptsRemaining: 0,
      });
      return;
    }

    if (nowMs > pending.expires_at) {
      res.status(400).json({
        detail: 'Verification code has expired. Please request a new OTP.',
        code: 'OTP_EXPIRED',
      });
      return;
    }

    const isMatch = verifyOtpHash(email, otp, pending.otp_hash);
    if (!isMatch) {
      const nextAttempts = pending.attempts + 1;
      const remaining = Math.max(0, pending.max_attempts - nextAttempts);
      if (remaining === 0) {
        db.prepare('UPDATE pending_signups SET attempts = ?, invalidated = 1 WHERE email = ?').run(
          nextAttempts,
          pending.email,
        );
        res.status(429).json({
          detail: 'Incorrect verification code. Maximum 5 attempts reached. Please request a new OTP.',
          code: 'OTP_LOCKED',
          attemptsRemaining: 0,
        });
        return;
      }
      db.prepare('UPDATE pending_signups SET attempts = ? WHERE email = ?').run(
        nextAttempts,
        pending.email,
      );
      res.status(400).json({
        detail: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        code: 'OTP_INVALID',
        attemptsRemaining: remaining,
      });
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    const uid = `usr_${crypto.randomUUID().replace(/-/g, '')}`;
    const role = email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'student';

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `INSERT INTO users (
          uid, full_name, email, student_id, program, department, phone,
          password_hash, email_verified, role, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
      ).run(
        uid,
        pending.full_name,
        pending.email,
        pending.student_id,
        pending.program,
        pending.department,
        pending.phone,
        pending.password_hash,
        role,
        nowIso,
        nowIso,
      );
      db.prepare('DELETE FROM pending_signups WHERE email = ?').run(pending.email);
      db.exec('COMMIT;');
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('users.student_id')) {
        res.status(409).json({
          detail: 'This Student ID / Registration Number is already registered.',
          code: 'STUDENT_ID_EXISTS',
        });
        return;
      }
      res.status(500).json({ detail: 'Failed to finalize account registration.' });
      return;
    }

    res.json({
      message: 'Email verified successfully. Please log in with your credentials.',
      verified: true,
    });
    return;
  }

  // Fallback for any pre-existing unverified row in users table
  if (!existingUser) {
    res.status(404).json({ detail: 'No pending registration found for this email address.' });
    return;
  }

  const otpRow = db
    .prepare(
      `SELECT * FROM email_otps
       WHERE user_id = ? AND invalidated = 0
       ORDER BY id DESC LIMIT 1`,
    )
    .get(existingUser.id) as DbOtpRow | undefined;

  if (!otpRow) {
    res.status(400).json({
      detail: 'No active verification code found. Please request a new OTP.',
      code: 'OTP_MISSING',
    });
    return;
  }

  if (nowMs > otpRow.expires_at) {
    db.prepare('DELETE FROM email_otps WHERE id = ?').run(otpRow.id);
    res.status(400).json({
      detail: 'Verification code has expired. Please request a new OTP.',
      code: 'OTP_EXPIRED',
    });
    return;
  }

  if (otpRow.attempts >= otpRow.max_attempts) {
    db.prepare('UPDATE email_otps SET invalidated = 1 WHERE id = ?').run(otpRow.id);
    res.status(429).json({
      detail: 'Maximum 5 verification attempts exceeded. Please request a new OTP.',
      code: 'OTP_LOCKED',
      attemptsRemaining: 0,
    });
    return;
  }

  const isMatch = verifyOtpHash(email, otp, otpRow.otp_hash);
  if (!isMatch) {
    const nextAttempts = otpRow.attempts + 1;
    const remaining = Math.max(0, otpRow.max_attempts - nextAttempts);
    if (remaining === 0) {
      db.prepare('UPDATE email_otps SET attempts = ?, invalidated = 1 WHERE id = ?').run(
        nextAttempts,
        otpRow.id,
      );
      res.status(429).json({
        detail: 'Incorrect verification code. Maximum 5 attempts reached. Please request a new OTP.',
        code: 'OTP_LOCKED',
        attemptsRemaining: 0,
      });
      return;
    }

    db.prepare('UPDATE email_otps SET attempts = ? WHERE id = ?').run(nextAttempts, otpRow.id);
    res.status(400).json({
      detail: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      code: 'OTP_INVALID',
      attemptsRemaining: remaining,
    });
    return;
  }

  const nowIso = new Date(nowMs).toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(
      nowIso,
      existingUser.id,
    );
    db.prepare('DELETE FROM email_otps WHERE user_id = ?').run(existingUser.id);
    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    res.status(500).json({ detail: 'Failed to finalize email verification.' });
    return;
  }

  res.json({
    message: 'Email verified successfully. Please log in with your credentials.',
    verified: true,
  });
});

authRouter.post('/resend-otp', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ detail: 'Please provide a valid email address.' });
    return;
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(`otp_send_ip:${clientIp}`, 20, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      detail: `Too many OTP requests. Please wait ${ipLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
    return;
  }

  const emailLimit = checkRateLimit(`otp_send_email:${email}`, 5, 15 * 60 * 1000);
  if (!emailLimit.allowed) {
    res.status(429).json({
      detail: `Too many OTP requests for this email. Please wait ${emailLimit.retryAfterSeconds}s.`,
      retryAfterSeconds: emailLimit.retryAfterSeconds,
    });
    return;
  }

  const existingUser = db
    .prepare('SELECT * FROM users WHERE lower(email) = ?')
    .get(email) as DbUserRow | undefined;

  if (existingUser?.email_verified === 1) {
    res.status(400).json({
      detail: 'This email is already verified. Please log in.',
      code: 'ALREADY_VERIFIED',
    });
    return;
  }

  const pending = db
    .prepare('SELECT * FROM pending_signups WHERE lower(email) = ?')
    .get(email) as PendingSignupRow | undefined;

  if (!pending && !existingUser) {
    res.status(404).json({ detail: 'No pending registration found for this email address.' });
    return;
  }

  const nowMs = Date.now();
  if (pending) {
    if (nowMs - pending.last_sent_at < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (nowMs - pending.last_sent_at)) / 1000,
      );
      res.status(429).json({
        detail: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
        code: 'COOLDOWN_ACTIVE',
        retryAfterSeconds,
      });
      return;
    }

    const otp = generateNumericOtp();
    const otpHash = hashOtp(email, otp);

    try {
      await sendOtpEmail({
        toEmail: email,
        recipientName: pending.full_name,
        otp,
      });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        res.status(err.statusCode).json({ detail: err.message, code: err.code });
        return;
      }
      res.status(502).json({
        detail: 'Unable to send verification email. Please try again.',
        code: 'EMAIL_DELIVERY_FAILED',
      });
      return;
    }

    db.prepare(
      `UPDATE pending_signups
       SET otp_hash = ?, expires_at = ?, attempts = 0, invalidated = 0, last_sent_at = ?
       WHERE email = ?`,
    ).run(otpHash, nowMs + OTP_EXPIRY_MS, nowMs, pending.email);

    res.json({
      message: 'A new 6-digit verification code has been sent to your email.',
      email,
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
    return;
  }

  // Fallback for legacy unverified users row
  const user = existingUser!;
  const latestOtp = db
    .prepare('SELECT * FROM email_otps WHERE user_id = ? ORDER BY id DESC LIMIT 1')
    .get(user.id) as DbOtpRow | undefined;

  if (latestOtp && nowMs - latestOtp.last_sent_at < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (nowMs - latestOtp.last_sent_at)) / 1000,
    );
    res.status(429).json({
      detail: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
      code: 'COOLDOWN_ACTIVE',
      retryAfterSeconds,
    });
    return;
  }

  const otp = generateNumericOtp();
  const otpHash = hashOtp(email, otp);

  try {
    await sendOtpEmail({
      toEmail: email,
      recipientName: user.full_name,
      otp,
    });
  } catch (err) {
    if (err instanceof EmailDeliveryError) {
      res.status(err.statusCode).json({ detail: err.message, code: err.code });
      return;
    }
    res.status(502).json({
      detail: 'Unable to send verification email. Please try again.',
      code: 'EMAIL_DELIVERY_FAILED',
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare('DELETE FROM email_otps WHERE user_id = ?').run(user.id);
    db.prepare(
      `INSERT INTO email_otps (
        user_id, email, otp_hash, expires_at, attempts, max_attempts, last_sent_at, invalidated, created_at
      ) VALUES (?, ?, ?, ?, 0, ?, ?, 0, ?)`,
    ).run(user.id, email, otpHash, nowMs + OTP_EXPIRY_MS, OTP_MAX_ATTEMPTS, nowMs, nowMs);
    db.exec('COMMIT;');
  } catch {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    res.status(500).json({ detail: 'Failed to store verification session.' });
    return;
  }

  res.json({
    message: 'A new 6-digit verification code has been sent to your email.',
    email,
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
  });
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
    const pending = db
      .prepare('SELECT * FROM pending_signups WHERE lower(email) = ?')
      .get(email) as PendingSignupRow | undefined;

    const pendingValid = await bcrypt.compare(
      password,
      pending ? pending.password_hash : DUMMY_PASSWORD_HASH,
    );

    if (pending && pendingValid) {
      const cooldownRemaining = Math.max(
        0,
        Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - pending.last_sent_at)) / 1000),
      );
      res.status(403).json({
        detail: 'Email Verification Required. Please verify your email address before logging in.',
        code: 'EMAIL_NOT_VERIFIED',
        email: pending.email,
        resendCooldownSeconds: cooldownRemaining,
      });
      return;
    }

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

  if (user.email_verified !== 1) {
    const latestOtp = db
      .prepare('SELECT last_sent_at FROM email_otps WHERE user_id = ? ORDER BY id DESC LIMIT 1')
      .get(user.id) as { last_sent_at: number } | undefined;
    const elapsed = latestOtp ? Date.now() - latestOtp.last_sent_at : OTP_RESEND_COOLDOWN_MS;
    const cooldownRemaining = Math.max(0, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));

    res.status(403).json({
      detail: 'Email Verification Required. Please verify your email address before logging in.',
      code: 'EMAIL_NOT_VERIFIED',
      email: user.email,
      resendCooldownSeconds: cooldownRemaining,
    });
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
