import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArchiveX,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  GraduationCap,
  KeyRound,
  PauseCircle,
  PencilLine,
  PlayCircle,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  ShieldPlus,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { StatusLabel } from '../components/StatusBadge';
import { UserAvatar } from '../components/UserAvatar';
import { formatDateTime, formatErrorMessage, formatShortDate } from '../lib/format';
import { toMillis } from '../lib/format';
import {
  fetchStudentDetailByAdmin,
  removeStudentByAdmin,
  resetStudentPasswordByAdmin,
  restoreStudentByAdmin,
  setStudentAdminRole,
  setStudentStatusByAdmin,
  updateStudentByAdmin,
} from '../lib/ucmsService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  SEMESTER_OPTIONS,
  type AccountStatus,
  type ComplaintRecord,
  type UserProfile,
  type UserRole,
} from '../types/ucms';

interface AdminStudentsPageProps {
  users: UserProfile[];
  complaints: ComplaintRecord[];
  isSessionAuth: boolean;
  isSuperAdmin: boolean;
  currentAdminUid: string;
  adminProfile: UserProfile;
  onDataRefresh?: () => void;
}

type DirectoryTab = 'all' | 'active' | 'suspended' | 'removed';
type SortOption =
  | 'date_desc'
  | 'date_asc'
  | 'name_asc'
  | 'name_desc'
  | 'student_id_asc'
  | 'status';

function getStudentStatus(u: UserProfile): AccountStatus {
  if (u.accountStatus === 'removed' || Boolean(u.deletedAt) || Boolean(u.removedAt)) {
    return 'removed';
  }
  if (u.accountStatus === 'suspended' || u.isActive === false) {
    return 'suspended';
  }
  return 'active';
}

function AccountStatusBadge({ status }: { status: AccountStatus }) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857] whitespace-nowrap">
        <UserCheck className="w-3.5 h-3.5 shrink-0" />
        Active
      </span>
    );
  }
  if (status === 'suspended') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-xs font-semibold text-[#C2410C] whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        Suspended
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
      <UserX className="w-3.5 h-3.5 shrink-0" />
      Removed
    </span>
  );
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

