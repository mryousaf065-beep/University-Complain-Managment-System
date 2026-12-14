import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import multer from 'multer';
import {
  authRouter,
  getAllowedCorsOrigins,
  getAuthenticatedSession,
  verifySameOriginCsrf,
} from './authRoutes.ts';
import { complaintRouter } from './complaintRoutes.ts';

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY ||
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT,
);

function resolveWritableDir(preferredSubdir: string, tmpSubdir: string): string {
  const preferred = IS_SERVERLESS
    ? path.resolve(os.tmpdir(), tmpSubdir)
    : path.resolve(process.cwd(), preferredSubdir);
  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallback = path.resolve(os.tmpdir(), tmpSubdir);
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const UPLOAD_DIR = resolveWritableDir('uploads', 'ucms-uploads');

function resolveFirebaseProjectId(): string | undefined {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID.trim() || undefined;
  }
  const candidate = path.resolve(process.cwd(), 'firebase-applet-config.json');
  try {
    if (fs.existsSync(candidate)) {
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // ignore invalid config
  }
  return undefined;
}

function getFirebaseAdminAuth(): Auth | null {
  try {
    const projectId = resolveFirebaseProjectId();
    const adminApp = getApps().length
      ? getApp()
      : projectId
        ? initializeApp({ projectId })
        : initializeApp();
    return getAuth(adminApp);
  } catch {
    return null;
  }
}

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const allowedExt = ALLOWED_MIME_TO_EXT[file.mimetype];
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt =
      allowedExt === ext || (file.mimetype === 'image/jpeg' && ext === '.jpeg');
    if (!allowedExt || !validExt) {
      cb(new Error('Only PNG, JPG, WEBP images or PDF documents up to 5 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

interface AuthedRequest extends Request {
  uid?: string;
}

async function requireUploadAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const sessionAuth = getAuthenticatedSession(req);
  if (sessionAuth) {
    req.uid = sessionAuth.user.uid;
    next();
    return;
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Missing or invalid authorization token.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ detail: 'Empty authorization token.' });
    return;
  }
  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(401).json({ detail: 'Authentication token verification is unavailable.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired authentication token.' });
  }
}

