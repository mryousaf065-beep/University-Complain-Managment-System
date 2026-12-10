import { useState } from 'react';
import { ArrowRight, Building2, ShieldCheck } from 'lucide-react';
import { COMPLAINT_CATEGORIES, type AppView } from '../types/ucms';

interface LandingPageProps {
  onNavigate: (view: AppView) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
}

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Register and Submit Grievance',
    body: 'Students sign in with university credentials, choose one of nine official categories, attach supporting documents, and log full details in under two minutes.',
  },
  {
    num: '02.',
    title: 'Unique Tracking ID Issued',
    body: 'Every submission receives a tamper-resistant tracking identifier (e.g. UCMS-2026-A4F9C2) and enters an auditable timeline immediately.',
  },
  {
    num: '03.',
    title: 'Department Routing & Review',
    body: 'Administrators assign complaints to the responsible university department, update status, and record official remarks.',
  },
  {
    num: '04.',
    title: 'Real-Time Status Synchronization',
    body: 'Student dashboards and notification feeds update instantaneously as soon as an administrator changes status or adds remarks.',
  },
];

export function LandingPage({ onNavigate, isSignedIn, isAdmin }: LandingPageProps) {
  const [imgError, setImgError] = useState(false);

  const handlePrimaryPortal = () => {
    if (!isSignedIn) {
      onNavigate('auth');
    } else if (isAdmin) {
      onNavigate('admin-dashboard');
    } else {
      onNavigate('student-dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            UCMS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#overview"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#workflow"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#categories"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Categories
            </a>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              API Docs
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryPortal}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn ? 'Open Portal' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section id="overview" className="max-w-6xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-blue-700 tracking-wide mb-3">
                University Complaint Management System
              </p>
              <h1
                className="font-display font-semibold tracking-tight text-slate-900 leading-[1.1] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Transparent campus grievance resolution in real time.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                A unified portal for students to file, track, and verify university complaints, and for administrators to route cases across academic and operational departments with live audit logs.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handlePrimaryPortal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isSignedIn ? 'Go to Dashboard' : 'Register or Sign In'}
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('api-docs')}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Architecture &amp; API
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 min-h-[280px] lg:min-h-[380px]">
              <div className="h-full w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!imgError ? (
                  <img
                    src="/src/assets/images/hero_university_campus_1796830372465.jpg"
                    alt="Modern university administrative building and glass-walled library courtyard"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-600">
                    <Building2 className="w-10 h-10 mb-3 text-slate-500" />
                    <p className="font-display font-medium text-sm text-slate-700">
                      University Administrative Portal
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Full-Width Capability Strip */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900">9</div>
              <div className="text-xs text-slate-500 mt-1">Official Complaint Categories</div>
            </div>
            <div className="p-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900">Live</div>
              <div className="text-xs text-slate-500 mt-1">Real-Time Status Synchronization</div>
            </div>
            <div className="p-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900">4</div>
              <div className="text-xs text-slate-500 mt-1">Audited Lifecycle Stages</div>
            </div>
            <div className="p-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900">RBAC</div>
              <div className="text-xs text-slate-500 mt-1">Student &amp; Admin Isolation</div>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-14">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 mb-2">
                Structured accountability from submission to closure
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every grievance moves through verifiable, timestamped transitions stored in the database with immutable activity logs.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
              {WORKFLOW_STEPS.map((step) => (
                <div key={step.num} className="pt-4 border-t border-slate-200">
                  <h3 className="font-display text-base font-semibold text-slate-900 mb-2">
                    <span className="font-mono text-blue-700 mr-2">{step.num}</span>
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Official Categories */}
        <section id="categories" className="border-t border-slate-200 bg-[#FAFAFA]">
          <div className="max-w-6xl mx-auto px-6 py-14">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 mb-2">
                  Supported University Departments &amp; Categories
                </h2>
                <p className="text-sm text-slate-600">
                  Complaints are categorized at intake for fast triage and department assignment.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrimaryPortal}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Submit a complaint
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-slate-200 bg-white rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:gap-px sm:bg-slate-200">
              {COMPLAINT_CATEGORIES.map((category, index) => (
                <div key={category} className="bg-white p-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-slate-400 mb-1">
                      {String(index + 1).padStart(2, '0')}
                    </div>
                    <div className="text-sm font-medium text-slate-900">{category}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-400" />
            <span>University Complaint Management System · Role-Protected Portal</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Student &amp; Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              API &amp; MySQL Guide
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
