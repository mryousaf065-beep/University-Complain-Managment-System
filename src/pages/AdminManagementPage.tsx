import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  PencilLine,
  Plus,
  Power,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserAvatar } from '../components/UserAvatar';
import { formatErrorMessage, formatShortDate } from '../lib/format';
import {
  createAdminAccount,
  deleteAdminAccount,
  fetchAdminsList,
  setAdminStatus,
  updateAdminAccount,
} from '../lib/ucmsService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type UserProfile,
  type UserRole,
} from '../types/ucms';

interface AdminManagementPageProps {
  currentAdminUid: string;
  onDataRefresh?: () => void;
}

export function AdminManagementPage({
  currentAdminUid,
  onDataRefresh,
}: AdminManagementPageProps) {
  const [admins, setAdmins] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create Admin Modal
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [staffId, setStaffId] = useState('');
  const [department, setDepartment] = useState('Central Administration');
  const [program, setProgram] = useState('University Administration');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'admin' | 'super_admin'>('admin');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Admin Modal
  const [editTarget, setEditTarget] = useState<UserProfile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editProgram, setEditProgram] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('admin');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Confirm Dialog for status toggle or deletion
  const [confirmState, setConfirmState] = useState<{
    type: 'toggle-status' | 'delete';
    admin: UserProfile;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminsList();
      setAdmins(list);
    } catch (err) {
      setError(formatErrorMessage(err, 'Unable to load administrators list.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setNotice(null);
    setCreating(true);
    try {
      await createAdminAccount({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        staffId: staffId.trim(),
        department: department.trim(),
        program: program.trim(),
        phone: phone.trim(),
        role,
        password,
      });
      setShowCreate(false);
      setFullName('');
      setEmail('');
      setStaffId('');
      setPhone('');
      setPassword('');
      setRole('admin');
      setNotice('New administrator account created and logged in Audit Logs.');
      await loadAdmins();
      onDataRefresh?.();
    } catch (err) {
      setCreateError(formatErrorMessage(err, 'Unable to create administrator account.'));
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (adm: UserProfile) => {
    setEditTarget(adm);
    setEditFullName(adm.fullName);
    setEditDepartment(adm.department);
    setEditProgram(adm.program);
    setEditPhone(adm.phone || '');
    setEditRole(adm.role);
    setEditError(null);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    setNotice(null);
    setSavingEdit(true);
    try {
      await updateAdminAccount(editTarget.uid, {
        fullName: editFullName.trim(),
        department: editDepartment.trim(),
        program: editProgram.trim(),
        phone: editPhone.trim(),
        role: editRole,
      });
      setEditTarget(null);
      setNotice(`Administrator profile updated for ${editFullName.trim()}.`);
      await loadAdmins();
      onDataRefresh?.();
    } catch (err) {
      setEditError(formatErrorMessage(err, 'Unable to update administrator account.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    setError(null);
    setNotice(null);
    try {
      const { type, admin } = confirmState;
      if (type === 'toggle-status') {
        const nextActive = admin.isActive === false;
        await setAdminStatus(admin.uid, nextActive);
        setNotice(`${admin.fullName} has been ${nextActive ? 'activated' : 'deactivated'}.`);
      } else {
        await deleteAdminAccount(admin.uid);
        setNotice(`Administrator ${admin.fullName} safely removed and logged.`);
      }
      setConfirmState(null);
      await loadAdmins();
      onDataRefresh?.();
    } catch (err) {
      setError(formatErrorMessage(err, 'Action failed.'));
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0B4F32] shrink-0" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Administrator Accounts &amp; Role Control
            </h2>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Super Admin control center for creating, editing, activating, and revoking campus administrator access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreate(true);
            setCreateError(null);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create Administrator
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center gap-2 break-words">
          <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 bg-[#F1F5F9] rounded-xl animate-pulse" />
            ))}
          </div>
        ) : admins.length === 0 ? (
          <div className="p-8 sm:p-10 text-center text-sm text-[#64748B]">
            No administrator accounts found.
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {admins.map((adm) => {
                const isProtected =
                  adm.uid === currentAdminUid ||
                  adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                const isActive = adm.isActive !== false;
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
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857] shrink-0">
                          <UserCheck className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C] shrink-0">
                          <UserX className="w-3.5 h-3.5" />
                          Deactivated
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {adm.role === 'super_admin' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] font-semibold text-[#B45309]">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Super Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] font-semibold text-[#0B4F32]">
                          <Shield className="w-3.5 h-3.5" />
                          Administrator
                        </span>
                      )}
                      <span className="font-mono font-semibold text-[#0B4F32]">
                        {adm.studentId || '—'}
                      </span>
                    </div>

                    <div className="text-xs text-[#475569] space-y-0.5">
                      <div className="font-semibold text-[#0F172A]">{adm.department}</div>
                      <div>{adm.program}</div>
                      <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        Created {formatShortDate(adm.createdAt)}
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {isProtected ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-semibold text-[#475569]">
                          Primary / Protected
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(adm)}
                            className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                          >
                            <PencilLine className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({ type: 'toggle-status', admin: adm })
                            }
                            className={`inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${
                              isActive
                                ? 'bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] hover:bg-[#FEF3C7]'
                                : 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmState({ type: 'delete', admin: adm })}
                            aria-label={`Remove ${adm.fullName}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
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
                    <th className="py-3 px-4">Staff ID</th>
                    <th className="py-3 px-4">Office &amp; Department</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-6 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {admins.map((adm) => {
                    const isProtected =
                      adm.uid === currentAdminUid ||
                      adm.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                    const isActive = adm.isActive !== false;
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
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-semibold text-[#0F172A]">{adm.department}</div>
                          <div className="text-xs text-[#64748B]">{adm.program}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {adm.role === 'super_admin' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs font-semibold text-[#B45309]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Super Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#0B4F32]">
                              <Shield className="w-3.5 h-3.5" />
                              Administrator
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857]">
                              <UserCheck className="w-3.5 h-3.5" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
                              <UserX className="w-3.5 h-3.5" />
                              Deactivated
                            </span>
                          )}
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
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(adm)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                              >
                                <PencilLine className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({ type: 'toggle-status', admin: adm })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                  isActive
                                    ? 'bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] hover:bg-[#FEF3C7]'
                                    : 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                                {isActive ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmState({ type: 'delete', admin: adm })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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

      {/* Create Admin Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Create New Administrator Account
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Tariq Mehmood"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Staff / Admin ID
                  </label>
                  <input
                    type="text"
                    required
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    placeholder="ADM-KUST-102"
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tariq.admin@kust.edu.pk"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Admin Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'admin' | 'super_admin')}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  >
                    <option value="admin">Administrator</option>
                    <option value="super_admin">Super Administrator</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Administrative Office
                  </label>
                  <input
                    type="text"
                    required
                    value={program}
                    onChange={(e) => setProgram(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Initial Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create Admin Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Admin Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Edit Administrator &amp; Role
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                {editError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Administrative Office
                </label>
                <input
                  type="text"
                  required
                  value={editProgram}
                  onChange={(e) => setEditProgram(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Assigned Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                >
                  <option value="admin">Administrator</option>
                  <option value="super_admin">Super Administrator</option>
                  <option value="student">Revoke Admin (Demote to Student)</option>
                </select>
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'delete'
            ? 'Remove Administrator Account'
            : confirmState?.admin.isActive === false
              ? 'Activate Administrator'
              : 'Deactivate Administrator'
        }
        message={
          confirmState?.type === 'delete'
            ? `Are you sure you want to delete administrator access for ${confirmState.admin.fullName} (${confirmState.admin.email})? Historical audit logs will remain immutable.`
            : confirmState?.admin.isActive === false
              ? `Restore administrative portal access for ${confirmState?.admin.fullName}?`
              : `Deactivate ${confirmState?.admin.fullName}? All active admin sessions will be signed out immediately.`
        }
        confirmLabel={
          confirmState?.type === 'delete'
            ? 'Delete Administrator'
            : confirmState?.admin.isActive === false
              ? 'Activate Admin'
              : 'Deactivate Admin'
        }
        tone={
          confirmState?.type === 'delete'
            ? 'danger'
            : confirmState?.admin.isActive === false
              ? 'primary'
              : 'warning'
        }
        loading={confirmLoading}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
