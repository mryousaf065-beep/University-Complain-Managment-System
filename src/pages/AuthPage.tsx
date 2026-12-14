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
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PortalLogo } from '../components/PortalLogo';
import { KUST_ARTWORK } from '../lib/artwork';
import { ApiRequestError, loginWithEmailPassword, signupAccount } from '../lib/authApi';
import { auth, googleProvider } from '../lib/firebase';
import { formatErrorMessage } from '../lib/format';
import { createOrUpdateUserProfile } from '../lib/ucmsService';
import { DEFAULT_DEPARTMENTS, type AppView, type UserProfile } from '../types/ucms';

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
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [signingUp, setSigningUp] = useState(false);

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

  const switchMode = (nextMode: AuthScreenMode) => {
    setScreenMode(nextMode);
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);
    setShowForgotHelp(false);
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
        password: signupPassword,
        confirmPassword: signupConfirmPassword,
      });
      setSignupFullName('');
      setSignupEmail('');
      setSignupStudentId('');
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
      const msg = err instanceof Error ? err.message : 'Google sign in failed.';
      setErrorBanner(msg);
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

  return (
    <div className="min-h-screen bg-[#F8F7FC] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Creative Brand & Artwork Showcase */}
      <aside className="relative lg:col-span-5 xl:col-span-6 bg-gradient-to-br from-[#6941C6] via-[#7A4CE0] to-[#9061F9] text-white p-6 sm:p-10 lg:p-12 flex flex-col justify-between overflow-hidden">
        {/* Subtle Decorative Geometry */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#21B8A6]/25 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-12 -left-16 w-64 h-64 rounded-full bg-[#FF786B]/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/3 right-10 w-16 h-16 rounded-2xl border border-white/15 rotate-12 hidden lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1/4 right-1/4 w-10 h-10 rounded-full bg-[#FFBD59]/30 hidden lg:block"
        />

        {/* Top Bar inside Showcase */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-left cursor-pointer"
          >
            <PortalLogo size="md" showSubtitle={true} tone="light" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
        </div>

        {/* Center Message & Artwork */}
        <div className="relative z-10 my-8 lg:my-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 text-xs font-semibold text-white">
            <Sparkles className="w-3.5 h-3.5 text-[#FFBD59]" />
            <span>Student Care &amp; Administration</span>
          </div>

          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.12]">
            Your Voice Matters.
          </h2>
          <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-lg">
            Submit campus concerns directly to responsible departments, monitor real-time review milestones, and receive instant status updates from university administration.
          </p>

          <div className="rounded-2xl overflow-hidden bg-white/10 p-2 backdrop-blur-xs border border-white/20 max-w-lg shadow-xl shadow-[#24213A]/20">
            <div className="rounded-xl overflow-hidden bg-[#F3EEFF] aspect-[4/3]">
              <IllustrationImage
                src={KUST_ARTWORK.authShowcase}
                alt="Students collaborating on digital grievance portal with campus shield illustration"
                fallbackTitle="KUST Campus Care"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Bottom Highlights */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-white/90">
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
      <main className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-md bg-white border border-[#EAE6F8] rounded-3xl p-6 sm:p-8 shadow-xl shadow-[#6941C6]/8 kust-enter">
          {firebaseUser ? (
            portalTab === 'admin' && !isAdmin ? (
              <div>
                <div className="flex items-center gap-2.5 text-[#9A5B00] mb-3">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <h1 className="font-display text-lg font-bold text-[#24213A]">
                    Admin Privileges Required
                  </h1>
                </div>
                <p className="text-sm text-[#5C5873] leading-relaxed mb-6">
                  Signed in as <span className="font-semibold text-[#24213A]">{firebaseUser.email}</span> (Student account). Sign in with the primary administrator account (<span className="font-mono text-xs text-[#6941C6]">mryousaf065@gmail.com</span>), or ask an existing administrator to grant Admin access.
                </p>
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => void signOut(auth).then(() => handleGoogleSignIn())}
                    className="w-full px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 transition-all cursor-pointer"
                  >
                    Switch to Admin Google Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('student');
                      if (profile) onNavigate('student-dashboard');
                    }}
                    className="w-full px-4 py-2.5 text-sm font-semibold text-[#5C5873] border border-[#E5E1F2] rounded-xl hover:bg-[#F8F7FC] transition-colors cursor-pointer"
                  >
                    Continue to Student Portal
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleFirebaseRegistrationSubmit} className="space-y-4">
                <div className="flex items-center justify-between pb-4 border-b border-[#EAE6F8]">
                  <div>
                    <h1 className="font-display text-xl font-bold text-[#24213A]">
                      {isAdmin ? 'Confirm Admin Profile' : 'Complete Student Profile'}
                    </h1>
                    <p className="text-xs text-[#77748B] mt-0.5">{firebaseUser.email}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] flex items-center justify-center text-[#6941C6]">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>

                {errorBanner && (
                  <div className="p-3 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs text-[#C53030] break-words">
                    {errorBanner}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#24213A] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayesha Khan"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                  />
                </div>

                {!isAdmin && (
                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                      Student ID / Registration No.
                    </label>
                    <input
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="STU-2026-0412"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                      {isAdmin ? 'Title / Office' : 'Degree Program'}
                    </label>
                    <input
                      type="text"
                      required
                      value={program}
                      onChange={(e) => setProgram(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                      Department
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                    Contact Phone (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 0000000"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                  />
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="flex-1 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 transition-all cursor-pointer"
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
                    className="px-3.5 py-3 text-xs font-semibold text-[#5C5873] hover:text-[#24213A] border border-[#E5E1F2] rounded-xl cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </form>
            )
          ) : (
            <div>
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#F3EEFF] rounded-2xl mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                    screenMode === 'login'
                      ? 'bg-white text-[#6941C6] shadow-xs'
                      : 'text-[#5C5873] hover:text-[#24213A]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                    screenMode === 'signup'
                      ? 'bg-white text-[#6941C6] shadow-xs'
                      : 'text-[#5C5873] hover:text-[#24213A]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {successBanner && (
                <div className="mb-4 p-3.5 rounded-xl border border-[#21B8A6]/35 bg-[#E6FAF7] text-xs text-[#0F766E] flex items-start gap-2.5 break-words">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#21B8A6]" />
                  <span>{successBanner}</span>
                </div>
              )}

              {errorBanner && (
                <div className="mb-4 p-3.5 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs text-[#C53030] space-y-2 break-words">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF786B]" />
                    <span>{errorBanner}</span>
                  </div>
                  {duplicateEmailPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginEmail(signupEmail.trim().toLowerCase());
                        switchMode('login');
                      }}
                      className="inline-flex items-center font-semibold text-[#6941C6] hover:underline cursor-pointer"
                    >
                      Go to Sign In →
                    </button>
                  )}
                </div>
              )}

              {screenMode === 'login' ? (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#24213A]">
                      Welcome back
                    </h1>
                    <p className="text-xs text-[#77748B] mt-1">
                      Sign in with your KUST Campus Care account to access your dashboard.
                    </p>
                  </div>

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6] transition-all"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-[#24213A]">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowForgotHelp((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6941C6] hover:underline cursor-pointer"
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
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6] transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#77748B] hover:text-[#24213A] cursor-pointer"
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
                      <div className="p-3 rounded-xl bg-[#F3EEFF] border border-[#E2D6FC] text-xs text-[#5C5873] leading-relaxed">
                        Password resets are verified through the KUST IT Services desk or Student Affairs office. You can also sign in using your Google account below if previously linked.
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs text-[#5C5873] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberEmail}
                        onChange={(e) => setRememberEmail(e.target.checked)}
                        className="w-4 h-4 rounded border-[#D8D2EE] accent-[#6941C6]"
                      />
                      Remember my email on this device
                    </label>

                    <button
                      type="submit"
                      disabled={loggingIn}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-md shadow-[#6941C6]/25 transition-all cursor-pointer"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      {loggingIn ? 'Signing In...' : 'Sign In'}
                    </button>
                  </form>

                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#EAE6F8]" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-[#77748B]">Or continue with</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={signingInGoogle}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#24213A] bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl hover:bg-[#F3EEFF] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {signingInGoogle ? 'Connecting Google...' : 'Continue with Google Account'}
                  </button>

                  <p className="text-center text-xs text-[#77748B]">
                    New to KUST Campus Care?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-[#6941C6] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#24213A]">
                      Create your account
                    </h1>
                    <p className="text-xs text-[#77748B] mt-1">
                      Register with any valid email address to submit and track campus complaints.
                    </p>
                  </div>

                  <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#24213A] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={signupFullName}
                        onChange={(e) => setSignupFullName(e.target.value)}
                        placeholder="Ayesha Khan"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#24213A] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="ayesha.khan@gmail.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#24213A] mb-1">
                          Student ID / Reg No.
                        </label>
                        <input
                          type="text"
                          required
                          value={signupStudentId}
                          onChange={(e) => setSignupStudentId(e.target.value)}
                          placeholder="STU-2026-0412"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#24213A] mb-1">
                          Department
                        </label>
                        <input
                          type="text"
                          required
                          list="ucms-department-list"
                          value={signupDepartment}
                          onChange={(e) => setSignupDepartment(e.target.value)}
                          placeholder="School of Computing"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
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
                      <label className="block text-xs font-semibold text-[#24213A] mb-1">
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
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((prev) => !prev)}
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#77748B] hover:text-[#24213A] cursor-pointer"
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
                      <label className="block text-xs font-semibold text-[#24213A] mb-1">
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
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                      />
                    </div>

                    <label className="flex items-start gap-2 text-xs text-[#5C5873] pt-0.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded border-[#D8D2EE] accent-[#6941C6]"
                      />
                      <span>
                        I agree to submit accurate campus grievances under KUST Student Portal guidelines.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={signingUp}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-md shadow-[#6941C6]/25 transition-all cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      {signingUp ? 'Creating Account...' : 'Create Account'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-[#77748B]">
                    Already registered?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#6941C6] hover:underline cursor-pointer"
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
