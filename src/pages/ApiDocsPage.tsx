import { useEffect, useState } from 'react';
import { ArrowLeft, Database, Server, Terminal } from 'lucide-react';
import { PortalLogo } from '../components/PortalLogo';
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
    <div className={isInsidePortal ? 'space-y-6' : 'min-h-screen bg-[#F8F7FC] py-8 px-6'}>
      <div className={isInsidePortal ? 'space-y-6' : 'max-w-5xl mx-auto space-y-6'}>
        {!isInsidePortal && (
          <div className="flex items-center justify-between gap-4 pb-2">
            <PortalLogo size="md" showSubtitle={true} />
            <button
              type="button"
              onClick={() => onBack('landing')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#EAE6F8] text-xs font-semibold text-[#24213A] hover:bg-[#F3EEFF] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#6941C6]" />
              Back to Home
            </button>
          </div>
        )}

        <section className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#6941C6] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#24213A]">
              REST API, WebSocket &amp; Database Architecture
            </h1>
          </div>
          <p className="text-sm text-[#5C5873] leading-relaxed">
            KUST Campus Care runs on synchronized backend APIs, HTTP-only authentication sessions, Firestore real-time listeners, and validated Express attachment storage. For self-hosting, the repository also includes a Python + FastAPI + SQLAlchemy + MySQL backend in{' '}
            <code className="font-mono text-xs bg-[#F3EEFF] text-[#6941C6] px-1.5 py-0.5 rounded-md">
              backend_fastapi/
            </code>
            .
          </p>
        </section>

        {/* Schema */}
        <section className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#EAE6F8] bg-[#F8F7FC] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#6941C6]" />
            <h2 className="font-display text-sm font-bold text-[#24213A]">
              Database Schema: university_complaint_system
            </h2>
          </div>
          <div className="divide-y divide-[#F0ECFA]">
            {MYSQL_TABLES.map((t) => (
              <div
                key={t.name}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6"
              >
                <span className="font-mono text-xs font-bold text-[#6941C6] w-44 shrink-0">
                  {t.name}
                </span>
                <span className="text-sm text-[#5C5873]">{t.summary}</span>
              </div>
            ))}
          </div>
        </section>

        {/* OpenAPI Endpoints */}
        <section className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#EAE6F8] bg-[#F8F7FC] flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#24213A]">
              API Endpoints (Swagger / OpenAPI 3.1)
            </h2>
            <a
              href={apiUrl('/api/openapi.json')}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono font-semibold text-[#6941C6] hover:underline"
            >
              /api/openapi.json
            </a>
          </div>
          <div className="divide-y divide-[#F0ECFA]">
            {spec ? (
              Object.entries(spec.paths).flatMap(([route, methods]) =>
                Object.entries(methods).map(([method, meta]) => (
                  <div
                    key={`${method}-${route}`}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <span className="font-mono text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-[#F3EEFF] text-[#6941C6] w-16 text-center shrink-0">
                      {method}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#24213A] w-72 shrink-0">
                      {route}
                    </span>
                    <span className="text-xs text-[#5C5873]">{meta.summary}</span>
                  </div>
                )),
              )
            ) : (
              <div className="p-6 text-xs text-[#77748B]">Loading OpenAPI specification...</div>
            )}
          </div>
        </section>

        {/* Quick Local Setup */}
        <section className="bg-white border border-[#EAE6F8] rounded-2xl p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#21B8A6]" />
            <h2 className="font-display text-sm font-bold text-[#24213A]">
              Local FastAPI + MySQL Quick Start
            </h2>
          </div>
          <pre className="p-4 bg-[#24213A] text-[#F8F7FC] rounded-xl text-xs font-mono overflow-x-auto leading-relaxed">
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
