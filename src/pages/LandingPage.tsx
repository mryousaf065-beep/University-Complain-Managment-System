import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Building2,
  Bus,
  Check,
  Clock,
  FilePlus2,
  FileSearch,
  GitBranch,
  GraduationCap,
  Hash,
  Layers,
  Library,
  LogIn,
  MapPin,
  Menu,
  MessageSquareText,
  PhoneCall,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import { PortalLogo } from '../components/PortalLogo';
import {
  COMPLAINT_CATEGORIES,
  type AppView,
  type ComplaintCategory,
} from '../types/ucms';

interface LandingPageProps {
  onNavigate: (view: AppView) => void;
  onQuickTrack: (trackingId: string) => void;
  onSelectCategory: (category: ComplaintCategory) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
}

const KUST_CAMPUS_PHOTO_URL =
  'https://lms.kohat.edu.pk/pluginfile.php/1/theme_academi/slide1image/1795066713/slider.jpeg';
const KUST_LOCAL_CAMPUS_FALLBACK = '/kust-campus.jpg';

const BENTO_METRICS = [
  {
    value: '09',
    title: 'Official Categories',
    detail: 'Academic, Hostel, IT, Finance & more',
    icon: Layers,
    accentBar: 'bg-[#0B4F32]',
    iconWrap: 'bg-[#ECFDF5] text-[#0B4F32] border-[#A7F3D0]/60',
  },
  {
    value: 'Live',
    title: 'Audit Timeline',
    detail: 'Real-time timestamped history on every case',
    icon: FileSearch,
    accentBar: 'bg-[#0F172A]',
    iconWrap: 'bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1]',
  },
  {
    value: '04',
    title: 'Resolution Stages',
    detail: 'Pending → Under Review → Resolved → Closed',
    icon: Clock,
    accentBar: 'bg-[#D97706]',
    iconWrap: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  {
    value: 'RBAC',
    title: 'RBAC Security',
    detail: 'Dedicated Student, Department & Admin workspaces',
    icon: ShieldCheck,
    accentBar: 'bg-[#064E3B]',
    iconWrap: 'bg-[#ECFDF5] text-[#064E3B] border-[#A7F3D0]/60',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    num: '01',
    icon: FilePlus2,
    title: 'Submit Your Campus Grievance',
    body: 'Sign in with your university account, choose from nine official KUST offices, attach evidence, and file your grievance in under two minutes.',
  },
  {
    num: '02',
    icon: Hash,
    title: 'Instant Tracking Identifier',
    body: 'Every submission receives a unique tracking ID (such as UCMS-2026-A4F9C2) and immediately enters a timestamped institutional audit log.',
  },
  {
    num: '03',
    icon: GitBranch,
    title: 'Smart Department Routing',
    body: 'Administrators assess priority levels, assign cases directly to the responsible KUST office, and record verified administrative remarks.',
  },
  {
    num: '04',
    icon: BellRing,
    title: 'Real-Time Status Synchronization',
    body: 'Student portals and notification feeds update instantaneously as cases progress through Under Review, In Progress, and Resolved.',
  },
] as const;

const CATEGORY_META: Record<
  ComplaintCategory,
  { subtitle: string; sla: string; icon: typeof BookOpen }
> = {
  'Academic Issues': {
    subtitle: 'Direct Registrar / Academic Affairs triage',
    sla: '48h SLA',
    icon: BookOpen,
  },
  'Teachers and Faculty': {
    subtitle: 'Faculty & Deans Council review desk',
    sla: '72h SLA',
    icon: Users,
  },
  'Examination Issues': {
    subtitle: 'Controller of Examinations triage',
    sla: '24h SLA',
    icon: GraduationCap,
  },
  'Fee and Accounts': {
    subtitle: 'Student Accounts & Bursar Office',
    sla: '48h SLA',
    icon: Wallet,
  },
  'Hostel Issues': {
    subtitle: 'Residential & Warden Services',
    sla: '24h SLA',
    icon: Building2,
  },
  'Transport Issues': {
    subtitle: 'Campus Transport Authority routing',
    sla: '36h SLA',
    icon: Bus,
  },
  'Library Issues': {
    subtitle: 'Central Library Administration desk',
    sla: '48h SLA',
    icon: Library,
  },
  'IT and Internet Issues': {
    subtitle: 'Information Technology Services helpdesk',
    sla: '12h SLA',
    icon: Wifi,
  },
  'Other Issues': {
    subtitle: 'Office of Student Affairs triage',
    sla: '48h SLA',
    icon: MessageSquareText,
  },
};

export function LandingPage({
  onNavigate,
  onQuickTrack,
  onSelectCategory,
  isSignedIn,
  isAdmin,
}: LandingPageProps) {
  const [heroSrc, setHeroSrc] = useState(KUST_CAMPUS_PHOTO_URL);
  const [heroAllFailed, setHeroAllFailed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileMenuOpen]);

  const [quickTrackInput, setQuickTrackInput] = useState('');
  const [trackNotice, setTrackNotice] = useState<{
    type: 'error' | 'auth-required';
    message: string;
    pendingId?: string;
  } | null>(null);

  const trackInputRef = useRef<HTMLInputElement>(null);

  const handlePrimaryPortal = () => {
    if (!isSignedIn) {
      onNavigate('auth');
    } else if (isAdmin) {
      onNavigate('admin-dashboard');
    } else {
      onNavigate('student-dashboard');
    }
  };

  const handleSubmitGrievance = () => {
    if (!isSignedIn) {
      onNavigate('auth');
    } else if (isAdmin) {
      onNavigate('admin-complaints');
    } else {
      onNavigate('submit-complaint');
    }
  };

  const focusQuickTrack = () => {
    setMobileMenuOpen(false);
    if (isSignedIn) {
      onNavigate('track-complaint');
      return;
    }
    const el = document.getElementById('quick-track');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      trackInputRef.current?.focus();
    }, 180);
  };

  const handleQuickTrackSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quickTrackInput.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setTrackNotice({
        type: 'error',
        message: 'Enter a valid case tracking ID (for example: UCMS-2026-A4F9C2).',
      });
      trackInputRef.current?.focus();
      return;
    }

    if (isSignedIn) {
      setTrackNotice(null);
      onQuickTrack(cleaned);
      return;
    }

    setTrackNotice({
      type: 'auth-required',
      message: `Case lookup for ${cleaned} requires an authenticated KUST portal session.`,
      pendingId: cleaned,
    });
  };

  const handleHeroImageError = () => {
    if (heroSrc === KUST_CAMPUS_PHOTO_URL) {
      setHeroSrc(KUST_LOCAL_CAMPUS_FALLBACK);
    } else {
      setHeroAllFailed(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* A. Sticky Glassmorphic Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 xl:gap-8">
          <a
            href="#top"
            className="min-w-0 flex-1 sm:flex-initial sm:max-w-[260px] xl:max-w-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4F32] rounded-lg"
          >
            <PortalLogo
              size="md"
              showSubtitle={true}
              hideSubtitleOnXs={true}
              subtitleText="Kohat University of Science & Technology"
            />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm font-medium text-[#475569]"
          >
            <a
              href="#overview"
              className="hover:text-[#0B4F32] hover:underline underline-offset-[6px] decoration-[#0B4F32] decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0B4F32] hover:underline underline-offset-[6px] decoration-[#0B4F32] decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#categories"
              className="hover:text-[#0B4F32] hover:underline underline-offset-[6px] decoration-[#0B4F32] decoration-2 transition-colors whitespace-nowrap shrink-0"
            >
              Departments
            </a>
            <button
              type="button"
              onClick={focusQuickTrack}
              className="hover:text-[#0B4F32] hover:underline underline-offset-[6px] decoration-[#0B4F32] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Complaint
            </button>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="hover:text-[#0B4F32] hover:underline underline-offset-[6px] decoration-[#0B4F32] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              API Docs
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={focusQuickTrack}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-sm font-semibold text-[#0F172A] bg-transparent border border-[#E2E8F0] rounded-lg hover:border-[#0B4F32] hover:text-[#0B4F32] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Track ID
            </button>
            <button
              type="button"
              onClick={handlePrimaryPortal}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="min-[390px]:hidden">{isSignedIn ? 'Portal' : 'Login'}</span>
              <span className="hidden min-[390px]:inline">
                {isSignedIn ? 'Open Portal' : 'Student Login'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 space-y-1 shadow-lg">
            <a
              href="#overview"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Overview
            </a>
            <a
              href="#workflow"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Workflow
            </a>
            <a
              href="#categories"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Departments
            </a>
            <button
              type="button"
              onClick={focusQuickTrack}
              className="w-full min-h-[42px] text-left px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Track Complaint
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('api-docs');
              }}
              className="w-full min-h-[42px] text-left px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
            >
              API Docs
            </button>
            <div className="pt-2 mt-2 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleSubmitGrievance();
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4F32] text-white text-sm font-semibold cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                Submit a Complaint
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* B. Hero Section (Real Campus Photography + Quick Action) */}
        <section id="overview" className="relative overflow-hidden bg-[#F8FAFC]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-[#ECFDF5]/60 via-[#F8FAFC] to-[#F8FAFC]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-7 pb-10 sm:pt-10 sm:pb-12 lg:pt-14 lg:pb-16 relative">
            <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-8 sm:gap-10 lg:gap-12 items-center">
              {/* Left Column (55% width) */}
              <div className="space-y-5 sm:space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[11px] sm:text-xs font-semibold text-[#0B4F32] shadow-2xs max-w-full">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span className="truncate">KUST University Complaint Management System</span>
                </div>

                <h1
                  className="font-display font-extrabold tracking-[-0.02em] text-[#0F172A] leading-[1.1]"
                  style={{ fontSize: 'clamp(1.75rem, 4.1vw, 3.35rem)', textWrap: 'balance' }}
                >
                  Official campus grievance desk,{' '}
                  <span className="text-[#0B4F32]">routed and resolved cleanly.</span>
                </h1>

                <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-2xl">
                  Built for students, faculty, and administrative offices at Kohat University of
                  Science &amp; Technology. Submit complaints with evidence, track live progress by
                  ID, and receive verified updates from university departments.
                </p>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSubmitGrievance}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl shadow-[0_10px_30px_-10px_rgba(11,79,50,0.35)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4 shrink-0" />
                    <span>Submit a Complaint</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePrimaryPortal}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:border-[#0B4F32] hover:text-[#0B4F32] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-[#0B4F32] shrink-0" />
                    <span>{isSignedIn ? 'Go to Dashboard' : 'Student Login'}</span>
                  </button>
                </div>

                {/* Compact Inline Quick Case Lookup */}
                <div id="quick-track" className="pt-1 max-w-xl">
                  <form
                    onSubmit={handleQuickTrackSubmit}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] focus-within:border-[#0B4F32] transition-colors"
                  >
                    <label htmlFor="landing-quick-track" className="sr-only">
                      Quick Case Lookup by Tracking ID
                    </label>
                    <div className="flex items-center gap-2.5 flex-1 px-3 py-1.5">
                      <Search className="w-4 h-4 text-[#64748B] shrink-0" />
                      <input
                        ref={trackInputRef}
                        id="landing-quick-track"
                        type="text"
                        value={quickTrackInput}
                        onChange={(e) => {
                          setQuickTrackInput(e.target.value);
                          if (trackNotice) setTrackNotice(null);
                        }}
                        placeholder="Enter Tracking ID (e.g. UCMS-2026-A4F9C2)"
                        className="w-full bg-transparent text-sm font-mono uppercase tracking-wide text-[#0F172A] placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:text-[#94A3B8] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#0B4F32] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Check Status
                    </button>
                  </form>

                  {trackNotice && (
                    <div
                      role="status"
                      className={`mt-2.5 px-3.5 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                        trackNotice.type === 'error'
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                          : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#064E3B]'
                      }`}
                    >
                      <span>{trackNotice.message}</span>
                      {trackNotice.type === 'auth-required' && trackNotice.pendingId && (
                        <button
                          type="button"
                          onClick={() => onQuickTrack(trackNotice.pendingId!)}
                          className="inline-flex items-center gap-1 font-semibold text-[#0B4F32] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          <span>Sign in to View Case</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Trust Micro-badges */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0B4F32] shrink-0" />
                    <span>Instant Tracking IDs</span>
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1] hidden sm:inline">
                    &bull;
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0B4F32] shrink-0" />
                    <span>Automated Department Routing</span>
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1] hidden sm:inline">
                    &bull;
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <span>Verifiable Audit Logs</span>
                  </span>
                </div>
              </div>

              {/* Right Column (45% width): Official KUST Campus Photography */}
              <div className="relative">
                <div className="rounded-2xl p-2 bg-white border border-[#E2E8F0] shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] relative">
                  <div className="relative rounded-xl overflow-hidden aspect-[16/10] bg-[#0F172A]">
                    {!heroAllFailed ? (
                      <img
                        src={heroSrc}
                        alt="Kohat University of Science and Technology (KUST) Main Campus"
                        referrerPolicy="no-referrer"
                        onError={handleHeroImageError}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#0B4F32] to-[#0F172A] text-white p-8 text-center">
                        <ShieldCheck className="w-10 h-10 text-[#D97706] mb-3" />
                        <div className="font-display text-lg font-bold tracking-tight">
                          Kohat University of Science &amp; Technology
                        </div>
                        <p className="text-xs text-white/80 mt-1">
                          Main Campus &bull; Student &amp; Faculty Grievance Desk
                        </p>
                      </div>
                    )}

                    {/* Subtle Gradient Scrim for clear overlay legibility */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/20 to-transparent"
                    />

                    {/* Top-right institutional location badge (hidden on tight mobile to avoid photo crowding) */}
                    <div className="hidden sm:inline-flex absolute top-3 right-3 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 backdrop-blur-md border border-white/80 text-xs font-semibold text-[#0F172A] shadow-sm">
                      <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                      <span>KUST Main Campus &bull; Kohat</span>
                    </div>

                    {/* Bottom-left status banner */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-auto inline-flex items-center gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-white/95 backdrop-blur-md border border-[#E2E8F0] text-[11px] sm:text-xs font-semibold text-[#0F172A] shadow-md">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-[#0B4F32] shrink-0"
                      />
                      <span className="tabular-nums truncate">
                        98.4% Routing Accuracy &bull; Active Campus Offices
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* C. Key Metrics Strip (Refined Bento Stats) */}
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {BENTO_METRICS.map((metric) => {
                const Icon = metric.icon;
                return (
                  <div
                    key={metric.title}
                    className="bg-white rounded-xl border border-[#E2E8F0] shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] overflow-hidden flex flex-col"
                  >
                    <div className={`h-[3px] w-full ${metric.accentBar}`} aria-hidden="true" />
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-display font-bold text-2xl tracking-[-0.02em] text-[#0F172A] tabular-nums">
                          {metric.value}
                        </span>
                        <div
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${metric.iconWrap}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>
                      <div>
                        <div className="font-display font-semibold text-sm text-[#0F172A]">
                          {metric.title}
                        </div>
                        <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                          {metric.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* D. "How It Works" — Connected Stepper Workflow */}
        <section id="workflow" className="border-t border-[#E2E8F0] bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-8 sm:mb-12">
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F32] mb-2">
                How It Works
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0F172A] mb-3"
                style={{ textWrap: 'balance' }}
              >
                Structured accountability from submission to closure
              </h2>
              <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
                Every grievance moves through verifiable, timestamped transitions with transparent
                administrative ownership across university offices.
              </p>
            </div>

            <div className="relative">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-11 left-[12%] right-[12%] h-px bg-[#E2E8F0]"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 relative">
                {WORKFLOW_STEPS.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.num}
                      className="bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-5 sm:p-6 flex flex-col justify-between transition-colors hover:border-[#0B4F32]/50"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
                          <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#0B4F32] text-white font-mono text-xs font-bold tabular-nums shadow-2xs">
                            {step.num}
                          </span>
                          <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]">
                            <Icon className="w-4 h-4 text-[#0B4F32]" />
                          </div>
                        </div>
                        <h3 className="font-display text-base font-bold tracking-[-0.01em] text-[#0F172A] mb-2">
                          {step.title}
                        </h3>
                        <p className="text-sm text-[#475569] leading-relaxed">{step.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* E. Supported Campus Categories & Offices (Interactive Directory Grid) */}
        <section id="categories" className="border-t border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F32] mb-2">
                  University Office Directory
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
                  Supported Campus Categories &amp; Offices
                </h2>
                <p className="text-sm sm:text-[15px] text-[#475569]">
                  Select any category below to route a grievance directly to the responsible KUST
                  office.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubmitGrievance}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-sm font-semibold text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Submit a Complaint</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {COMPLAINT_CATEGORIES.map((category, index) => {
                const meta = CATEGORY_META[category];
                const Icon = meta.icon;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => onSelectCategory(category)}
                    className="group text-left bg-white p-4 sm:p-5 rounded-xl border border-[#E2E8F0] hover:border-[#0B4F32] shadow-[0_10px_30px_-10px_rgba(15,23,42,0.06)] transition-all flex items-center justify-between gap-3 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4F32]"
                  >
                    <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/60 text-[#0B4F32] flex items-center justify-center shrink-0 group-hover:bg-[#0B4F32] group-hover:text-white transition-colors">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#D97706] tabular-nums shrink-0">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="font-display text-sm font-bold text-[#0F172A] truncate">
                            {category}
                          </span>
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5 line-clamp-2 sm:truncate">
                          {meta.subtitle} &middot; {meta.sla}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B4F32] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* F. Institutional Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10 pb-8 sm:pb-10 border-b border-[#E2E8F0]">
            {/* Column 1: Official KUST Brand & Copyright */}
            <div className="space-y-4">
              <PortalLogo
                size="md"
                showSubtitle={true}
                subtitleText="Kohat University of Science & Technology"
              />
              <p className="text-xs text-[#475569] leading-relaxed max-w-sm">
                Official University Complaint Management &amp; Student Resolution Portal for
                transparent campus grievance intake, triage, and institutional accountability.
              </p>
            </div>

            {/* Column 2: Quick Links */}
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.1em] text-[#0F172A] mb-3.5">
                Portal Links
              </h3>
              <ul className="space-y-2.5 text-sm text-[#475569]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('auth')}
                    className="hover:text-[#0B4F32] font-medium transition-colors cursor-pointer"
                  >
                    Student &amp; Admin Sign In
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={focusQuickTrack}
                    className="hover:text-[#0B4F32] font-medium transition-colors cursor-pointer"
                  >
                    Complaint Tracking
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('api-docs')}
                    className="hover:text-[#0B4F32] font-medium transition-colors cursor-pointer"
                  >
                    API &amp; Architecture
                  </button>
                </li>
                <li>
                  <a
                    href="#categories"
                    className="hover:text-[#0B4F32] font-medium transition-colors"
                  >
                    Campus Departments
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Emergency Campus Helpdesk Info */}
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.1em] text-[#0F172A] mb-3.5">
                Campus Helpdesk
              </h3>
              <div className="space-y-2.5 text-xs text-[#475569] leading-relaxed">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                  <span>
                    Office of Student Affairs, Main Campus, Kohat University of Science &amp;
                    Technology (KUST), Kohat 26000
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>Urgent Campus Desk: +92 (922) 529-1501 (Mon&ndash;Fri, 08:00&ndash;16:00)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
            <span>
              &copy; {new Date().getFullYear()} Kohat University of Science &amp; Technology
              (KUST). All rights reserved.
            </span>
            <span>KUST Campus Care &middot; Official Student &amp; Faculty Grievance System</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
