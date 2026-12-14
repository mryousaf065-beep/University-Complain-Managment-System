import { useMemo, useState } from 'react';
import { Search, Shield, User as UserIcon, Users } from 'lucide-react';
import { formatErrorMessage, formatShortDate } from '../lib/format';
import { setStudentAdminRole } from '../lib/ucmsService';
import { BOOTSTRAPPED_ADMIN_EMAIL, type ComplaintRecord, type UserProfile } from '../types/ucms';

interface AdminStudentsPageProps {
  users: UserProfile[];
  complaints: ComplaintRecord[];
  currentAdminUid: string;
  onDataRefresh?: () => void;
}

export function AdminStudentsPage({
  users,
  complaints,
  currentAdminUid,
  onDataRefresh,
}: AdminStudentsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const complaintCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of complaints) {
      map.set(c.studentUid, (map.get(c.studentUid) || 0) + 1);
    }
    return map;
  }, [complaints]);

  const roleSummary = useMemo(() => {
    let admins = 0;
    let students = 0;
    for (const u of users) {
      if (u.role === 'admin') admins++;
      else students++;
    }
    return { total: users.length, admins, students };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.studentId.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery]);

  const handleToggleRole = async (user: UserProfile) => {
    setRoleError(null);
    setBusyUid(user.uid);
    try {
      await setStudentAdminRole(user, user.role !== 'admin');
      onDataRefresh?.();
    } catch (err) {
      setRoleError(formatErrorMessage(err, 'Unable to update user role.'));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Directory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#6941C6] to-[#9061F9] shadow-md shadow-[#6941C6]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Total Profiles</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-1">
              {roleSummary.total}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#21B8A6] to-[#129686] shadow-md shadow-[#21B8A6]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Students</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-1">
              {roleSummary.students}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <UserIcon className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#FF786B] to-[#F25C69] shadow-md shadow-[#FF786B]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Administrators</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-1">
              {roleSummary.admins}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="font-display text-base font-bold text-[#24213A]">
            Registered University Accounts
          </h2>
          <p className="text-xs text-[#77748B] mt-0.5 tabular-nums">
            Showing {filteredUsers.length} of {users.length} profiles
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#77748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, student ID, or email..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
          />
        </div>
      </div>

      {roleError && (
        <div className="p-3.5 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs font-medium text-[#C53030] break-words">
          {roleError}
        </div>
      )}

      <div className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
        {filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#77748B]">
            No matching student or administrator records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6F8] bg-[#F8F7FC] text-xs font-semibold text-[#77748B]">
                  <th className="py-3 px-6">Student / Staff</th>
                  <th className="py-3 px-4">Student ID</th>
                  <th className="py-3 px-4">Program &amp; Department</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">Complaints</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-6 text-right">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECFA] text-sm">
                {filteredUsers.map((u) => {
                  const isBootstrapped = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                  const isSelf = u.uid === currentAdminUid;
                  const initials = u.fullName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase();
                  return (
                    <tr key={u.uid} className="hover:bg-[#F8F7FC]/90 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6941C6] to-[#21B8A6] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {initials || 'KU'}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#24213A] truncate">{u.fullName}</div>
                            <div className="text-xs text-[#77748B] truncate">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#6941C6] whitespace-nowrap">
                        {u.studentId || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-[#24213A]">{u.program || '—'}</div>
                        <div className="text-xs text-[#77748B]">{u.department || '—'}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F3EEFF] text-xs font-semibold text-[#6941C6]">
                            <Shield className="w-3.5 h-3.5" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E6FAF7] text-xs font-semibold text-[#0F766E]">
                            <UserIcon className="w-3.5 h-3.5" />
                            Student
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-bold tabular-nums text-[#24213A]">
                        {complaintCountByUid.get(u.uid) || 0}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#77748B] whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        {isBootstrapped || isSelf ? (
                          <span className="text-xs font-medium text-[#77748B]">Primary</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleToggleRole(u)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                              u.role === 'admin'
                                ? 'bg-[#FFF0EE] text-[#C53030] hover:bg-[#FFE0DC]'
                                : 'bg-[#F3EEFF] text-[#6941C6] hover:bg-[#E7DCFF]'
                            }`}
                          >
                            {busyUid === u.uid
                              ? 'Updating...'
                              : u.role === 'admin'
                                ? 'Revoke Admin'
                                : 'Grant Admin'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
