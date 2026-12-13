import { useEffect, useState } from 'react';
import { ArrowLeft, Database, Server, Terminal } from 'lucide-react';
import { apiUrl } from '../lib/apiBase';
import type { AppView } from '../types/ucms';

interface OpenApiSpec {
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary: string; tags?: string[] }>>;
}

const MYSQL_TABLES = [
  {
    name: 'users',
    summary: 'Students and administrators with bcrypt password hashes, student IDs, and RBAC roles.',
  },
  {
    name: 'departments',
    summary: '9 seeded university administrative departments with office locations and SLA targets.',
  },
  {
    name: 'complaints',
    summary: 'Core complaint records with unique tracking_id, category, status, remarks, and attachments.',
  },
  {
    name: 'complaint_updates',
    summary: 'Timestamped immutable audit trail recording every status and department transition.',
  },
  {
    name: 'notifications',
    summary: 'Real-time student alerts persisted alongside WebSocket broadcast events.',
  },
];

export function ApiDocsPage({
  onBack,
  isInsidePortal,
}: {
  onBack: (view: AppView) => void;
  isInsidePortal: boolean;
}) {
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);

  useEffect(() => {
    fetch(apiUrl('/api/openapi.json'))
      .then((res) => res.json())
      .then((data: OpenApiSpec) => setSpec(data))
      .catch(() => setSpec(null));
  }, []);

  return (
    <div className={isInsidePortal ? 'space-y-6' : 'min-h-screen bg-[#FAFAFA] py-10 px-6'}>
      <div className={isInsidePortal ? 'space-y-6' : 'max-w-4xl mx-auto space-y-6'}>
        {!isInsidePortal && (
          <button
            type="button"
            onClick={() => onBack('landing')}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
        )}

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2.5 mb-2">
            <Server className="w-5 h-5 text-blue-700" />
            <h1 className="font-display text-xl font-semibold text-slate-900">
              REST API, WebSocket &amp; MySQL Architecture
            </h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            The live portal runs on real-time Firestore synchronization and validated Express attachment storage. For local self-hosting, the repository also includes a complete Python + FastAPI + SQLAlchemy + MySQL backend in <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">backend_fastapi/</code>.
          </p>
        </section>

        {/* MySQL Schema */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-600" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              MySQL Database: university_complaint_system
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {MYSQL_TABLES.map((t) => (
              <div key={t.name} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                <span className="font-mono text-xs font-semibold text-blue-700 w-44 shrink-0">
                  {t.name}
                </span>
                <span className="text-sm text-slate-600">{t.summary}</span>
              </div>
            ))}
          </div>
        </section>

        {/* OpenAPI Endpoints */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              API Endpoints (Swagger / OpenAPI 3.1)
            </h2>
            <a
              href={apiUrl('/api/openapi.json')}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-blue-700 hover:underline"
            >
              /api/openapi.json
            </a>
          </div>
          <div className="divide-y divide-slate-200">
            {spec ? (
              Object.entries(spec.paths).flatMap(([route, methods]) =>
                Object.entries(methods).map(([method, meta]) => (
                  <div
                    key={`${method}-${route}`}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <span className="font-mono text-xs font-semibold uppercase text-slate-900 w-16 shrink-0">
                      {method}
                    </span>
                    <span className="font-mono text-xs text-blue-700 w-72 shrink-0">{route}</span>
                    <span className="text-xs text-slate-600">{meta.summary}</span>
                  </div>
                )),
              )
            ) : (
              <div className="p-6 text-xs text-slate-500">Loading OpenAPI specification...</div>
            )}
          </div>
        </section>

        {/* Quick Local Setup */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-slate-600" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Local FastAPI + MySQL Quick Start
            </h2>
          </div>
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
{`# 1. Import MySQL schema
mysql -u root -p < backend_fastapi/database/schema.sql

# 2. Install Python dependencies
cd backend_fastapi
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 3. Configure environment & start FastAPI with Swagger UI at /docs
cp .env.example .env
uvicorn app.main:app --reload --port 8000`}
          </pre>
        </section>
      </div>
    </div>
  );
}
