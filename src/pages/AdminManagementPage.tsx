import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  ShieldPlus,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { formatErrorMessage, formatShortDate } from '../lib/format';
import { fetchAdminsList, setStudentAdminRole } from '../lib/ucmsService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type AppView,
  type UserProfile,
  type UserRole,
} from '../types/ucms';

interface AdminManagementPageProps {
  allUsers: UserProfile[];
  currentAdminUid: string;
  adminProfile: UserProfile;
  onNavigate: (view: AppView) => void;
  onDataRefresh?: () => void;
}

function isAccountActive(u: UserProfile): boolean {
  if (u.accountStatus === 'removed' || Boolean(u.deletedAt) || Boolean(u.removedAt)) {
    return false;
  }
  if (u.accountStatus === 'suspended' || u.isActive === false) {
    return false;
  }
  return true;
}

function RoleBadge({ role }: { role: UserRole }) {
  if (role === 'super_admin') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs font-semibold text-[#B45309] whitespace-nowrap">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        Super Admin
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#0B4F32] whitespace-nowrap">
        <Shield className="w-3.5 h-3.5 shrink-0" />
        Admin
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-xs font-semibold text-[#334155] whitespace-nowrap">
      <GraduationCap className="w-3.5 h-3.5 shrink-0" />
      Student
    </span>
  );
}

export function AdminManagementPage({
  allUsers,
  currentAdminUid,
  adminProfile,
  onNavigate,
  onDataRefresh,
}: AdminManagementPageProps) {
  const [fetchedAdmins, setFetchedAdmins] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminsList();
      setFetchedAdmins(list);
    } catch (err) {
      setError(formatErrorMessage(err, 'Unable to load administrators list.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const admins = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of fetchedAdmins) {
      if (isAccountActive(u) && (u.role === 'admin' || u.role === 'super_admin')) {
        map.set(u.uid, u);
      }
    }
    for (const u of allUsers) {
      if (isAccountActive(u) && (u.role === 'admin' || u.role === 'super_admin')) {
        map.set(u.uid, u);
      } else if (map.has(u.uid)) {
        map.delete(u.uid);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.role === 'super_admin' && b.role !== 'super_admin') return -1;
      if (b.role === 'super_admin' && a.role !== 'super_admin') return 1;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [fetchedAdmins, allUsers]);

  const eligibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return allUsers
      .filter((u) => {
        if (u.role !== 'student') return false;
        if (!isAccountActive(u)) return false;
        if (u.uid === currentAdminUid) return false;
        if (u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return false;
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.studentId || '').toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [allUsers, currentAdminUid, studentSearch]);

  const superAdminCount = useMemo(
    () => admins.filter((a) => a.role === 'super_admin').length,
    [admins],
  );
  const promotedAdminCount = useMemo(
    () => admins.filter((a) => a.role === 'admin').length,
    [admins],
  );
  const totalEligibleStudents = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          u.role === 'student' &&
          isAccountActive(u) &&
          u.uid !== currentAdminUid &&
          u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL,
      ).length,
    [allUsers, currentAdminUid],
  );

  const handleToggleRole = async (target: UserProfile, grantAdmin: boolean) => {
    setError(null);
    setNotice(null);
    setBusyUid(target.uid);
    try {
      const res = await setStudentAdminRole(target, grantAdmin, {
        actorProfile: adminProfile,
        isSuperAdmin: true,
      });
      setNotice(
        res.message ||
          (grantAdmin
            ? `${target.fullName} has been promoted to Admin.`
            : `Admin access removed for ${target.fullName}. Role restored to Student.`),
      );
      await loadAdmins();
      onDataRefresh?.();
    } catch (err) {
      setError(
        formatErrorMessage(
          err,
          grantAdmin
            ? 'Unable to promote student to Admin.'
            : 'Unable to revoke Admin permissions.',
        ),
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0B4F32] shrink-0" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              One-Click Admin Role Management
            </h2>
          </div>
          <p className="text-xs text-[#64748B] mt-1 max-w-2xl">
            Promote existing registered KUST students to Admin or revoke Admin permissions in a
            single click. Student accounts and complaint histories remain intact without creating
            duplicate accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('admin-students')}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Users className="w-4 h-4" />
          Manage All Students
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Role KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#0F172A] to-[#1E293B] shadow-md shadow-[#0F172A]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Super Admins</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {superAdminCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#0B4F32] to-[#064E3B] shadow-md shadow-[#0B4F32]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Promoted Student Admins</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {promotedAdminCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#D97706] to-[#B45309] shadow-md shadow-[#D97706]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Students Ready to Promote</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {totalEligibleStudents}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {notice && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center justify-between gap-2 break-words"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-[#D1FAE5] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] flex items-center justify-between gap-2 break-words"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-lg hover:bg-[#FEE2E2] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section 1: Active Administrators */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Active Administrators ({admins.length})
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Super Admin accounts are protected. Click Remove Admin on any promoted Admin to
              return them to Student immediately.
            </p>
          </div>
        </div>

        {loading && admins.length === 0 ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 bg-[#F1F5F9] rounded-xl animate-pulse" />
            ))}
          </div>
        ) : admins.length === 0 ? (
          <div className="p-8 sm:p-10 text-center text-sm text-[#64748B]">
            No active administrator accounts found.
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {admins.map((adm) => {
                const isProtected =
                  adm.uid === currentAdminUid ||
                  adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
                  adm.role === 'super_admin';
                const isBusy = busyUid === adm.uid;

                return (
                  <div key={adm.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar name={adm.fullName} avatarUrl={adm.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0F172A] break-words">
                            {adm.fullName}
                          </div>
                          <div className="text-xs text-[#64748B] break-all">{adm.email}</div>
                        </div>
                      </div>
                      <RoleBadge role={adm.role} />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-xs text-[#475569]">
                      <div>
                        <span className="text-[#64748B]">ID: </span>
                        <span className="font-mono font-semibold text-[#0B4F32]">
                          {adm.studentId || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Dept: </span>
                        <span className="font-medium text-[#0F172A]">{adm.department || '—'}</span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857]">
                        <UserCheck className="w-3.5 h-3.5" />
                        Active
                      </span>

                      {isProtected ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569]">
                          Primary / Protected
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleRole(adm, false)}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          {isBusy ? 'Removing...' : 'Remove Admin'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-6">Administrator</th>
                    <th className="py-3 px-4">Student / Staff ID</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-6 text-right">Role Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {admins.map((adm) => {
                    const isProtected =
                      adm.uid === currentAdminUid ||
                      adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
                      adm.role === 'super_admin';
                    const isBusy = busyUid === adm.uid;

                    return (
                      <tr key={adm.uid} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            <UserAvatar name={adm.fullName} avatarUrl={adm.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate">
                                {adm.fullName}
                              </div>
                              <div className="text-xs text-[#64748B] truncate">{adm.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B4F32] whitespace-nowrap">
                          {adm.studentId || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#0F172A]">
                          {adm.department || '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <RoleBadge role={adm.role} />
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857]">
                            <UserCheck className="w-3.5 h-3.5" />
                            Active
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatShortDate(adm.createdAt)}
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {isProtected ? (
                            <span className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569]">
                              Primary / Protected
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleRole(adm, false)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                              {isBusy ? 'Removing...' : 'Remove Admin'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Section 2: Quick One-Click Student Promotion */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Promote Registered Students to Admin
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Click Make Admin on any active student below to immediately grant Admin dashboard
              permissions using their existing account.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search students to promote..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            />
          </div>
        </div>

        {eligibleStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            {studentSearch.trim()
              ? 'No active students match your search.'
              : 'All active registered students are already administrators, or no students have registered yet.'}
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {eligibleStudents.map((stu) => {
                const isBusy = busyUid === stu.uid;
                return (
                  <div key={stu.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar name={stu.fullName} avatarUrl={stu.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0F172A] break-words">
                            {stu.fullName}
                          </div>
                          <div className="text-xs text-[#64748B] break-all">{stu.email}</div>
                        </div>
                      </div>
                      <RoleBadge role="student" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                      <div>
                        <span className="font-mono font-semibold text-[#0B4F32]">
                          {stu.studentId || '—'}
                        </span>
                        <span className="mx-1.5 text-[#CBD5E1]">&middot;</span>
                        <span>{stu.department || '—'}</span>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleRole(stu, true)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <ShieldPlus className="w-3.5 h-3.5" />
                        {isBusy ? 'Promoting...' : 'Make Admin'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-6">Student</th>
                    <th className="py-3 px-4">Student ID</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Current Role</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-6 text-right">One-Click Promotion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {eligibleStudents.map((stu) => {
                    const isBusy = busyUid === stu.uid;
                    return (
                      <tr key={stu.uid} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            <UserAvatar name={stu.fullName} avatarUrl={stu.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate">
                                {stu.fullName}
                              </div>
                              <div className="text-xs text-[#64748B] truncate">{stu.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B4F32] whitespace-nowrap">
                          {stu.studentId || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#0F172A]">
                          {stu.department || '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <RoleBadge role="student" />
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatShortDate(stu.createdAt)}
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleRole(stu, true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            <ShieldPlus className="w-3.5 h-3.5" />
                            {isBusy ? 'Promoting...' : 'Make Admin'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
