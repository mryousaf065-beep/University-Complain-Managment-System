import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import multer from 'multer';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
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
      'REST & Real-Time WebSocket API specification for student grievance registration, tracking, department routing, and administrative resolution.',
  },
  paths: {
    '/api/auth/register': {
      post: {
        summary: 'Register a new student account',
        tags: ['Authentication'],
        responses: { '201': { description: 'Student account created' } },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Authenticate student or admin and issue JWT bearer token',
        tags: ['Authentication'],
        responses: { '200': { description: 'JWT token issued' } },
      },
    },
    '/api/complaints': {
      get: {
        summary: 'List complaints for the authenticated student',
        tags: ['Complaints'],
        responses: { '200': { description: 'Array of student complaints' } },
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
    '/api/admin/complaints': {
      get: {
        summary: 'Admin: List, search, and filter all complaints',
        tags: ['Admin'],
        responses: { '200': { description: 'Filtered complaints list' } },
      },
    },
    '/api/admin/complaints/{complaintId}': {
      patch: {
        summary: 'Admin: Update status, assign department, and add remarks (triggers real-time notification)',
        tags: ['Admin'],
        responses: { '200': { description: 'Complaint updated and broadcast in real time' } },
      },
    },
    '/api/admin/students': {
      get: {
        summary: 'Admin: List all registered university students',
        tags: ['Admin'],
        responses: { '200': { description: 'Registered students list' } },
      },
    },
    '/api/uploads': {
      post: {
        summary: 'Upload validated complaint evidence attachment (PNG, JPG, WEBP, PDF <= 5 MB)',
        tags: ['Attachments'],
        responses: { '201': { description: 'Uploaded attachment metadata' } },
      },
    },
  },
};

async function startServer() {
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UCMS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UCMS server:', err);
  process.exit(1);
});
