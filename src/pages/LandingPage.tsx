import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  FileSearch,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PortalLogo } from '../components/PortalLogo';
import { KUST_ARTWORK } from '../lib/artwork';
import { COMPLAINT_CATEGORIES, type AppView } from '../types/ucms';

interface LandingPageProps {
  onNavigate: (view: AppView) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
}

const WORKFLOW_STEPS = [
  {
    num: '01',
    accent: 'from-[#6941C6] to-[#9061F9]',
    bg: 'bg-[#F3EEFF]',
    text: 'text-[#6941C6]',
    title: 'Submit Your Campus Grievance',
    body: 'Students sign in, select from nine official university categories, attach supporting documents, and log details in under two minutes.',
  },
  {
    num: '02',
    accent: 'from-[#21B8A6] to-[#5CE1D1]',
    bg: 'bg-[#E6FAF7]',
    text: 'text-[#0F766E]',
    title: 'Instant Tracking Identifier',
    body: 'Every submission receives a unique tracking ID (such as UCMS-2026-A4F9C2) and enters a transparent, timestamped audit log.',
  },
  {
    num: '03',
    accent: 'from-[#FF786B] to-[#FF9E94]',
    bg: 'bg-[#FFF0EE]',
    text: 'text-[#C53030]',
    title: 'Smart Department Routing',
    body: 'Administrators review priority levels, assign cases to the responsible university office, and document official administrative remarks.',
  },
  {
    num: '04',
    accent: 'from-[#FFBD59] to-[#FFD58A]',
    bg: 'bg-[#FFF6E5]',
    text: 'text-[#9A5B00]',
    title: 'Real-Time Status Synchronization',
    body: 'Student dashboards and live notification feeds update immediately whenever a case moves to Under Review, Resolved, or Closed.',
  },
];

const CAPABILITIES = [
  {
    label: 'Official Categories',
    value: '9',
    detail: 'Academic, Hostel, IT, Finance & more',
    icon: Layers,
    cardClass: 'from-[#6941C6] to-[#9061F9]',
  },
  {
    label: 'Tracking & Timeline',
    value: 'Live',
    detail: 'Real-time audit history on every case',
    icon: FileSearch,
    cardClass: 'from-[#21B8A6] to-[#179E8E]',
  },
  {
    label: 'Resolution Stages',
    value: '4',
    detail: 'Pending, Review, Resolved & Closed',
    icon: Clock,
    cardClass: 'from-[#FF786B] to-[#F15A59]',
  },
  {
    label: 'Role Protection',
    value: 'RBAC',
    detail: 'Dedicated Student & Admin workspaces',
    icon: ShieldCheck,
    cardClass: 'from-[#9061F9] to-[#6941C6]',
  },
];

