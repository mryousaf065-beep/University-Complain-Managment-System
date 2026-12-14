import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  PencilLine,
  Phone,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { changeMyPassword, updateMyProfile, uploadAvatarImage } from '../lib/authApi';
import { formatErrorMessage, formatShortDate } from '../lib/format';
import {
  createOrUpdateUserProfile,
  fetchAdminSettings,
  updateAdminSettings,
} from '../lib/ucmsService';
import { SEMESTER_OPTIONS, type AppView, type UserProfile } from '../types/ucms';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'edit-profile' | 'change-password' | 'settings';
  profile: UserProfile;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isSessionAuth: boolean;
  canEditFirestoreProfile: boolean;
  onProfileSaved: (updated: UserProfile) => void;
  onNavigate: (view: AppView) => void;
  onDataRefresh?: () => void;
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
  isSuperAdmin,
  isSessionAuth,
  canEditFirestoreProfile,
  onProfileSaved,
  onNavigate,
  onDataRefresh,
}: ProfileSettingsPageProps) {
  const canEditProfile = isSessionAuth || canEditFirestoreProfile;

  // Profile fields
  const [fullName, setFullName] = useState(profile.fullName);
  const [studentId, setStudentId] = useState(profile.studentId);
  const [program, setProgram] = useState(profile.program);
  const [department, setDepartment] = useState(profile.department);
  const [semester, setSemester] = useState(profile.semester || '1st Semester');
  const [phone, setPhone] = useState(profile.phone);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Portal Preferences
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

  // System settings (Admin view / Super Admin edit)
  const [portalName, setPortalName] = useState('KUST Campus Care');
  const [allowStudentRegistration, setAllowStudentRegistration] = useState(true);
  const [allowComplaintAttachments, setAllowComplaintAttachments] = useState(true);
  const [allowAdminComplaintDelete, setAllowAdminComplaintDelete] = useState(false);
  const [defaultSlaHours, setDefaultSlaHours] = useState(48);
  const [portalAnnouncement, setPortalAnnouncement] = useState('');
  const [savingSystemSettings, setSavingSystemSettings] = useState(false);
  const [sysSuccess, setSysSuccess] = useState<string | null>(null);
  const [sysError, setSysError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile.fullName);
    setStudentId(profile.studentId);
    setProgram(profile.program);
    setDepartment(profile.department);
    setSemester(profile.semester || '1st Semester');
    setPhone(profile.phone);
    setAvatarUrl(profile.avatarUrl || '');
    setSaveSuccess(null);
    setSaveError(null);
  }, [profile, mode]);

  useEffect(() => {
    if (!isAdmin || !isSessionAuth || mode !== 'settings') return;
    fetchAdminSettings()
      .then((s) => {
        setPortalName(s.portalName || 'KUST Campus Care');
        setAllowStudentRegistration(s.allowStudentRegistration !== 'false');
        setAllowComplaintAttachments(s.allowComplaintAttachments !== 'false');
        setAllowAdminComplaintDelete(s.allowAdminComplaintDelete === 'true');
        setDefaultSlaHours(Number(s.defaultSlaHours) || 48);
        setPortalAnnouncement(s.portalAnnouncement || '');
      })
      .catch(() => undefined);
  }, [isAdmin, isSessionAuth, mode]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveError(null);
    setSaveSuccess(null);
    setUploadingAvatar(true);
    try {
      const uploadedUrl = await uploadAvatarImage(file);
      setAvatarUrl(uploadedUrl);
      if (mode === 'profile' && isSessionAuth) {
        const res = await updateMyProfile({
          fullName: profile.fullName,
          phone: profile.phone,
          semester: profile.semester || '1st Semester',
          avatarUrl: uploadedUrl,
        });
        onProfileSaved(res.user);
        setSaveSuccess('Profile picture updated successfully.');
      }
    } catch (err) {
      setSaveError(formatErrorMessage(err, 'Unable to upload profile picture.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditProfile) return;
    setSaveSuccess(null);
    setSaveError(null);

    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      if (isSessionAuth) {
        const res = await updateMyProfile({
          fullName: fullName.trim(),
          phone: phone.trim(),
          semester: isAdmin ? profile.semester : semester.trim(),
          avatarUrl: avatarUrl.trim(),
          ...(isAdmin ? { department: department.trim(), program: program.trim() } : {}),
        });
        onProfileSaved(res.user);
        setSaveSuccess('Profile updated successfully.');
      } else {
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
      }
    } catch (err) {
      setSaveError(formatErrorMessage(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwdSuccess(null);
    setPwdError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwdError('Please complete all password fields.');
      return;
    }
    if (newPassword.length < 8) {
      setPwdError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changeMyPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdSuccess(res.message || 'Password updated securely.');
    } catch (err) {
      setPwdError(formatErrorMessage(err, 'Unable to change password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSystemSettingsSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSysSuccess(null);
    setSysError(null);
    setSavingSystemSettings(true);
    try {
      await updateAdminSettings({
        portalName: portalName.trim(),
        allowStudentRegistration,
        allowComplaintAttachments,
        allowAdminComplaintDelete,
        defaultSlaHours,
        portalAnnouncement: portalAnnouncement.trim(),
      });
      onDataRefresh?.();
      setSysSuccess('System configuration saved and recorded in Audit Logs.');
    } catch (err) {
      setSysError(formatErrorMessage(err, 'Unable to save system settings.'));
    } finally {
      setSavingSystemSettings(false);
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

  const tabItems: { view: AppView; label: string }[] = [
    { view: 'profile', label: isAdmin ? 'Admin Profile' : 'My Profile' },
    { view: 'edit-profile', label: 'Edit Profile' },
    { view: 'change-password', label: 'Change Password' },
    { view: 'settings', label: isAdmin ? 'Admin Settings' : 'Settings' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Profile Summary Hero Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar name={profile.fullName} avatarUrl={avatarUrl} size="xl" />
              {isSessionAuth && (
                <label
                  title="Upload profile picture"
                  className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="sr-only"
                    disabled={uploadingAvatar}
                  />
                </label>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] truncate">
                  {profile.fullName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                    isSuperAdmin
                      ? 'bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]'
                      : isAdmin
                        ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32]'
                        : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
                  }`}
                >
                  {isSuperAdmin ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : isAdmin ? (
                    <Shield className="w-3 h-3" />
                  ) : (
                    <UserIcon className="w-3 h-3" />
                  )}
                  {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Administrator' : 'Student'}
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-1 truncate">{profile.email}</p>
              <p className="text-xs font-mono text-[#0B4F32] mt-0.5 break-words">
                {profile.studentId || (isAdmin ? 'ADMIN-CONSOLE' : 'KUST-PORTAL')} · Joined{' '}
                {formatShortDate(profile.createdAt)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] min-w-0">
              <div className="text-[#64748B]">Department</div>
              <div className="font-semibold text-[#0F172A] mt-0.5 truncate">
                {profile.department || 'Not specified'}
              </div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] min-w-0">
              <div className="text-[#64748B]">{isAdmin ? 'Office' : 'Degree Program'}</div>
              <div className="font-semibold text-[#0F172A] mt-0.5 truncate">
                {profile.program || (isAdmin ? 'Administration' : 'Undergraduate')}
              </div>
            </div>
            {!isAdmin && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] col-span-2 sm:col-span-1 min-w-0">
                <div className="text-[#64748B]">Semester</div>
                <div className="font-semibold text-[#0B4F32] mt-0.5 truncate">
                  {profile.semester || '1st Semester'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sub-page Switcher */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
            {tabItems.map((tab) => (
              <button
                key={tab.view}
                type="button"
                onClick={() => onNavigate(tab.view)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  mode === tab.view
                    ? 'bg-white text-[#0B4F32] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {!isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('student-complaints')}
              className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              My Complaints
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: MY PROFILE READ-ONLY OVERVIEW */}
      {mode === 'profile' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
          <div className="pb-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                {isAdmin ? 'Administrator Profile Details' : 'Complete Student Profile'}
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                {uploadingAvatar
                  ? 'Uploading new profile picture...'
                  : 'Official university account identity and academic record.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('edit-profile')}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl cursor-pointer whitespace-nowrap"
              >
                <PencilLine className="w-3.5 h-3.5" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => onNavigate('change-password')}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] rounded-xl cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Password
              </button>
            </div>
          </div>

          {saveSuccess && (
            <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0B4F32]" />
              {saveSuccess}
            </div>
          )}
          {saveError && (
            <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C]">
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">Full Name</div>
              <div className="text-sm font-semibold text-[#0F172A]">{profile.fullName}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">Email Address</div>
              <div className="text-sm font-semibold text-[#0F172A] truncate">{profile.email}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">{isAdmin ? 'Staff ID' : 'Student ID'}</div>
              <div className="text-sm font-mono font-bold text-[#0B4F32]">
                {profile.studentId || '—'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">Department</div>
              <div className="text-sm font-semibold text-[#0F172A]">
                {profile.department || 'Not specified'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">{isAdmin ? 'Administrative Office' : 'Degree Program'}</div>
              <div className="text-sm font-semibold text-[#0F172A]">
                {profile.program || 'University Degree Program'}
              </div>
            </div>
            {!isAdmin && (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B] mb-1">Semester</div>
                <div className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#0B4F32]" />
                  {profile.semester || '1st Semester'}
                </div>
              </div>
            )}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">Phone Number</div>
              <div className="text-sm font-semibold text-[#0F172A]">
                {profile.phone || 'Not provided'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#64748B] mb-1">Account Creation Date</div>
              <div className="text-sm font-mono text-[#0F172A] tabular-nums">
                {formatShortDate(profile.createdAt)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
              <div className="text-[#0B4F32] mb-1">Account Status</div>
              <div className="text-sm font-bold text-[#064E3B]">Active &amp; Verified</div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: EDIT PROFILE */}
      {mode === 'edit-profile' && (
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
          <div className="pb-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Edit Personal Profile
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Update your contact details, semester, and profile picture safely.
              </p>
            </div>
          </div>

          {saveSuccess && (
            <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}
          {saveError && (
            <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
              {saveError}
            </div>
          )}

          <form onSubmit={handleProfileSave} className="space-y-5">
            {isSessionAuth && (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar name={fullName || profile.fullName} avatarUrl={avatarUrl} size="lg" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A]">Profile Picture</div>
                    <div className="text-[11px] text-[#64748B]">
                      PNG, JPG, or WEBP up to 5 MB
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0B4F32] hover:bg-[#ECFDF5] cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleAvatarUpload(e)}
                      className="sr-only"
                      disabled={uploadingAvatar}
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!canEditProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!canEditProfile}
                    placeholder="+92 300 0000000"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!isAdmin && isSessionAuth && (
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Current Semester
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Email Address (Protected)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={profile.email}
                    disabled
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl opacity-70"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAdmin ? 'Staff / Admin ID' : 'Student ID (Protected)'}
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={isSessionAuth || !canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Department {!isAdmin && isSessionAuth ? '(Protected)' : ''}
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={isSessionAuth ? !isAdmin : !canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {isAdmin ? 'Office' : 'Degree Program'} {!isAdmin && isSessionAuth ? '(Protected)' : ''}
                </label>
                <input
                  type="text"
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                  disabled={isSessionAuth ? !isAdmin : !canEditFirestoreProfile}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
            </div>

            {!isAdmin && isSessionAuth && (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#475569] flex items-start gap-2">
                <Lock className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                <span>
                  University identity fields (Email, Student ID, Department, and Degree Program) and account roles are administrator-controlled for security. Contact KUST Student Affairs if any academic enrollment detail requires correction.
                </span>
              </div>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 text-xs font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] cursor-pointer"
              >
                Back to Profile
              </button>
              <button
                type="submit"
                disabled={saving || uploadingAvatar}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* MODE 3: CHANGE PASSWORD */}
      {mode === 'change-password' && (
        <section className="max-w-2xl bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
          <div className="pb-4 border-b border-[#E2E8F0] flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Change Account Password
              </h3>
              <p className="text-xs text-[#64748B]">
                Verify your current password before saving a new encrypted credential.
              </p>
            </div>
          </div>

          {!isSessionAuth ? (
            <div className="p-4 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] text-xs text-[#0F766E] leading-relaxed">
              Your account is signed in via Google Authentication. Password and 2-step verification settings are managed directly through your Google Account security console.
            </div>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {pwdSuccess && (
                <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
                  <span>{pwdSuccess}</span>
                </div>
              )}
              {pwdError && (
                <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
                  {pwdError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full pl-3.5 pr-12 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((p) => !p)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  {savingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* MODE 4: PORTAL & ADMIN SETTINGS */}
      {mode === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#0B4F32]" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Portal Preferences
                </h3>
              </div>
              {prefsSaved && (
                <span className="text-[11px] font-semibold text-[#0B4F32]">Saved</span>
              )}
            </div>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#0B4F32]" />
                  Live Status Alert Highlights
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Highlight unread complaint updates in your navigation bell.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.desktopAlerts}
                onChange={() => togglePref('desktopAlerts')}
                className="w-4 h-4 mt-0.5 accent-[#0B4F32]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#0F172A]">
                  Activity Timeline Summaries
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Show latest remarks and department routing notes on overview cards.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.statusDigest}
                onChange={() => togglePref('statusDigest')}
                className="w-4 h-4 mt-0.5 accent-[#0B4F32]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[#0F172A]">
                  Compact Complaint Rows
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  Prefer denser table spacing when scanning long queues.
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.compactTables}
                onChange={() => togglePref('compactTables')}
                className="w-4 h-4 mt-0.5 accent-[#0B4F32]"
              />
            </label>

            <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#064E3B] font-medium">
              Active Role: <span className="font-bold uppercase">{profile.role}</span> · Protected Session Active
            </div>
          </section>

          {isAdmin && isSessionAuth && (
            <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#0B4F32]" />
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    System &amp; Portal Controls
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#0B4F32]">
                  {isSuperAdmin ? 'Super Admin Editable' : 'Read-Only'}
                </span>
              </div>

              {sysSuccess && (
                <div className="p-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B]">
                  {sysSuccess}
                </div>
              )}
              {sysError && (
                <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C]">
                  {sysError}
                </div>
              )}

              <form onSubmit={handleSystemSettingsSave} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Portal Display Name
                  </label>
                  <input
                    type="text"
                    value={portalName}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setPortalName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Default SLA Response Target (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={defaultSlaHours}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setDefaultSlaHours(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Portal Login Notice / Banner (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={portalAnnouncement}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setPortalAnnouncement(e.target.value)}
                    placeholder="e.g., Spring Semester office hours 8:00 AM - 4:00 PM"
                    className="w-full px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl disabled:opacity-70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Allow New Student Self-Registration
                  </span>
                  <input
                    type="checkbox"
                    checked={allowStudentRegistration}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAllowStudentRegistration(e.target.checked)}
                    className="w-4 h-4 shrink-0 accent-[#0B4F32]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Allow Complaint Evidence Attachments
                  </span>
                  <input
                    type="checkbox"
                    checked={allowComplaintAttachments}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAllowComplaintAttachments(e.target.checked)}
                    className="w-4 h-4 shrink-0 accent-[#0B4F32]"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#FFFBEB]/60 border border-[#FDE68A] cursor-pointer">
                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A]">
                      Authorize Standard Admins to Delete Complaints
                    </span>
                    <span className="block text-[11px] text-[#64748B] mt-0.5">
                      When disabled, only Super Admins can delete complaints. Permanent deletion &amp; audit logs always remain Super Admin only.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowAdminComplaintDelete}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setAllowAdminComplaintDelete(e.target.checked)}
                    className="w-4 h-4 mt-0.5 shrink-0 accent-[#0B4F32]"
                  />
                </label>

                {isSuperAdmin ? (
                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={savingSystemSettings}
                      className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingSystemSettings ? 'Saving Settings...' : 'Save System Settings'}
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    Only Super Administrators may modify portal-wide registration and SLA configuration.
                  </p>
                )}
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
