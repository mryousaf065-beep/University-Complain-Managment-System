import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ApiRequestError, loginWithEmailPassword, resendEmailOtp, signupWithEmailOtp, verifyEmailOtp } from '../lib/authApi';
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

type AuthScreenMode = 'login' | 'signup' | 'otp';

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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

  // Shared notifications
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [duplicateEmailPrompt, setDuplicateEmailPrompt] = useState(false);
  const [unverifiedEmailPrompt, setUnverifiedEmailPrompt] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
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
  const [signingUp, setSigningUp] = useState(false);

  // OTP Verification state
  const [pendingEmail, setPendingEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpExpiresIn, setOtpExpiresIn] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(60);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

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

  // Countdown timers on OTP screen
  useEffect(() => {
    if (screenMode !== 'otp') return;
    const timer = window.setInterval(() => {
      setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screenMode]);

  // Focus first OTP box when entering OTP screen
  useEffect(() => {
    if (screenMode === 'otp') {
      window.setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
    }
  }, [screenMode]);

  const switchMode = (nextMode: AuthScreenMode) => {
    setScreenMode(nextMode);
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);
    setUnverifiedEmailPrompt(null);
  };

  const enterOtpScreen = (email: string, expiresIn = 300, cooldown = 60, infoMessage?: string) => {
    setPendingEmail(email);
    setOtpDigits(['', '', '', '', '', '']);
    setOtpExpiresIn(expiresIn);
    setResendCooldown(cooldown);
    setErrorBanner(null);
    setDuplicateEmailPrompt(false);
    setUnverifiedEmailPrompt(null);
    setSuccessBanner(
      infoMessage || `A 6-digit verification code has been sent to ${email}.`,
    );
    setScreenMode('otp');
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);
    setDuplicateEmailPrompt(false);
    setUnverifiedEmailPrompt(null);

    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedEmail || !loginPassword) {
      setErrorBanner('Please enter your email address and password.');
      return;
    }

    setLoggingIn(true);
    try {
      const result = await loginWithEmailPassword({
        email: trimmedEmail,
        password: loginPassword,
      });
      setLoginPassword('');
      onSessionAuthenticated(result.user);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'EMAIL_NOT_VERIFIED') {
        setErrorBanner(err.message);
        setUnverifiedEmailPrompt(err.email || trimmedEmail);
        setResendCooldown(err.retryAfterSeconds ?? 0);
      } else {
        setErrorBanner(formatErrorMessage(err, 'Invalid email or password.'));
      }
    } finally {
      setLoggingIn(false);
    }
  };

  const handleUnverifiedResend = async () => {
    if (!unverifiedEmailPrompt) return;
    setErrorBanner(null);
    setResendingOtp(true);
    try {
      const res = await resendEmailOtp(unverifiedEmailPrompt);
      enterOtpScreen(
        res.email,
        res.expiresInSeconds,
        res.resendCooldownSeconds,
        res.message,
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'COOLDOWN_ACTIVE') {
        enterOtpScreen(
          unverifiedEmailPrompt,
          300,
          err.retryAfterSeconds ?? 60,
          `Enter the 6-digit verification code previously sent to ${unverifiedEmailPrompt}, or wait for the resend timer.`,
        );
      } else {
        setErrorBanner(formatErrorMessage(err, 'Unable to send verification code.'));
      }
    } finally {
      setResendingOtp(false);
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

    setSigningUp(true);
    try {
      const res = await signupWithEmailOtp({
        fullName: nameTrimmed,
        email: emailTrimmed,
        studentId: sidTrimmed,
        department: deptTrimmed,
        password: signupPassword,
        confirmPassword: signupConfirmPassword,
      });
      setSignupPassword('');
      setSignupConfirmPassword('');
      enterOtpScreen(res.email, res.expiresInSeconds, res.resendCooldownSeconds, res.message);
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

  const handleOtpDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, 6).split('');
      setOtpDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          if (slice[i] !== undefined) next[i] = slice[i];
        }
        return next;
      });
      const focusIdx = Math.min(5, cleaned.length - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        otpInputRefs.current[index - 1]?.focus();
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(5, pasted.length - 1);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);

    const code = otpDigits.join('');
    if (code.length !== 6) {
      setErrorBanner('Please enter all 6 digits of your verification code.');
      return;
    }

    setVerifyingOtp(true);
    try {
      await verifyEmailOtp({ email: pendingEmail, otp: code });
      setOtpDigits(['', '', '', '', '', '']);
      setLoginEmail(pendingEmail);
      setLoginPassword('');
      setScreenMode('login');
      setSuccessBanner(
        'Email verified successfully! Please log in with your registered email and password.',
      );
    } catch (err) {
      setErrorBanner(formatErrorMessage(err, 'Verification failed. Please check your OTP.'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resendingOtp || !pendingEmail) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setResendingOtp(true);
    try {
      const res = await resendEmailOtp(pendingEmail);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpExpiresIn(res.expiresInSeconds);
      setResendCooldown(res.resendCooldownSeconds);
      setSuccessBanner(res.message);
      otpInputRefs.current[0]?.focus();
    } catch (err) {
      if (err instanceof ApiRequestError && err.retryAfterSeconds) {
        setResendCooldown(err.retryAfterSeconds);
      }
      setErrorBanner(formatErrorMessage(err, 'Failed to resend verification code.'));
    } finally {
      setResendingOtp(false);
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
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to UCMS Home
          </button>
          <span className="font-display font-bold text-slate-900">UCMS Portal</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 shadow-xs">
          {/* Firebase Google User Profile Completion (Preserved) */}
          {firebaseUser ? (
            portalTab === 'admin' && !isAdmin ? (
              <div>
                <div className="flex items-center gap-2 text-amber-700 mb-2">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <h1 className="font-display text-lg font-semibold text-slate-900">
                    Admin Privileges Required
                  </h1>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed mb-5">
                  Signed in as <span className="font-medium text-slate-900">{firebaseUser.email}</span> (Student account). Sign in with the primary administrator account (<span className="font-mono text-xs text-slate-800">mryousaf065@gmail.com</span>), or ask an existing administrator to grant Admin access.
                </p>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => void signOut(auth).then(() => handleGoogleSignIn())}
                    className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    Switch to Admin Google Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('student');
                      if (profile) onNavigate('student-dashboard');
                    }}
                    className="w-full px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Continue to Student Portal
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleFirebaseRegistrationSubmit} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div>
                    <h1 className="font-display text-lg font-semibold text-slate-900">
                      {isAdmin ? 'Confirm Admin Profile' : 'Complete Student Registration'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5">{firebaseUser.email}</p>
                  </div>
                  <UserCheck className="w-5 h-5 text-blue-700 shrink-0" />
                </div>

                {errorBanner && (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
                    {errorBanner}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayesha Khan"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                {!isAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Student ID / Registration No.
                    </label>
                    <input
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="STU-2026-0412"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {isAdmin ? 'Title / Office' : 'Degree Program'}
                    </label>
                    <input
                      type="text"
                      required
                      value={program}
                      onChange={(e) => setProgram(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Phone (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 234-5678"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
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
                    className="px-3 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </form>
            )
          ) : screenMode === 'otp' ? (
            /* 6-Digit Email OTP Verification Screen */
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 mb-1">
                    <Mail className="w-3.5 h-3.5" />
                    Email Verification Required
                  </div>
                  <h1 className="font-display text-xl font-semibold text-slate-900">
                    Enter Verification Code
                  </h1>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">
                    We sent a 6-digit OTP to{' '}
                    <span className="font-medium text-slate-900">{pendingEmail}</span>.
                  </p>
                </div>
                <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg shrink-0">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span className={otpExpiresIn <= 60 ? 'text-red-700 font-semibold' : ''}>
                    {formatCountdown(otpExpiresIn)}
                  </span>
                </div>
              </div>

              {successBanner && (
                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-start gap-2 break-words overflow-hidden">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successBanner}</span>
                </div>
              )}

              {errorBanner && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-start gap-2 break-words overflow-hidden">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorBanner}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtpSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-2.5 text-center">
                    6-Digit Verification Code
                  </label>
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          otpInputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        value={digit}
                        aria-label={`OTP digit ${index + 1}`}
                        onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        onPaste={handleOtpPaste}
                        disabled={verifyingOtp || otpExpiresIn === 0}
                        className="h-12 w-full text-center font-mono text-lg font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-400"
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 text-center mt-2">
                    {otpExpiresIn > 0
                      ? 'Code expires in 5 minutes · Maximum 5 attempts'
                      : 'Verification code expired. Request a new code below.'}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={verifyingOtp || otpExpiresIn === 0 || otpDigits.join('').length !== 6}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-55 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  {verifyingOtp ? 'Verifying Code...' : 'Verify & Complete Registration'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resendingOtp}
                  onClick={() => void handleResendOtp()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                  {resendingOtp
                    ? 'Sending...'
                    : resendCooldown > 0
                      ? `Resend OTP in ${resendCooldown}s`
                      : 'Resend OTP'}
                </button>

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Back to Login
                </button>
              </div>
            </div>
          ) : (
            /* Default Login & Signup View */
            <div>
              {/* Primary Auth Switcher (Login Default for Returning Users) */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    screenMode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    screenMode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {successBanner && (
                <div className="mb-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-start gap-2 break-words overflow-hidden">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successBanner}</span>
                </div>
              )}

              {errorBanner && (
                <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 space-y-2 break-words overflow-hidden">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorBanner}</span>
                  </div>
                  {duplicateEmailPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginEmail(signupEmail.trim().toLowerCase());
                        switchMode('login');
                      }}
                      className="inline-flex items-center font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Go to Login page →
                    </button>
                  )}
                  {unverifiedEmailPrompt && (
                    <button
                      type="button"
                      disabled={resendingOtp}
                      onClick={() => void handleUnverifiedResend()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {resendingOtp ? 'Sending OTP...' : 'Resend OTP & Verify Email'}
                    </button>
                  )}
                </div>
              )}

              {screenMode === 'login' ? (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display text-xl font-semibold text-slate-900">
                      Sign In to UCMS
                    </h1>
                    <p className="text-xs text-slate-600 mt-1">
                      Enter your verified email address and password to access your dashboard.
                    </p>
                  </div>

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loggingIn}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      {loggingIn ? 'Signing In...' : 'Sign In'}
                    </button>
                  </form>

                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-slate-400">Or</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={signingInGoogle}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {signingInGoogle ? 'Connecting Google...' : 'Continue with Campus Google Account'}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    New student?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Register with Email OTP
                    </button>
                  </p>
                </div>
              ) : (
                /* Signup Form with Email OTP Verification */
                <div className="space-y-4">
                  <div>
                    <h1 className="font-display text-xl font-semibold text-slate-900">
                      Student Account Signup
                    </h1>
                    <p className="text-xs text-slate-600 mt-1">
                      Register with your email address (Gmail, Yahoo, Outlook, or university email). A 6-digit OTP will be sent to verify your inbox.
                    </p>
                  </div>

                  <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={signupFullName}
                        onChange={(e) => setSignupFullName(e.target.value)}
                        placeholder="Ayesha Khan"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="ayesha.khan@gmail.com"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Student ID / Reg No.
                        </label>
                        <input
                          type="text"
                          required
                          value={signupStudentId}
                          onChange={(e) => setSignupStudentId(e.target.value)}
                          placeholder="STU-2026-0412"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Department
                        </label>
                        <input
                          type="text"
                          required
                          list="ucms-department-list"
                          value={signupDepartment}
                          onChange={(e) => setSignupDepartment(e.target.value)}
                          placeholder="School of Computing"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                      <label className="block text-xs font-medium text-slate-700 mb-1">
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
                          className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((prev) => !prev)}
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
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
                      <label className="block text-xs font-medium text-slate-700 mb-1">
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
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={signingUp}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Mail className="w-4 h-4 shrink-0" />
                      {signingUp ? 'Sending Verification OTP...' : 'Sign Up & Send OTP'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-slate-500">
                    Already registered?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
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
