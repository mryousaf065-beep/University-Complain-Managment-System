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
    <div className={isInsidePortal ? 'space-y-6' : 'min-h-dvh bg-[#F8FAFC] py-5 px-4 sm:py-8 sm:px-6'}>
      <div className={isInsidePortal ? 'space-y-6' : 'max-w-5xl mx-auto space-y-6'}>
        {!isInsidePortal && (
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <div className="min-w-0 flex-1">
              <PortalLogo
                size="md"
                showSubtitle={true}
                hideSubtitleOnXs={true}
                subtitleText="Kohat University of Science & Technology"
              />
            </div>
            <button
              type="button"
              onClick={() => onBack('landing')}
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] hover:bg-[#ECFDF5] hover:border-[#0B4F32] shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#0B4F32]" />
              Back to Home
            </button>
          </div>
        )}

        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#0B4F32] flex items-center justify-center">
              <Server className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              REST API, WebSocket &amp; Database Architecture
            </h1>
          </div>
          <p className="text-sm text-[#475569] leading-relaxed">
            KUST Campus Care runs on synchronized backend APIs, HTTP-only authentication sessions, Firestore real-time listeners, and validated Express attachment storage. For self-hosting, the repository also includes a Python + FastAPI + SQLAlchemy + MySQL backend in{' '}
            <code className="font-mono text-xs bg-[#ECFDF5] text-[#0B4F32] px-1.5 py-0.5 rounded-md">
              backend_fastapi/
            </code>
            .
          </p>
        </section>

        {/* Schema */}
        <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0B4F32] shrink-0" />
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Database Schema: university_complaint_system
            </h2>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {MYSQL_TABLES.map((t) => (
              <div
                key={t.name}
                className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-6"
              >
                <span className="font-mono text-xs font-bold text-[#0B4F32] sm:w-44 shrink-0">
                  {t.name}
                </span>
                <span className="text-xs sm:text-sm text-[#475569]">{t.summary}</span>
              </div>
            ))}
          </div>
        </section>

        {/* OpenAPI Endpoints */}
        <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              API Endpoints (Swagger / OpenAPI 3.1)
            </h2>
            <a
              href={apiUrl('/api/openapi.json')}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono font-semibold text-[#0B4F32] hover:underline"
            >
              /api/openapi.json
            </a>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {spec ? (
              Object.entries(spec.paths).flatMap(([route, methods]) =>
                Object.entries(methods).map(([method, meta]) => (
                  <div
                    key={`${method}-${route}`}
                    className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <span className="font-mono text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#0B4F32] w-16 text-center shrink-0">
                      {method}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#0F172A] sm:w-72 shrink-0 break-all">
                      {route}
                    </span>
                    <span className="text-xs text-[#475569]">{meta.summary}</span>
                  </div>
                )),
              )
            ) : (
              <div className="p-6 text-xs text-[#64748B]">Loading OpenAPI specification...</div>
            )}
          </div>
        </section>

        {/* Quick Local Setup */}
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#D97706]" />
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Local FastAPI + MySQL Quick Start
            </h2>
          </div>
          <pre className="p-4 bg-[#0F172A] text-[#F8FAFC] rounded-xl text-xs font-mono overflow-x-auto leading-relaxed">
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
