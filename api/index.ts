import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import multer from 'multer';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const UPLOAD_DIR = path.resolve(
  process.env.VERCEL ? os.tmpdir() : process.cwd(),
  'ucms-uploads',
);
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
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

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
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
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired authentication token.' });
  }
}

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'University Complaint Management System (UCMS) API',
    version: '1.0.0',
    description:
      'REST & Real-Time API specification for student grievance registration, tracking, department routing, and administrative resolution.',
  },
  paths: {
    '/api/auth/register': {
      post: { summary: 'Register a new student account', tags: ['Authentication'] },
    },
    '/api/auth/login': {
      post: { summary: 'Authenticate student or admin and issue JWT bearer token', tags: ['Authentication'] },
    },
    '/api/complaints': {
      get: { summary: 'List complaints for the authenticated student', tags: ['Complaints'] },
      post: { summary: 'Submit a new complaint with optional attachment', tags: ['Complaints'] },
    },
    '/api/complaints/track/{trackingId}': {
      get: { summary: 'Track a complaint by unique UCMS tracking ID', tags: ['Complaints'] },
    },
    '/api/admin/complaints': {
      get: { summary: 'Admin: List, search, and filter all complaints', tags: ['Admin'] },
    },
    '/api/admin/complaints/{complaintId}': {
      patch: { summary: 'Admin: Update status, assign department, and add remarks', tags: ['Admin'] },
    },
    '/api/admin/students': {
      get: { summary: 'Admin: List all registered university students', tags: ['Admin'] },
    },
    '/api/uploads': {
      post: { summary: 'Upload validated complaint evidence attachment', tags: ['Attachments'] },
    },
  },
};

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ucms-server' });
});

app.get('/api/openapi.json', (_req, res) => {
  res.json(OPENAPI_SPEC);
});

app.post('/api/uploads', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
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
});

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

export default app;