export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'University Complaint Management System (UCMS) API',
    version: '1.1.0',
    description:
      'REST & Real-Time API specification for user authentication, student grievance registration, tracking, department routing, and administrative resolution.',
  },
  paths: {
    '/api/auth/signup': {
      post: {
        summary: 'Register a new student account with email and password',
        tags: ['Authentication'],
        responses: { '201': { description: 'Account created and ready for login' } },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Authenticate user and issue HTTP-only session cookie',
        tags: ['Authentication'],
        responses: { '200': { description: 'Authenticated session established' } },
      },
    },
    '/api/auth/logout': {
      post: {
        summary: 'Revoke session and clear HTTP-only session cookie',
        tags: ['Authentication'],
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Hydrate currently authenticated session user',
        tags: ['Authentication'],
        responses: { '200': { description: 'Session status and user profile' } },
      },
    },
    '/api/auth/profile': {
      patch: {
        summary: 'Update authenticated user permitted profile fields (self-only)',
        tags: ['Profile'],
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/api/auth/password': {
      patch: {
        summary: 'Change authenticated user password after current password verification',
        tags: ['Profile'],
        responses: { '200': { description: 'Password updated' } },
      },
    },
    '/api/complaints': {
      get: {
        summary: 'List active complaints for the authenticated student or admin',
        tags: ['Complaints'],
        responses: { '200': { description: 'Array of complaints' } },
      },
      post: {
        summary: 'Submit a new complaint with optional attachment',
        tags: ['Complaints'],
        responses: { '201': { description: 'Complaint created with unique tracking ID' } },
      },
    },
    '/api/complaints/track/{trackingId}': {
      get: {
        summary: 'Track a complaint by unique UCMS tracking ID',
        tags: ['Complaints'],
        responses: { '200': { description: 'Complaint status, remarks, and activity history' } },
      },
    },
    '/api/admin/complaints/{complaintId}': {
      patch: {
        summary: 'Admin: Edit complaint, update status, assign department, and notify student',
        tags: ['Admin'],
        responses: { '200': { description: 'Complaint updated and logged' } },
      },
      delete: {
        summary: 'Super Admin (or authorized Admin): Safely archive/soft-delete a complaint inside a transaction with audit log',
        tags: ['Admin'],
        responses: { '200': { description: 'Complaint archived' }, '403': { description: 'Deletion not authorized for this role' } },
      },
    },
    '/api/admin/complaints/deleted': {
      get: {
        summary: 'Super Admin: List archived/soft-deleted complaints for recovery or purge',
        tags: ['Super Admin'],
        responses: { '200': { description: 'Array of soft-deleted complaints' } },
      },
    },
    '/api/admin/complaints/{complaintId}/restore': {
      post: {
        summary: 'Super Admin: Restore a soft-deleted complaint back to active status',
        tags: ['Super Admin'],
        responses: { '200': { description: 'Complaint restored' } },
      },
    },
    '/api/admin/complaints/{complaintId}/permanent': {
      delete: {
        summary: 'Super Admin: Explicitly authorized permanent deletion of an archived complaint and related records',
        tags: ['Super Admin'],
        responses: { '200': { description: 'Complaint permanently deleted' } },
      },
    },
    '/api/admin/students': {
      get: {
        summary: 'Admin: List all registered university accounts with complaint counts',
        tags: ['Admin'],
        responses: { '200': { description: 'Registered accounts list' } },
      },
    },
    '/api/admin/students/{uid}': {
      get: {
        summary: 'Admin: View complete student profile and complaint history',
        tags: ['Admin'],
        responses: { '200': { description: 'Student profile and complaints' } },
      },
      patch: {
        summary: 'Admin: Update student profile fields with audit trail',
        tags: ['Admin'],
        responses: { '200': { description: 'Student updated' } },
      },
      delete: {
        summary: 'Admin: Soft-delete student account while preserving complaint & audit history',
        tags: ['Admin'],
        responses: { '200': { description: 'Student account archived' } },
      },
    },
    '/api/admin/students/{uid}/status': {
      patch: {
        summary: 'Admin: Activate or deactivate a student account',
        tags: ['Admin'],
        responses: { '200': { description: 'Account activation updated' } },
      },
    },
    '/api/admin/students/{uid}/role': {
      patch: {
        summary: 'Super Admin: One-click promote a student to Admin or revoke Admin access back to Student',
        tags: ['Super Admin'],
        responses: { '200': { description: 'User role updated' } },
      },
    },
    '/api/admin/admins': {
      get: {
        summary: 'Super Admin: List current administrators and Super Admins',
        tags: ['Super Admin'],
        responses: { '200': { description: 'Administrator list' } },
      },
    },
    '/api/admin/audit-logs': {
      get: {
        summary: 'Super Admin: Read immutable administrative activity and complaint deletion audit logs',
        tags: ['Super Admin', 'Audit'],
        responses: { '200': { description: 'Chronological audit logs' } },
      },
    },
    '/api/uploads': {
      post: {
        summary: 'Upload validated complaint evidence or profile picture (PNG, JPG, WEBP, PDF <= 5 MB)',
        tags: ['Attachments'],
        responses: { '201': { description: 'Uploaded file metadata' } },
      },
    },
  },
};

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const netlifyPrefix = '/.netlify/functions/api';
    if (req.url === netlifyPrefix || req.url.startsWith(`${netlifyPrefix}/`) || req.url.startsWith(`${netlifyPrefix}?`)) {
      const rest = req.url.slice(netlifyPrefix.length);
      req.url = rest.startsWith('/') ? `/api${rest}` : `/api${rest || ''}`;
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      const normalizedOrigin = origin.trim().replace(/\/+$/, '');
      if (getAllowedCorsOrigins().has(normalizedOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Vary', 'Origin');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ucms-server',
    });
  });

  app.get('/api/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  app.use('/api/auth', authRouter);
  app.use('/api', complaintRouter);

  app.post(
    '/api/uploads',
    verifySameOriginCsrf,
    requireUploadAuth,
    (req: AuthedRequest, res: Response) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err) {
          const message = err instanceof Error ? err.message : 'File upload failed.';
          res.status(400).json({ detail: message });
          return;
        }
        if (!req.file) {
          res.status(400).json({ detail: 'No attachment file provided.' });
          return;
        }
        const ext = ALLOWED_MIME_TO_EXT[req.file.mimetype];
        if (!ext) {
          res.status(400).json({ detail: 'Unsupported attachment file type.' });
          return;
        }
        const safeFilename = `${crypto.randomUUID()}${ext}`;
        const destination = path.resolve(UPLOAD_DIR, safeFilename);
        if (!destination.startsWith(UPLOAD_DIR + path.sep)) {
          res.status(400).json({ detail: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(destination, req.file.buffer);
        res.status(201).json({
          url: `/api/uploads/${safeFilename}`,
          originalName: req.file.originalname.slice(0, 180),
          size: req.file.size,
          mimeType: req.file.mimetype,
        });
      });
    },
  );

  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|pdf)$/i.test(rawName)) {
      res.status(400).json({ detail: 'Invalid file identifier.' });
      return;
    }
    const resolvedPath = path.resolve(UPLOAD_DIR, rawName);
    if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ detail: 'Attachment not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  });

  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      detail: `API endpoint not found: ${req.method} ${req.originalUrl || req.url}`,
      code: 'ENDPOINT_NOT_FOUND',
    });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Unexpected server error while processing API request.';
    res.status(500).json({ detail: message, code: 'INTERNAL_SERVER_ERROR' });
  });

  return app;
}
