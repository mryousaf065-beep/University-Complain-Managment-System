import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import { ArrowLeft, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { formatErrorMessage } from '../lib/format';
import { createOrUpdateUserProfile } from '../lib/ucmsService';
import type { AppView, UserProfile } from '../types/ucms';

interface AuthPageProps {
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onProfileSaved: (profile: UserProfile) => void;
  onNavigate: (view: AppView) => void;
}

export function AuthPage({
  firebaseUser,
  profile,
  isAdmin,
  onProfileSaved,
  onNavigate,
}: AuthPageProps) {
  const [portalTab, setPortalTab] = useState<'student' | 'admin'>('student');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [fullName, setFullName] = useState(
    profile?.fullName || firebaseUser?.displayName || '',
  );
  const [studentId, setStudentId] = useState(profile?.studentId || '');
  const [program, setProgram] = useState(profile?.program || 'B.S. Computer Science');
  const [department, setDepartment] = useState(profile?.department || 'School of Computing');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleRegistrationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setAuthError(null);

    if (fullName.trim().length < 2) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!isAdmin && studentId.trim().length < 3) {
      setAuthError('Please enter your University Student ID (minimum 3 characters).');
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
      setAuthError(formatErrorMessage(err, 'Could not save registration profile.'));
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
          <span className="font-display font-bold text-slate-900">UCMS</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 shadow-xs">
          {/* Segmented Control */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setPortalTab('student');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                portalTab === 'student'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalTab('admin');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                portalTab === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin Console
            </button>
          </div>

          {!firebaseUser ? (
            <div>
              <h1 className="font-display text-xl font-semibold text-slate-900 mb-2">
                {portalTab === 'student'
                  ? 'Student Registration & Sign In'
                  : 'Administrator Authentication'}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                {portalTab === 'student'
                  ? 'Sign in with your verified Google account to register your student profile, submit grievances, and receive live updates.'
                  : 'Authorized university administrators can sign in to triage complaints, assign departments, and manage student accounts.'}
              </p>

              {authError && (
                <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 shrink-0" />
                {signingIn ? 'Connecting...' : 'Continue with Google Account'}
              </button>
            </div>
          ) : portalTab === 'admin' && !isAdmin ? (
            <div>
              <div className="flex items-center gap-2 text-amber-700 mb-2">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <h1 className="font-display text-lg font-semibold text-slate-900">
                  Admin Privileges Required
                </h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                Signed in as <span className="font-medium text-slate-900">{firebaseUser.email}</span> (Student account). Sign in with the primary administrator account (<span className="font-mono text-xs text-slate-800">mryousaf065@gmail.com</span>), or ask an existing administrator to grant Admin access in the Students panel.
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
            <form onSubmit={handleRegistrationSubmit} className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h1 className="font-display text-lg font-semibold text-slate-900">
                    {isAdmin ? 'Confirm Admin Profile' : 'Complete Student Registration'}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">{firebaseUser.email}</p>
                </div>
                <UserCheck className="w-5 h-5 text-blue-700 shrink-0" />
              </div>

              {authError && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
                  {authError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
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
          )}
        </div>
      </main>
    </div>
  );
}
