import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PortalLogo } from '../components/PortalLogo';
import {
  ApiRequestError,
  fetchPortalConfig,
  loginWithEmailPassword,
  signupAccount,
} from '../lib/authApi';
import { auth, googleProvider } from '../lib/firebase';
import { formatErrorMessage } from '../lib/format';
import { createOrUpdateUserProfile } from '../lib/ucmsService';
import {
  DEFAULT_DEPARTMENTS,
  SEMESTER_OPTIONS,
  type AppView,
  type PortalConfigRecord,
  type UserProfile,
} from '../types/ucms';

interface AuthPageProps {
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onProfileSaved: (profile: UserProfile) => void;
  onSessionAuthenticated: (user: UserProfile) => void;
  onNavigate: (view: AppView) => void;
}

type AuthScreenMode = 'login' | 'signup';

const REMEMBER_EMAIL_KEY = 'kust_campus_care_remember_email';
const KUST_CAMPUS_PHOTO_URL =
  'https://lms.kohat.edu.pk/pluginfile.php/1/theme_academi/slide1image/1795066713/slider.jpeg';
const KUST_LOCAL_CAMPUS_FALLBACK = '/kust-campus.jpg';

export function AuthPage({
  firebaseUser,
  profile,
  isAdmin,
  onProfileSaved,
  onSessionAuthenticated,
  onNavigate,
}: AuthPageProps) {
  const [screenMode, setScreenMode] = useState<AuthScreenMode>('login');
  const [portalTab, setPortalTab] = useState<'student' | 'admin'>('student');
  const [campusPhotoSrc, setCampusPhotoSrc] = useState(KUST_CAMPUS_PHOTO_URL);
  const [campusPhotoFailed, setCampusPhotoFailed] = useState(false);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [duplicateEmailPrompt, setDuplicateEmailPrompt] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Signup form state
  const [signupFullName, setSignupFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupStudentId, setSignupStudentId] = useState('');
  const [signupDepartment, setSignupDepartment] = useState('School of Computing');
  const [signupSemester, setSignupSemester] = useState('1st Semester');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [signingUp, setSigningUp] = useState(false);
  const [portalConfig, setPortalConfig] = useState<PortalConfigRecord | null>(null);

  // Google Sign-In & Firebase Profile completion state
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [fullName, setFullName] = useState(
    profile?.fullName || firebaseUser?.displayName || '',
  );
  const [studentId, setStudentId] = useState(profile?.studentId || '');
  const [program, setProgram] = useState(profile?.program || 'B.S. Computer Science');
  const [department, setDepartment] = useState(profile?.department || 'School of Computing');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (firebaseUser) {
      setFullName(profile?.fullName || firebaseUser.displayName || '');
    }
  }, [firebaseUser, profile]);

  useEffect(() => {
    void fetchPortalConfig().then((cfg) => {
      if (cfg) setPortalConfig(cfg);
    });
  }, []);

  const switchMode = (nextMode: AuthScreenMode) => {
    setScreenMode(nextMode);
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);
    setShowForgotHelp(false);
  };

  const handleCampusPhotoError = () => {
    if (campusPhotoSrc === KUST_CAMPUS_PHOTO_URL) {
      setCampusPhotoSrc(KUST_LOCAL_CAMPUS_FALLBACK);
    } else {
      setCampusPhotoFailed(true);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);

    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedEmail || !loginPassword) {
      setErrorBanner('Please enter your email address and password.');
      return;
    }

    setLoggingIn(true);
    try {
      try {
        if (rememberEmail) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, trimmedEmail);
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      const result = await loginWithEmailPassword({
        email: trimmedEmail,
        password: loginPassword,
      });
      setLoginPassword('');
      onSessionAuthenticated(result.user);
    } catch (err) {
      setErrorBanner(formatErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);

    const nameTrimmed = signupFullName.trim();
    const emailTrimmed = signupEmail.trim().toLowerCase();
    const sidTrimmed = signupStudentId.trim();
    const deptTrimmed = signupDepartment.trim();

    if (nameTrimmed.length < 2) {
      setErrorBanner('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@(?:[^\s@.]{1,}\.)+[^\s@.]{2,}$/.test(emailTrimmed)) {
      setErrorBanner('Please enter a valid email address.');
      return;
    }
    if (sidTrimmed.length < 3) {
      setErrorBanner('Please enter a valid Student ID / Registration Number.');
      return;
    }
    if (deptTrimmed.length < 2) {
      setErrorBanner('Please enter your department.');
      return;
    }
    if (signupPassword.length < 8) {
      setErrorBanner('Password must be at least 8 characters long.');
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setErrorBanner('Password and Confirm Password do not match.');
      return;
    }
    if (!acceptTerms) {
      setErrorBanner('Please accept the KUST Campus Care portal terms to continue.');
      return;
    }

    setSigningUp(true);
    try {
      const res = await signupAccount({
        fullName: nameTrimmed,
        email: emailTrimmed,
        studentId: sidTrimmed,
        department: deptTrimmed,
        semester: signupSemester,
        password: signupPassword,
        confirmPassword: signupConfirmPassword,
      });
      setSignupFullName('');
      setSignupEmail('');
      setSignupStudentId('');
      setSignupSemester('1st Semester');
      setSignupPassword('');
      setSignupConfirmPassword('');
      setLoginEmail(res.user?.email || emailTrimmed);
      setLoginPassword('');
      setScreenMode('login');
      setSuccessBanner('Account created successfully! Please sign in with your email and password.');
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'EMAIL_EXISTS') {
        setErrorBanner('This email is already registered. Please log in.');
        setDuplicateEmailPrompt(true);
      } else {
        setErrorBanner(formatErrorMessage(err, 'Unable to complete registration.'));
      }
    } finally {
      setSigningUp(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorBanner(null);
    setSigningInGoogle(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : '';
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        setErrorBanner(
          'Google Sign-In is not yet enabled for this website domain. Please sign in with your Email & Password above, or ask the portal administrator to add this domain in Firebase Authentication Authorized Domains.',
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setErrorBanner('Google Sign-In window was closed before completing login. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorBanner(
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site or sign in with Email & Password.',
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorBanner('Network error while connecting to Google Sign-In. Please check your internet connection.');
      } else {
        setErrorBanner(rawMsg || 'Google sign in failed. Please try again.');
      }
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleFirebaseRegistrationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorBanner(null);

    if (fullName.trim().length < 2) {
      setErrorBanner('Please enter your full name.');
      return;
    }
    if (!isAdmin && studentId.trim().length < 3) {
      setErrorBanner('Please enter your University Student ID (minimum 3 characters).');
      return;
    }

    setSavingProfile(true);
    try {
      const saved = await createOrUpdateUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: fullName.trim(),
        studentId: isAdmin ? studentId.trim() || 'ADMIN' : studentId.trim(),
        program: isAdmin ? program.trim() || 'University Administration' : program.trim(),
        department: isAdmin ? department.trim() || 'Central Administration' : department.trim(),
        phone: phone.trim(),
        isExisting: Boolean(profile),
        isAdminUser: isAdmin,
      });
      onProfileSaved(saved);
      onNavigate(isAdmin ? 'admin-dashboard' : 'student-dashboard');
    } catch (err) {
      setErrorBanner(formatErrorMessage(err, 'Could not save registration profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32] transition-all';

  return (
    <div className="min-h-dvh bg-[#F8FAFC] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Institutional Brand & Official KUST Campus Showcase */}
      <aside className="relative lg:col-span-5 xl:col-span-6 bg-gradient-to-br from-[#064E3B] via-[#0B4F32] to-[#0F172A] text-white p-4 sm:p-6 lg:p-12 flex flex-col justify-between overflow-hidden shrink-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#D97706]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-12 -left-16 w-64 h-64 rounded-full bg-white/10 blur-3xl"
        />

        {/* Top Bar inside Showcase */}
        <div className="relative z-10 flex items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-left min-w-0 flex-1 cursor-pointer"
          >
            <PortalLogo
              size="md"
              showSubtitle={true}
              hideSubtitleOnXs={true}
              subtitleText="Kohat University of Science & Technology"
              tone="light"
            />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
        </div>

        {/* Center Message & Official Campus Photo (Desktop split layout) */}
        <div className="relative z-10 hidden lg:block my-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/12 border border-white/15 text-xs font-semibold text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Official KUST Student &amp; Administration Portal</span>
          </div>

          <h2 className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight leading-[1.12]">
            Transparent Campus Resolution.
          </h2>
          <p className="text-sm xl:text-base text-white/85 leading-relaxed max-w-lg">
            Submit campus concerns directly to responsible university offices, monitor live case
            milestones, and receive official administrative updates.
          </p>

          <div className="rounded-2xl overflow-hidden bg-white/10 p-2 backdrop-blur-xs border border-white/20 max-w-lg shadow-xl shadow-[#0F172A]/30">
            <div className="relative rounded-xl overflow-hidden bg-[#0F172A] aspect-[16/10]">
              {!campusPhotoFailed ? (
                <img
                  src={campusPhotoSrc}
                  alt="Kohat University of Science and Technology (KUST) Main Campus"
                  referrerPolicy="no-referrer"
                  onError={handleCampusPhotoError}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#064E3B] to-[#0F172A] text-center p-6">
                  <ShieldCheck className="w-9 h-9 text-[#D97706] mb-2" />
                  <div className="font-display text-sm font-bold text-white">
                    Kohat University of Science &amp; Technology
                  </div>
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/75 via-transparent to-transparent"
              />
              <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 text-[11px] font-semibold text-[#0F172A] shadow-sm">
                <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
                <span>KUST Main Campus &bull; Kohat 26000</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Highlights (Desktop) */}
        <div className="relative z-10 hidden lg:grid grid-cols-3 gap-3 text-xs text-white/90">
          <div className="p-3 rounded-xl bg-white/10 border border-white/15">
            <div className="font-semibold text-white">Track by ID</div>
            <div className="text-white/75 mt-0.5">Live case progression</div>
          </div>
          <div className="p-3 rounded-xl bg-white/10 border border-white/15">
            <div className="font-semibold text-white">9 Departments</div>
            <div className="text-white/75 mt-0.5">Direct office routing</div>
          </div>
          <div className="p-3 rounded-xl bg-white/10 border border-white/15">
            <div className="font-semibold text-white">Audit Trail</div>
            <div className="text-white/75 mt-0.5">Official staff remarks</div>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 lg:col-span-7 xl:col-span-6 flex items-center justify-center p-3.5 sm:p-8 lg:p-12 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] kust-enter">
          <div className="flex items-center justify-center pb-4 mb-5 border-b border-[#E2E8F0] lg:hidden">
            <PortalLogo
              size="md"
              showSubtitle={true}
              subtitleText="Kohat University of Science & Technology"
            />
          </div>

          {firebaseUser ? (
            portalTab === 'admin' && !isAdmin ? (
              <div>
                <div className="flex items-center gap-2.5 text-[#B45309] mb-3">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <h1 className="font-display text-lg font-bold text-[#0F172A]">
                    Admin Privileges Required
                  </h1>
                </div>
                <p className="text-sm text-[#475569] leading-relaxed mb-6">
                  Signed in as <span className="font-semibold text-[#0F172A]">{firebaseUser.email}</span> (Student account). Sign in with the primary administrator account (<span className="font-mono text-xs text-[#0B4F32]">mryousaf065@gmail.com</span>), or ask an existing administrator to grant Admin access.
                </p>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => void signOut(auth).then(() => handleGoogleSignIn())}
                    className="w-full px-4 py-3 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl transition-colors cursor-pointer"
                  >
                    Switch to Admin Google Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('student');
                      if (profile) onNavigate('student-dashboard');
                    }}
                    className="w-full px-4 py-2.5 text-sm font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    Continue to Student Portal
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleFirebaseRegistrationSubmit} className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
                  <div>
                    <h1 className="font-display text-xl font-bold text-[#0F172A]">
                      {isAdmin ? 'Confirm Admin Profile' : 'Complete Student Profile'}
                    </h1>
                    <p className="text-xs text-[#64748B] mt-0.5">{firebaseUser.email}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] flex items-center justify-center text-[#0B4F32]">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>

                {errorBanner && (
                  <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                    {errorBanner}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayesha Khan"
                    className={inputClass}
                  />
                </div>

                {!isAdmin && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      Student ID / Registration No.
                    </label>
                    <input
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="STU-2026-0412"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      {isAdmin ? 'Title / Office' : 'Degree Program'}
                    </label>
                    <input
                      type="text"
                      required
                      value={program}
                      onChange={(e) => setProgram(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      Department
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Contact Phone (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 0000000"
                    className={inputClass}
                  />
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="flex-1 min-h-[44px] px-4 py-3 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingProfile
                      ? 'Saving...'
                      : isAdmin
                        ? 'Enter Admin Console'
                        : 'Complete Registration'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut(auth)}
                    className="min-h-[44px] px-3.5 py-3 text-xs font-semibold text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-xl cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </form>
            )
          ) : (
            <div>
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#F1F5F9] rounded-2xl mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                    screenMode === 'login'
                      ? 'bg-white text-[#0B4F32] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`min-h-[40px] py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                    screenMode === 'signup'
                      ? 'bg-white text-[#0B4F32] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {portalConfig?.portalAnnouncement && (
                <div className="mb-4 p-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs text-[#064E3B] break-words">
                  {portalConfig.portalAnnouncement}
                </div>
              )}

              {successBanner && (
                <div className="mb-4 p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs text-[#064E3B] flex items-start gap-2.5 break-words">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0B4F32]" />
                  <span>{successBanner}</span>
                </div>
              )}

              {errorBanner && (
                <div className="mb-4 p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] space-y-2 break-words">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                    <span>{errorBanner}</span>
                  </div>
                  {duplicateEmailPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginEmail(signupEmail.trim().toLowerCase());
                        switchMode('login');
                      }}
                      className="inline-flex items-center font-semibold text-[#0B4F32] hover:underline cursor-pointer"
                    >
                      Go to Sign In &rarr;
                    </button>
                  )}
                </div>
              )}

              {screenMode === 'login' ? (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                      Welcome back
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Sign in with your KUST Campus Care account to access your dashboard.
                    </p>
                  </div>

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@example.com"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-[#0F172A]">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowForgotHelp((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B4F32] hover:underline cursor-pointer"
                        >
                          <HelpCircle className="w-3 h-3" />
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className={`${inputClass} pr-12`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {showForgotHelp && (
                      <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#064E3B] leading-relaxed">
                        Password resets are verified through the KUST IT Services desk or Student Affairs office. You can also sign in using your Google account below if previously linked.
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberEmail}
                        onChange={(e) => setRememberEmail(e.target.checked)}
                        className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0B4F32]"
                      />
                      Remember my email on this device
                    </label>

                    <button
                      type="submit"
                      disabled={loggingIn}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      {loggingIn ? 'Signing In...' : 'Sign In'}
                    </button>
                  </form>

                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E2E8F0]" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-[#64748B]">Or continue with</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={signingInGoogle}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:bg-[#F1F5F9] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {signingInGoogle ? 'Connecting Google...' : 'Continue with Google Account'}
                  </button>

                  <p className="text-center text-xs text-[#64748B]">
                    New to KUST Campus Care?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-[#0B4F32] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0F172A]">
                      Create your account
                    </h1>
                    <p className="text-xs text-[#64748B] mt-1">
                      Register with any valid email address to submit and track campus complaints.
                    </p>
                  </div>

                  <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={signupFullName}
                        onChange={(e) => setSignupFullName(e.target.value)}
                        placeholder="Ayesha Khan"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="ayesha.khan@gmail.com"
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Student ID / Reg No.
                        </label>
                        <input
                          type="text"
                          required
                          value={signupStudentId}
                          onChange={(e) => setSignupStudentId(e.target.value)}
                          placeholder="STU-2026-0412"
                          className={`${inputClass} font-mono`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Department
                        </label>
                        <input
                          type="text"
                          required
                          list="ucms-department-list"
                          value={signupDepartment}
                          onChange={(e) => setSignupDepartment(e.target.value)}
                          placeholder="School of Computing"
                          className={inputClass}
                        />
                        <datalist id="ucms-department-list">
                          <option value="School of Computing" />
                          <option value="Department of Electrical Engineering" />
                          <option value="Business Administration" />
                          {DEFAULT_DEPARTMENTS.map((dept) => (
                            <option key={dept.id} value={dept.name} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Current Semester
                      </label>
                      <select
                        value={signupSemester}
                        onChange={(e) => setSignupSemester(e.target.value)}
                        className={inputClass}
                      >
                        {SEMESTER_OPTIONS.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Password (min 8 characters)
                      </label>
                      <div className="relative">
                        <input
                          type={showSignupPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="Create a strong password"
                          className={`${inputClass} pr-12`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((prev) => !prev)}
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          {showSignupPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type={showSignupPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={signupConfirmPassword}
                        onChange={(e) => setSignupConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className={inputClass}
                      />
                    </div>

                    <label className="flex items-start gap-2 text-xs text-[#475569] pt-0.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded border-[#CBD5E1] accent-[#0B4F32]"
                      />
                      <span>
                        I agree to submit accurate campus grievances under KUST Student Portal guidelines.
                      </span>
                    </label>

                    {portalConfig && !portalConfig.allowStudentRegistration && (
                      <div className="p-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] text-xs text-[#B45309]">
                        Student self-registration is currently paused by university administration.
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={signingUp || Boolean(portalConfig && !portalConfig.allowStudentRegistration)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      {signingUp ? 'Creating Account...' : 'Create Account'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-[#64748B]">
                    Already registered?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#0B4F32] hover:underline cursor-pointer"
                    >
                      Sign In instead
                    </button>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