export function AdminStudentsPage({
  users,
  complaints,
  isSessionAuth,
  isSuperAdmin,
  currentAdminUid,
  adminProfile,
  onDataRefresh,
}: AdminStudentsPageProps) {
  const [activeTab, setActiveTab] = useState<DirectoryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [semesterFilter, setSemesterFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'admin'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [roleBusyUid, setRoleBusyUid] = useState<string | null>(null);

  // View Student Details Modal
  const [detailTarget, setDetailTarget] = useState<UserProfile | null>(null);
  const [detailComplaints, setDetailComplaints] = useState<ComplaintRecord[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Edit Student Modal
  const [editTarget, setEditTarget] = useState<UserProfile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editProgram, setEditProgram] = useState('');
  const [editSemester, setEditSemester] = useState('1st Semester');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editModalError, setEditModalError] = useState<string | null>(null);

  // Reset Password Modal
  const [pwdTarget, setPwdTarget] = useState<UserProfile | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [confirmTempPassword, setConfirmTempPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdModalError, setPwdModalError] = useState<string | null>(null);

  // Lifecycle Action Modal (Remove / Suspend / Activate / Restore)
  const [lifecycleModal, setLifecycleModal] = useState<{
    action: 'remove' | 'suspend' | 'activate' | 'restore';
    student: UserProfile;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [lifecycleLoading, setLifecycleLoading] = useState(false);

  const studentUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'student' ||
          (u.role === 'admin' &&
            u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL &&
            u.uid !== currentAdminUid),
      ),
    [users, currentAdminUid],
  );

  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    for (const u of studentUsers) {
      if (u.department) set.add(u.department);
    }
    return Array.from(set).sort();
  }, [studentUsers]);

  const semestersList = useMemo(() => {
    const set = new Set<string>(SEMESTER_OPTIONS);
    for (const u of studentUsers) {
      if (u.semester) set.add(u.semester);
    }
    return Array.from(set);
  }, [studentUsers]);

  const complaintCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of studentUsers) {
      if (typeof u.complaintCount === 'number') {
        map.set(u.uid, u.complaintCount);
      }
    }
    for (const c of complaints) {
      if (!map.has(c.studentUid)) {
        map.set(c.studentUid, (map.get(c.studentUid) || 0) + 1);
      }
    }
    return map;
  }, [studentUsers, complaints]);

  const summary = useMemo(() => {
    let active = 0;
    let suspended = 0;
    let removed = 0;
    let promotedAdmins = 0;
    for (const u of studentUsers) {
      const st = getStudentStatus(u);
      if (st === 'active') active++;
      else if (st === 'suspended') suspended++;
      else removed++;
      if (u.role === 'admin' && st !== 'removed') {
        promotedAdmins++;
      }
    }
    return {
      totalPortal: active + suspended,
      active,
      suspended,
      removed,
      promotedAdmins,
    };
  }, [studentUsers]);

  const filteredAndSortedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = studentUsers.filter((u) => {
      const status = getStudentStatus(u);
      if (activeTab === 'all' && status === 'removed') return false;
      if (activeTab === 'active' && status !== 'active') return false;
      if (activeTab === 'suspended' && status !== 'suspended') return false;
      if (activeTab === 'removed' && status !== 'removed') return false;

      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (deptFilter !== 'All' && u.department !== deptFilter) return false;
      if (semesterFilter !== 'All' && (u.semester || '1st Semester') !== semesterFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.studentId.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return toMillis(a.createdAt) - toMillis(b.createdAt);
        case 'date_desc':
          return toMillis(b.createdAt) - toMillis(a.createdAt);
        case 'name_asc':
          return a.fullName.localeCompare(b.fullName);
        case 'name_desc':
          return b.fullName.localeCompare(a.fullName);
        case 'student_id_asc':
          return (a.studentId || '').localeCompare(b.studentId || '');
        case 'status':
          return getStudentStatus(a).localeCompare(getStudentStatus(b));
        default:
          return 0;
      }
    });
    return sorted;
  }, [studentUsers, activeTab, roleFilter, searchQuery, deptFilter, semesterFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, roleFilter, searchQuery, deptFilter, semesterFilter, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedStudents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSortedStudents.slice(start, start + pageSize);
  }, [filteredAndSortedStudents, safePage, pageSize]);

  const openStudentDetails = async (student: UserProfile) => {
    setDetailTarget(student);
    setDetailComplaints(complaints.filter((c) => c.studentUid === student.uid));
    if (!isSessionAuth) return;
    setLoadingDetail(true);
    try {
      const data = await fetchStudentDetailByAdmin(student.uid);
      setDetailTarget(data.student);
      setDetailComplaints(data.complaints);
    } catch {
      // Fallback to cached records
    } finally {
      setLoadingDetail(false);
    }
  };

  const openEditModal = (student: UserProfile) => {
    setEditTarget(student);
    setEditFullName(student.fullName);
    setEditEmail(student.email);
    setEditStudentId(student.studentId);
    setEditDepartment(student.department);
    setEditProgram(student.program);
    setEditSemester(student.semester || '1st Semester');
    setEditPhone(student.phone || '');
    setEditModalError(null);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditModalError(null);
    setActionNotice(null);
    setActionError(null);
    setSavingEdit(true);
    try {
      await updateStudentByAdmin(editTarget.uid, {
        fullName: editFullName.trim(),
        email: editEmail.trim(),
        studentId: editStudentId.trim(),
        department: editDepartment.trim(),
        program: editProgram.trim(),
        semester: editSemester.trim(),
        phone: editPhone.trim(),
      });
      setEditTarget(null);
      setActionNotice(`Updated student profile for ${editFullName.trim()} and logged to audit trail.`);
      onDataRefresh?.();
    } catch (err) {
      setEditModalError(formatErrorMessage(err, 'Unable to save student changes.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const openResetPwdModal = (student: UserProfile) => {
    setPwdTarget(student);
    setTempPassword('');
    setConfirmTempPassword('');
    setPwdModalError(null);
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwdTarget) return;
    setPwdModalError(null);
    setActionNotice(null);
    setActionError(null);

    if (tempPassword.length < 8) {
      setPwdModalError('Temporary password must be at least 8 characters long.');
      return;
    }
    if (tempPassword !== confirmTempPassword) {
      setPwdModalError('Temporary password and confirmation do not match.');
      return;
    }

    setSavingPwd(true);
    try {
      await resetStudentPasswordByAdmin(pwdTarget.uid, tempPassword);
      setTempPassword('');
      setConfirmTempPassword('');
      const name = pwdTarget.fullName;
      setPwdTarget(null);
      setActionNotice(`Password reset securely for ${name}. Existing login sessions invalidated.`);
      onDataRefresh?.();
    } catch (err) {
      setPwdModalError(formatErrorMessage(err, 'Unable to reset password.'));
    } finally {
      setSavingPwd(false);
    }
  };

  const openLifecycleModal = (
    action: 'remove' | 'suspend' | 'activate' | 'restore',
    student: UserProfile,
  ) => {
    setActionReason('');
    setActionError(null);
    setLifecycleModal({ action, student });
  };

  const handleLifecycleConfirm = async () => {
    if (!lifecycleModal) return;
    setActionError(null);
    setActionNotice(null);
    setLifecycleLoading(true);
    try {
      const { action, student } = lifecycleModal;
      const trimmedReason = actionReason.trim();
      if (action === 'remove') {
        const res = await removeStudentByAdmin(student.uid, trimmedReason);
        setActionNotice(
          res.message ||
            `Student account ${student.fullName} removed from active portal access. Complaints and audit history preserved.`,
        );
      } else if (action === 'suspend') {
        const res = await setStudentStatusByAdmin(student.uid, false, trimmedReason);
        setActionNotice(
          res.message ||
            `${student.fullName} (${student.studentId}) has been suspended and active sessions revoked.`,
        );
      } else if (action === 'activate') {
        const res = await setStudentStatusByAdmin(student.uid, true, trimmedReason);
        setActionNotice(
          res.message || `${student.fullName} (${student.studentId}) has been activated.`,
        );
      } else {
        const res = await restoreStudentByAdmin(student.uid, trimmedReason);
        setActionNotice(
          res.message ||
            `Student account ${student.fullName} has been restored to Active status.`,
        );
      }
      setLifecycleModal(null);
      onDataRefresh?.();
    } catch (err) {
      setActionError(formatErrorMessage(err, 'Student account operation failed.'));
      setLifecycleModal(null);
    } finally {
      setLifecycleLoading(false);
    }
  };

  const handleToggleAdminRole = async (target: UserProfile, grantAdmin: boolean) => {
    if (!isSuperAdmin) return;
    setActionError(null);
    setActionNotice(null);
    setRoleBusyUid(target.uid);
    try {
      const res = await setStudentAdminRole(target, grantAdmin, {
        actorProfile: adminProfile,
        isSuperAdmin,
      });
      setActionNotice(
        res.message ||
          (grantAdmin
            ? `${target.fullName} has been promoted to Admin.`
            : `Admin role removed for ${target.fullName}.`),
      );
      if (detailTarget && detailTarget.uid === target.uid) {
        setDetailTarget({ ...detailTarget, role: grantAdmin ? 'admin' : 'student' });
      }
      onDataRefresh?.();
    } catch (err) {
      setActionError(
        formatErrorMessage(
          err,
          grantAdmin
            ? 'Unable to promote student to Admin.'
            : 'Unable to remove Admin role from user.',
        ),
      );
    } finally {
      setRoleBusyUid(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#0F172A] to-[#1E293B] shadow-md shadow-[#0F172A]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Active Portal Students</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {summary.totalPortal}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#0B4F32] to-[#064E3B] shadow-md shadow-[#0B4F32]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Active Accounts</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {summary.active}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#D97706] to-[#B45309] shadow-md shadow-[#D97706]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Suspended Accounts</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {summary.suspended}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <PauseCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br from-[#B91C1C] to-[#991B1B] shadow-md shadow-[#B91C1C]/15 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-white/85">Removed Students</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
              {summary.removed}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ArchiveX className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs + Search & Multi-Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Student Directory &amp; Role Management
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {activeTab === 'removed'
                ? `Viewing ${filteredAndSortedStudents.length} removed student records (complaint & audit history preserved)`
                : `Showing ${filteredAndSortedStudents.length} of ${summary.totalPortal} registered accounts (${summary.promotedAdmins} promoted to Admin)`}
            </p>
          </div>

          {/* Account Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl self-start lg:self-auto">
            {(
              [
                { id: 'all', label: 'All Students', count: summary.totalPortal },
                { id: 'active', label: 'Active', count: summary.active },
                { id: 'suspended', label: 'Suspended', count: summary.suspended },
                { id: 'removed', label: 'Removed', count: summary.removed },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[34px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? tab.id === 'removed'
                        ? 'bg-[#FEF2F2] text-[#B91C1C] shadow-xs border border-[#FECACA]'
                        : tab.id === 'suspended'
                          ? 'bg-[#FFF7ED] text-[#C2410C] shadow-xs border border-[#FED7AA]'
                          : 'bg-white text-[#0B4F32] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 sm:gap-3">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, email, or Student ID..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            />
          </div>

          <select
            aria-label="Filter by Role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | 'student' | 'admin')}
            className="min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          >
            <option value="all">All Roles</option>
            <option value="student">Role: Student</option>
            <option value="admin">Role: Admin ({summary.promotedAdmins})</option>
          </select>

          <select
            aria-label="Filter by Department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          >
            <option value="All">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Semester"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          >
            <option value="All">All Semesters</option>
            {semestersList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Sort students"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full min-h-[40px] pl-8 pr-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            >
              <option value="date_desc">Registered: Newest First</option>
              <option value="date_asc">Registered: Oldest First</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="name_desc">Name: Z to A</option>
              <option value="student_id_asc">Student ID (A–Z)</option>
              <option value="status">Account Status</option>
            </select>
          </div>
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 rounded-lg hover:bg-[#D1FAE5] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words flex items-center justify-between gap-2"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 rounded-lg hover:bg-[#FEE2E2] cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Students Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        {filteredAndSortedStudents.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            {activeTab === 'removed'
              ? 'No removed student accounts found.'
              : 'No matching student records found for the current filters.'}
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-[#F1F5F9]">
              {paginatedStudents.map((u) => {
                const status = getStudentStatus(u);
                const isRemoved = status === 'removed';
                const isSuspended = status === 'suspended';
                const isPromotedAdmin = u.role === 'admin';
                const isRoleBusy = roleBusyUid === u.uid;
                const canChangeRole =
                  isSuperAdmin &&
                  !isRemoved &&
                  u.uid !== currentAdminUid &&
                  u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL &&
                  u.role !== 'super_admin';

                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar name={u.fullName} avatarUrl={u.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0F172A] break-words">
                            {u.fullName}
                          </div>
                          <div className="text-xs font-mono font-semibold text-[#0B4F32]">
                            {u.studentId || '—'} &middot;{' '}
                            <span className="text-[#64748B] font-normal tabular-nums">
                              {complaintCountByUid.get(u.uid) || 0} complaints
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <RoleBadge role={u.role} />
                        <AccountStatusBadge status={status} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#475569]">
                      <div className="break-all">
                        <span className="text-[#64748B]">Email: </span>
                        {u.email}
                      </div>
                      <div>
                        <span className="text-[#64748B]">Dept: </span>
                        <span className="font-medium text-[#0F172A]">{u.department || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Semester: </span>
                        {u.semester || '1st Semester'}
                      </div>
                      <div className="tabular-nums">
                        <span className="text-[#64748B]">Registered: </span>
                        {formatShortDate(u.createdAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {canChangeRole && !isPromotedAdmin && status === 'active' && (
                        <button
                          type="button"
                          disabled={isRoleBusy}
                          onClick={() => void handleToggleAdminRole(u, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <ShieldPlus className="w-3.5 h-3.5" />
                          {isRoleBusy ? 'Promoting...' : 'Make Admin'}
                        </button>
                      )}

                      {canChangeRole && isPromotedAdmin && (
                        <button
                          type="button"
                          disabled={isRoleBusy}
                          onClick={() => void handleToggleAdminRole(u, false)}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          {isRoleBusy ? 'Removing...' : 'Remove Admin'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void openStudentDetails(u)}
                        className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>

                      {isSessionAuth && !isRemoved && !isPromotedAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                          >
                            <PencilLine className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => openResetPwdModal(u)}
                            className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reset PW
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openLifecycleModal(isSuspended ? 'activate' : 'suspend', u)
                            }
                            className={`inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${
                              isSuspended
                                ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                                : 'bg-[#FFF7ED] border border-[#FED7AA] text-[#C2410C] hover:bg-[#FFEDD5]'
                            }`}
                          >
                            {isSuspended ? (
                              <>
                                <PlayCircle className="w-3.5 h-3.5" />
                                Activate
                              </>
                            ) : (
                              <>
                                <PauseCircle className="w-3.5 h-3.5" />
                                Suspend
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openLifecycleModal('remove', u)}
                            className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </>
                      )}

                      {isSessionAuth && isRemoved && (
                        <button
                          type="button"
                          onClick={() => openLifecycleModal('restore', u)}
                          className="inline-flex items-center gap-1 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore Student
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
                    <th className="py-3 px-5">Student</th>
                    <th className="py-3 px-4">Student ID</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {paginatedStudents.map((u) => {
                    const status = getStudentStatus(u);
                    const isRemoved = status === 'removed';
                    const isSuspended = status === 'suspended';
                    const isPromotedAdmin = u.role === 'admin';
                    const isRoleBusy = roleBusyUid === u.uid;
                    const canChangeRole =
                      isSuperAdmin &&
                      !isRemoved &&
                      u.uid !== currentAdminUid &&
                      u.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL &&
                      u.role !== 'super_admin';

                    return (
                      <tr key={u.uid} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <UserAvatar name={u.fullName} avatarUrl={u.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A] truncate max-w-[165px]">
                                {u.fullName}
                              </div>
                              <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                                {u.semester || '1st Semester'} &middot;{' '}
                                {complaintCountByUid.get(u.uid) || 0} complaints
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B4F32] whitespace-nowrap">
                          {u.studentId || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#475569] max-w-[190px] truncate">
                          {u.email}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#0F172A] max-w-[155px] truncate">
                          {u.department || '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <RoleBadge role={u.role} />
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <AccountStatusBadge status={status} />
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatShortDate(u.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canChangeRole && !isPromotedAdmin && status === 'active' && (
                              <button
                                type="button"
                                disabled={isRoleBusy}
                                onClick={() => void handleToggleAdminRole(u, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                                title="Promote this existing student to Admin in one click"
                              >
                                <ShieldPlus className="w-3.5 h-3.5" />
                                {isRoleBusy ? 'Promoting...' : 'Make Admin'}
                              </button>
                            )}

                            {canChangeRole && isPromotedAdmin && (
                              <button
                                type="button"
                                disabled={isRoleBusy}
                                onClick={() => void handleToggleAdminRole(u, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                                title="Revoke Admin permissions and change role back to Student"
                              >
                                <ShieldOff className="w-3.5 h-3.5" />
                                {isRoleBusy ? 'Removing...' : 'Remove Admin'}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void openStudentDetails(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] cursor-pointer"
                              title="View full student profile & complaint history"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>

                            {isSessionAuth && !isRemoved && !isPromotedAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                                  title="Edit student profile"
                                >
                                  <PencilLine className="w-3.5 h-3.5" />
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openResetPwdModal(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] cursor-pointer"
                                  title="Reset student password"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  Reset PW
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    openLifecycleModal(isSuspended ? 'activate' : 'suspend', u)
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                    isSuspended
                                      ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                                      : 'bg-[#FFF7ED] border border-[#FED7AA] text-[#C2410C] hover:bg-[#FFEDD5]'
                                  }`}
                                  title={
                                    isSuspended
                                      ? 'Activate suspended student account'
                                      : 'Suspend student account'
                                  }
                                >
                                  {isSuspended ? (
                                    <>
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      Activate
                                    </>
                                  ) : (
                                    <>
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      Suspend
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openLifecycleModal('remove', u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] cursor-pointer"
                                  title="Remove student from portal (soft delete)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </>
                            )}

                            {isSessionAuth && isRemoved && (
                              <button
                                type="button"
                                onClick={() => openLifecycleModal('restore', u)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] cursor-pointer"
                                title="Restore removed student account"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore Student
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#475569]">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span>
                  Showing {(safePage - 1) * pageSize + 1}&ndash;
                  {Math.min(safePage * pageSize, filteredAndSortedStudents.length)} of{' '}
                  {filteredAndSortedStudents.length}
                </span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="min-h-[34px] px-2.5 py-1 bg-white border border-[#E2E8F0] rounded-lg text-xs"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 min-h-[38px] rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold disabled:opacity-45 hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="px-2.5 font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 min-h-[38px] rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold disabled:opacity-45 hover:bg-[#ECFDF5] hover:text-[#0B4F32] cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal 1: Student Details & Complaint History */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5 kust-enter">
            <div className="flex items-start justify-between gap-3 sm:gap-4 pb-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                <UserAvatar
                  name={detailTarget.fullName}
                  avatarUrl={detailTarget.avatarUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A] break-words">
                      {detailTarget.fullName}
                    </h3>
                    <RoleBadge role={detailTarget.role} />
                    <AccountStatusBadge status={getStudentStatus(detailTarget)} />
                  </div>
                  <p className="text-xs text-[#64748B] break-all mt-0.5">{detailTarget.email}</p>
                  <p className="text-xs font-mono text-[#0B4F32] mt-0.5">
                    {detailTarget.studentId} &middot; Registered{' '}
                    {formatShortDate(detailTarget.createdAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(getStudentStatus(detailTarget) === 'removed' ||
              getStudentStatus(detailTarget) === 'suspended') && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1 break-words ${
                  getStudentStatus(detailTarget) === 'removed'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412]'
                }`}
              >
                <div className="font-semibold">
                  {getStudentStatus(detailTarget) === 'removed'
                    ? `Removed on ${formatDateTime(detailTarget.removedAt || detailTarget.deletedAt)}`
                    : 'Account Currently Suspended'}
                </div>
                {detailTarget.statusReason && (
                  <div>Reason: {detailTarget.statusReason}</div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Department</div>
                <div className="font-semibold text-[#0F172A] mt-0.5 break-words">{detailTarget.department}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Degree Program</div>
                <div className="font-semibold text-[#0F172A] mt-0.5 break-words">{detailTarget.program}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Semester</div>
                <div className="font-semibold text-[#0B4F32] mt-0.5">
                  {detailTarget.semester || '1st Semester'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Phone</div>
                <div className="font-semibold text-[#0F172A] mt-0.5 break-all">
                  {detailTarget.phone || 'Not provided'}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-[#0F172A]">
                  Preserved Complaint History ({detailComplaints.length})
                </h4>
                {loadingDetail && <span className="text-xs text-[#64748B]">Refreshing...</span>}
              </div>

              {detailComplaints.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                  This student has not submitted any complaints yet.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {detailComplaints.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0B4F32]">{c.trackingId}</span>
                          <span className="text-[#64748B]">&middot; {c.category}</span>
                        </div>
                        <div className="text-xs font-semibold text-[#0F172A] break-words sm:truncate mt-0.5">
                          {c.title}
                        </div>
                        <div className="text-[11px] text-[#64748B] font-mono tabular-nums mt-0.5">
                          {formatDateTime(c.createdAt)}
                        </div>
                      </div>
                      <StatusLabel status={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Edit Student Profile */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Edit Student Profile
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

            {editModalError && (
              <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                {editModalError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    Student ID
                  </label>
                  <input
                    type="text"
                    required
                    value={editStudentId}
                    onChange={(e) => setEditStudentId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    Degree Program
                  </label>
                  <input
                    type="text"
                    required
                    value={editProgram}
                    onChange={(e) => setEditProgram(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Semester
                  </label>
                  <select
                    value={editSemester}
                    onChange={(e) => setEditSemester(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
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
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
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
                  {savingEdit ? 'Saving...' : 'Save Student Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Secure Admin Password Reset */}
      {pwdTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Reset Student Password
                </h3>
                <p className="text-xs text-[#64748B] truncate">
                  {pwdTarget.fullName} ({pwdTarget.studentId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwdTarget(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pwdModalError && (
              <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                {pwdModalError}
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  New Temporary Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Enter temporary password"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Confirm Temporary Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmTempPassword}
                  onChange={(e) => setConfirmTempPassword(e.target.value)}
                  placeholder="Re-enter temporary password"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
              <p className="text-[11px] text-[#64748B]">
                Password will be stored using secure bcrypt hashing and all active sessions for
                this student will be invalidated immediately.
              </p>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPwdTarget(null)}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {savingPwd ? 'Resetting...' : 'Set New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Lifecycle Confirmation Modal (Remove / Suspend / Activate / Restore) */}
      {lifecycleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifecycle-modal-title"
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    lifecycleModal.action === 'remove'
                      ? 'bg-[#FEF2F2] text-[#B91C1C]'
                      : lifecycleModal.action === 'suspend'
                        ? 'bg-[#FFF7ED] text-[#C2410C]'
                        : 'bg-[#ECFDF5] text-[#047857]'
                  }`}
                >
                  {lifecycleModal.action === 'restore' || lifecycleModal.action === 'activate' ? (
                    <RotateCcw className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>
                <h3
                  id="lifecycle-modal-title"
                  className="font-display text-base font-bold text-[#0F172A]"
                >
                  {lifecycleModal.action === 'remove'
                    ? 'Remove Student Account?'
                    : lifecycleModal.action === 'suspend'
                      ? 'Suspend Student Account?'
                      : lifecycleModal.action === 'activate'
                        ? 'Activate Student Account?'
                        : 'Restore Student Account?'}
                </h3>
              </div>
              <button
                type="button"
                disabled={lifecycleLoading}
                onClick={() => setLifecycleModal(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              {lifecycleModal.action === 'remove'
                ? 'Are you sure you want to remove this student from the KUST Complaint Management Portal? Their active sessions will be revoked immediately while preserving all complaints and audit logs.'
                : lifecycleModal.action === 'suspend'
                  ? 'Suspending this account will immediately revoke active login sessions and prevent sign-in until reactivated. Existing complaints remain intact.'
                  : lifecycleModal.action === 'activate'
                    ? 'Activating this account will restore portal sign-in access while preserving all existing complaint history.'
                    : 'Restoring this account will change its status back to Active so the student can log in again. Old login sessions will remain revoked.'}
            </p>

            {/* Student Identity Card */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[#64748B]">Full Name</div>
                <div className="font-semibold text-[#0F172A] mt-0.5 break-words">
                  {lifecycleModal.student.fullName}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Student ID</div>
                <div className="font-mono font-semibold text-[#0B4F32] mt-0.5">
                  {lifecycleModal.student.studentId}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Email Address</div>
                <div className="font-medium text-[#0F172A] mt-0.5 break-all">
                  {lifecycleModal.student.email}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Department</div>
                <div className="font-medium text-[#0F172A] mt-0.5 break-words">
                  {lifecycleModal.student.department}
                </div>
              </div>
            </div>

            {/* Optional Audit Reason */}
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Administrative Reason (optional, recorded in audit log)
              </label>
              <input
                type="text"
                maxLength={250}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder={
                  lifecycleModal.action === 'remove'
                    ? 'e.g. Graduated / transferred / administrative removal'
                    : lifecycleModal.action === 'suspend'
                      ? 'e.g. Temporary disciplinary hold'
                      : 'e.g. Verified clearance by student affairs'
                }
                className="w-full min-h-[40px] px-3.5 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={lifecycleLoading}
                onClick={() => setLifecycleModal(null)}
                className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={lifecycleLoading}
                onClick={() => void handleLifecycleConfirm()}
                className={`w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-white rounded-xl shadow-sm disabled:opacity-60 cursor-pointer ${
                  lifecycleModal.action === 'remove'
                    ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                    : lifecycleModal.action === 'suspend'
                      ? 'bg-[#C2410C] hover:bg-[#9A3412]'
                      : 'bg-[#0B4F32] hover:bg-[#064E3B]'
                }`}
              >
                {lifecycleLoading
                  ? 'Processing...'
                  : lifecycleModal.action === 'remove'
                    ? 'Confirm Removal'
                    : lifecycleModal.action === 'suspend'
                      ? 'Confirm Suspension'
                      : lifecycleModal.action === 'activate'
                        ? 'Activate Account'
                        : 'Restore Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
