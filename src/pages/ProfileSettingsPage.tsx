import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  Save,
  Shield,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { formatErrorMessage, formatShortDate } from '../lib/format';
import { createOrUpdateUserProfile } from '../lib/ucmsService';
import type { UserProfile } from '../types/ucms';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  profile: UserProfile;
  isAdmin: boolean;
  canEditFirestoreProfile: boolean;
  onProfileSaved: (updated: UserProfile) => void;
}

const PREFS_KEY = 'kust_campus_care_prefs';

interface PortalPrefs {
  desktopAlerts: boolean;
  statusDigest: boolean;
  compactTables: boolean;
}

export function ProfileSettingsPage({
  mode,
  profile,
  isAdmin,
  canEditFirestoreProfile,
  onProfileSaved,
}: ProfileSettingsPageProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [studentId, setStudentId] = useState(profile.studentId);
  const [program, setProgram] = useState(profile.program);
  const [department, setDepartment] = useState(profile.department);
  const [phone, setPhone] = useState(profile.phone);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<PortalPrefs>(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) return JSON.parse(raw) as PortalPrefs;
    } catch {
      // Ignore storage error
    }
    return {
      desktopAlerts: true,
      statusDigest: true,
      compactTables: false,
    };
  });
  const [prefsSaved, setPrefsSaved] = useState(false);

  useEffect(() => {
    setFullName(profile.fullName);
    setStudentId(profile.studentId);
    setProgram(profile.program);
    setDepartment(profile.department);
    setPhone(profile.phone);
  }, [profile]);

  const initials = profile.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditFirestoreProfile) return;
    setSaveSuccess(null);
    setSaveError(null);

    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const updated = await createOrUpdateUserProfile({
        uid: profile.uid,
        email: profile.email,
        fullName: fullName.trim(),
        studentId: studentId.trim(),
        program: program.trim(),
        department: department.trim(),
        phone: phone.trim(),
        isExisting: true,
        isAdminUser: isAdmin,
      });
      onProfileSaved(updated);
      setSaveSuccess('Profile information updated successfully.');
    } catch (err) {
      setSaveError(formatErrorMessage(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const togglePref = (key: keyof PortalPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    setPrefsSaved(true);
    window.setTimeout(() => setPrefsSaved(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Top Profile Summary Hero Card */}
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6941C6] via-[#9061F9] to-[#21B8A6] text-white font-display text-xl font-bold flex items-center justify-center shadow-md shadow-[#6941C6]/20 shrink-0">
            {initials || 'KC'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[#24213A] truncate">
                {profile.fullName}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                  isAdmin
                    ? 'bg-[#F3EEFF] text-[#6941C6]'
                    : 'bg-[#E6FAF7] text-[#0F766E]'
                }`}
              >
                {isAdmin ? <Shield className="w-3 h-3" /> : <UserIcon className="w-3 h-3" />}
                {isAdmin ? 'Administrator' : 'Student'}
              </span>
            </div>
            <p className="text-xs text-[#77748B] mt-1 truncate">{profile.email}</p>
            <p className="text-xs font-mono text-[#6941C6] mt-0.5">
              {profile.studentId || (isAdmin ? 'ADMIN-CONSOLE' : 'KUST-PORTAL')} · Member since{' '}
              {formatShortDate(profile.createdAt)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs shrink-0">
          <div className="px-3.5 py-2.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]">
            <div className="text-[#77748B]">Department</div>
            <div className="font-semibold text-[#24213A] mt-0.5 truncate max-w-[160px]">
              {profile.department || 'Not specified'}
            </div>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]">
            <div className="text-[#77748B]">Program / Office</div>
            <div className="font-semibold text-[#24213A] mt-0.5 truncate max-w-[160px]">
              {profile.program || (isAdmin ? 'Administration' : 'Undergraduate')}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile Information & Edit Form */}
        <section
          className={`lg:col-span-7 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs space-y-5 ${
            mode === 'settings' ? 'order-2 lg:order-1' : ''
          }`}
        >
          <div className="pb-4 border-b border-[#EAE6F8] flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-[#24213A]">
                {isAdmin ? 'Administrator Information' : 'Student Profile Information'}
              </h3>
              <p className="text-xs text-[#77748B] mt-0.5">
                {canEditFirestoreProfile
                  ? 'Update your profile details saved in your cloud account.'
                  : 'Verified identity details synchronized from your university account.'}
              </p>
            </div>
          </div>

          {saveSuccess && (
            <div className="p-3.5 rounded-xl border border-[#21B8A6]/35 bg-[#E6FAF7] text-xs font-medium text-[#0F766E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#21B8A6]" />
              {saveSuccess}
            </div>
          )}
          {saveError && (
            <div className="p-3.5 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs font-medium text-[#C53030]">
              {saveError}
            </div>
          )}

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#77748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={profile.email}
                    disabled
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl opacity-75"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  {isAdmin ? 'Staff / Admin ID' : 'Student ID / Registration No.'}
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={!canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={!canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  {isAdmin ? 'Administrative Office' : 'Degree Program'}
                </label>
                <input
                  type="text"
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                  disabled={!canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                  Contact Phone
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#77748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!canEditFirestoreProfile}
                    placeholder="Not provided"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                  />
                </div>
              </div>
            </div>

            {canEditFirestoreProfile ? (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-sm transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving Changes...' : 'Save Profile Changes'}
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#F3EEFF] border border-[#E2D6FC] text-xs text-[#5C5873]">
                Your registration details are locked to your verified university login session. Contact KUST Student Affairs or IT Services if your Student ID or Department needs updating.
              </div>
            )}
          </form>
        </section>

        {/* Right Column: Account & Security Settings */}
        <section
          className={`lg:col-span-5 space-y-5 ${
            mode === 'settings' ? 'order-1 lg:order-2' : ''
          }`}
        >
          <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE6F8]">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#6941C6]" />
                <h3 className="font-display text-base font-bold text-[#24213A]">
                  Portal Preferences
                </h3>
              </div>
              {prefsSaved && (
                <span className="text-[11px] font-semibold text-[#21B8A6]">Saved</span>
              )}
            </div>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#24213A] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#6941C6]" />
                  Live Status Alert Highlights
                </div>
                <div className="text-[11px] text-[#77748B] mt-0.5">
                  Highlight unread complaint updates in your navigation bell.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.desktopAlerts}
                onChange={() => togglePref('desktopAlerts')}
                className="w-4 h-4 mt-0.5 accent-[#6941C6]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#24213A]">
                  Activity Timeline Summaries
                </div>
                <div className="text-[11px] text-[#77748B] mt-0.5">
                  Show latest remarks and department routing notes on overview cards.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.statusDigest}
                onChange={() => togglePref('statusDigest')}
                className="w-4 h-4 mt-0.5 accent-[#6941C6]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#24213A]">
                  Compact Complaint Rows
                </div>
                <div className="text-[11px] text-[#77748B] mt-0.5">
                  Prefer denser table spacing when scanning long queues.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.compactTables}
                onChange={() => togglePref('compactTables')}
                className="w-4 h-4 mt-0.5 accent-[#6941C6]"
              />
            </label>
          </div>

          <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2 pb-3 border-b border-[#EAE6F8]">
              <KeyRound className="w-4 h-4 text-[#21B8A6]" />
              <h3 className="font-display text-base font-bold text-[#24213A]">
                Password &amp; Account Security
              </h3>
            </div>
            <p className="text-xs text-[#5C5873] leading-relaxed">
              {canEditFirestoreProfile
                ? 'Your session is authenticated via your Google Account. Password and 2-step verification settings are managed directly in Google Security.'
                : 'Your KUST Campus Care account is secured with bcrypt password hashing and HTTP-only session cookies.'}
            </p>
            <div className="p-3 rounded-xl bg-[#E6FAF7] border border-[#21B8A6]/30 text-xs text-[#0F766E] font-medium">
              Active Role: <span className="font-bold uppercase">{profile.role}</span> · Protected Session Active
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
