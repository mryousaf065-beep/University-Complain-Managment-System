import { useMemo, useState } from 'react';
import { Search, Shield, User as UserIcon } from 'lucide-react';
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Registered University Accounts
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {users.length} total registered profiles
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, student ID, or email..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      {roleError && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
          {roleError}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching student or administrator records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Student Name</th>
                  <th className="py-2.5 px-4">Student ID</th>
                  <th className="py-2.5 px-4">Program &amp; Department</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-right">Complaints</th>
                  <th className="py-2.5 px-4">Registered</th>
                  <th className="py-2.5 px-5 text-right">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredUsers.map((u) => {
                  const isBootstrapped = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                  const isSelf = u.uid === currentAdminUid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{u.fullName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {u.studentId || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-medium text-slate-800">{u.program || '—'}</div>
                        <div className="text-xs text-slate-500">{u.department || '—'}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                            <Shield className="w-3.5 h-3.5" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                            <UserIcon className="w-3.5 h-3.5" />
                            Student
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900">
                        {complaintCountByUid.get(u.uid) || 0}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {isBootstrapped || isSelf ? (
                          <span className="text-xs text-slate-400">Primary</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleToggleRole(u)}
                            className="text-xs font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50 cursor-pointer"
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