export function LandingPage({ onNavigate, isSignedIn, isAdmin }: LandingPageProps) {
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
    <div className="min-h-screen bg-[#F8F7FC] text-[#24213A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#EAE6F8]">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0">
            <PortalLogo size="md" showSubtitle={false} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5873]">
            <a
              href="#overview"
              className="hover:text-[#6941C6] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#workflow"
              className="hover:text-[#6941C6] transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#categories"
              className="hover:text-[#6941C6] transition-colors whitespace-nowrap shrink-0"
            >
              Departments
            </a>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="hover:text-[#6941C6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              API Docs
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryPortal}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm shadow-[#6941C6]/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn ? 'Open Portal' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section id="overview" className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full bg-[#9061F9]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-28 -left-24 w-[340px] h-[340px] rounded-full bg-[#21B8A6]/12 blur-3xl"
          />

          <div className="max-w-7xl mx-auto px-6 pt-12 pb-12 lg:pt-16 lg:pb-14 relative">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#F3EEFF] border border-[#E2D6FC] text-xs font-semibold text-[#6941C6]">
                  <Sparkles className="w-3.5 h-3.5 text-[#9061F9]" />
                  <span>KUST Campus Care · Smart University Complaint Portal</span>
                </div>

                <h1
                  className="font-display font-extrabold tracking-tight text-[#24213A] leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)', textWrap: 'balance' }}
                >
                  Your campus voice, routed and resolved{' '}
                  <span className="bg-gradient-to-r from-[#6941C6] via-[#9061F9] to-[#21B8A6] bg-clip-text text-transparent">
                    in real time.
                  </span>
                </h1>

                <p className="text-base text-[#5C5873] leading-relaxed max-w-xl">
                  A modern student care and administrative resolution platform built for KUST. Submit issues with evidence, track live progress by ID, and connect directly with university offices.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={handlePrimaryPortal}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-md shadow-[#6941C6]/25 transition-all whitespace-nowrap cursor-pointer"
                  >
                    {isSignedIn ? 'Go to Dashboard' : 'Get Started / Sign In'}
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('api-docs')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#24213A] bg-white border border-[#E2DDF3] rounded-xl hover:border-[#9061F9] hover:bg-[#F3EEFF]/40 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#6941C6]" />
                    Architecture &amp; API
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-medium text-[#77748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#21B8A6]" />
                    Instant Tracking IDs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#6941C6]" />
                    Department Routing
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#FF786B]" />
                    Live Status Alerts
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-3xl p-2 bg-gradient-to-br from-[#6941C6]/20 via-[#9061F9]/15 to-[#21B8A6]/20 shadow-xl shadow-[#6941C6]/10">
                  <div className="rounded-2xl overflow-hidden bg-white border border-white/80 aspect-[16/10]">
                    <IllustrationImage
                      src={KUST_ARTWORK.campusHero}
                      alt="KUST Campus Care university campus courtyard illustration"
                      fallbackTitle="KUST Campus Care Portal"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Card Gradient Capabilities Strip */}
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.label}
                    className={`rounded-2xl p-5 text-white bg-gradient-to-br ${cap.cardClass} shadow-md shadow-[#6941C6]/12 transition-transform hover:-translate-y-0.5`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-white/85">{cap.label}</span>
                      <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="font-display font-bold text-2xl tabular-nums">{cap.value}</div>
                    <div className="text-xs text-white/80 mt-1">{cap.detail}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="border-t border-[#EAE6F8] bg-white">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <div className="max-w-2xl mb-10">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#6941C6] mb-2">
                How It Works
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#24213A] mb-2">
                Structured accountability from submission to closure
              </h2>
              <p className="text-sm text-[#77748B] leading-relaxed">
                Every grievance moves through verifiable, timestamped transitions with clear ownership across university offices.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="p-6 rounded-2xl bg-[#F8F7FC] border border-[#EAE6F8] hover:border-[#9061F9]/50 transition-colors"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <span
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl font-mono text-xs font-bold ${step.bg} ${step.text}`}
                    >
                      {step.num}
                    </span>
                    <h3 className="font-display text-base font-bold text-[#24213A]">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-sm text-[#5C5873] leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Official Categories */}
        <section id="categories" className="border-t border-[#EAE6F8] bg-[#F8F7FC]">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#21B8A6] mb-2">
                  University Coverage
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#24213A] mb-2">
                  Supported Campus Categories &amp; Offices
                </h2>
                <p className="text-sm text-[#77748B]">
                  Complaints are categorized at intake for fast triage and accurate department routing.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrimaryPortal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F3EEFF] text-sm font-semibold text-[#6941C6] hover:bg-[#E7DCFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Submit a complaint
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {COMPLAINT_CATEGORIES.map((category, index) => {
                const badgeColors = [
                  'bg-[#F3EEFF] text-[#6941C6]',
                  'bg-[#E6FAF7] text-[#0F766E]',
                  'bg-[#FFF0EE] text-[#C53030]',
                  'bg-[#FFF6E5] text-[#9A5B00]',
                ];
                return (
                  <div
                    key={category}
                    className="bg-white p-5 rounded-2xl border border-[#EAE6F8] hover:border-[#9061F9]/50 hover:shadow-sm transition-all flex items-center gap-4"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0 ${
                        badgeColors[index % badgeColors.length]
                      }`}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#24213A] truncate">
                        {category}
                      </div>
                      <div className="text-xs text-[#77748B] mt-0.5">
                        Direct department triage
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Branded Footer */}
      <footer className="border-t border-[#EAE6F8] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#77748B]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#6941C6]" />
            <span className="font-medium text-[#24213A]">KUST Campus Care</span>
            <span>· Smart University Complaint Portal</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="hover:text-[#6941C6] font-medium transition-colors cursor-pointer"
            >
              Student &amp; Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="hover:text-[#6941C6] font-medium transition-colors cursor-pointer"
            >
              API &amp; Architecture
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
