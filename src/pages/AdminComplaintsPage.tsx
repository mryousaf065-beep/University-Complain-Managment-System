import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  History,
  Lock,
  PencilLine,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ComplaintDeleteModal } from '../components/ComplaintDeleteModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import {
  deleteComplaintByAdmin,
  fetchDeletedComplaintsBySuperAdmin,
  permanentlyDeleteComplaintBySuperAdmin,
  restoreComplaintBySuperAdmin,
  subscribeToComplaintUpdates,
  updateAdminSettings,
  updateComplaintByAdmin,
} from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  type AppView,
  type ComplaintCategory,
  type ComplaintPriority,
  type ComplaintRecord,
  type ComplaintStatus,
  type ComplaintUpdateRecord,
  type DepartmentRecord,
  type UserProfile,
} from '../types/ucms';

interface AdminComplaintsPageProps {
  complaints: ComplaintRecord[];
  departments: DepartmentRecord[];
  adminProfile: UserProfile;
  initialComplaintId: string | null;
  isSessionAuth: boolean;
  isSuperAdmin: boolean;
  allowAdminComplaintDelete: boolean;
  onAdminDeletePermissionChanged?: (enabled: boolean) => void;
  onNavigate?: (view: AppView) => void;
  externalSearch?: string;
  onDataRefresh?: () => void;
}

export function AdminComplaintsPage({
  complaints,
  departments,
  adminProfile,
  initialComplaintId,
  isSessionAuth,
  isSuperAdmin,
  allowAdminComplaintDelete,
  onAdminDeletePermissionChanged,
  onNavigate,
  externalSearch = '',
  onDataRefresh,
}: AdminComplaintsPageProps) {
  const canDeleteComplaint = isSuperAdmin || allowAdminComplaintDelete;

  const [activeTab, setActiveTab] = useState<'active' | 'deleted'>('active');
  const [searchQuery, setSearchQuery] = useState(externalSearch);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | ComplaintPriority>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(initialComplaintId);

  const [editingDetails, setEditingDetails] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<ComplaintCategory>('Academic Issues');

  const [editStatus, setEditStatus] = useState<ComplaintStatus>('Submitted');
  const [editPriority, setEditPriority] = useState<ComplaintPriority>('Medium');
  const [editDeptId, setEditDeptId] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [updates, setUpdates] = useState<ComplaintUpdateRecord[]>([]);

  // Global page-level toast/banner for delete / restore / permission updates
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Soft-delete modal state
  const [deleteTarget, setDeleteTarget] = useState<ComplaintRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Super Admin deleted archive state
  const [deletedComplaints, setDeletedComplaints] = useState<ComplaintRecord[]>([]);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<ComplaintRecord | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<ComplaintRecord | null>(null);
  const [purging, setPurging] = useState(false);

  // Super Admin toggle for Admin delete permission
  const [togglingPermission, setTogglingPermission] = useState(false);

  const inspectorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSearchQuery(externalSearch);
  }, [externalSearch]);

  const loadDeletedComplaints = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoadingDeleted(true);
    try {
      const rows = await fetchDeletedComplaintsBySuperAdmin();
      setDeletedComplaints(rows);
    } catch (err) {
      setBannerError(formatErrorMessage(err, 'Unable to load archived complaints.'));
    } finally {
      setLoadingDeleted(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadDeletedComplaints();
    }
  }, [isSuperAdmin, loadDeletedComplaints]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (priorityFilter !== 'All' && c.priority !== priorityFilter) return false;
      if (q) {
        return (
          c.trackingId.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.studentName.toLowerCase().includes(q) ||
          c.studentEmail.toLowerCase().includes(q) ||
          c.studentIdNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [complaints, searchQuery, categoryFilter, priorityFilter, statusFilter]);

  const filteredDeleted = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return deletedComplaints;
    return deletedComplaints.filter(
      (c) =>
        c.trackingId.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.studentName.toLowerCase().includes(q) ||
        c.studentEmail.toLowerCase().includes(q) ||
        (c.deletedByName || '').toLowerCase().includes(q),
    );
  }, [deletedComplaints, archiveSearch]);

  const selected = useMemo(
    () => complaints.find((c) => c.id === selectedId) || filtered[0] || null,
    [complaints, filtered, selectedId],
  );

  useEffect(() => {
    if (initialComplaintId) {
      setSelectedId(initialComplaintId);
      setActiveTab('active');
    }
  }, [initialComplaintId]);

  useEffect(() => {
    if (!selected) return;
    setEditingDetails(false);
    setEditTitle(selected.title);
    setEditDescription(selected.description);
    setEditCategory(selected.category);
    setEditStatus(selected.status);
    setEditPriority(selected.priority);
    setEditDeptId(selected.assignedDepartmentId);
    setEditRemarks(selected.adminRemarks);
    setSaveMessage(null);
    setSaveError(null);
  }, [selected?.id]);

  useEffect(() => {
    if (!selected) {
      setUpdates([]);
      return;
    }
    return subscribeToComplaintUpdates(selected.id, setUpdates);
  }, [selected?.id]);

  const applyUpdate = async (targetStatus: ComplaintStatus) => {
    if (!selected) return;
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    setEditStatus(targetStatus);

    const dept = departments.find((d) => d.id === editDeptId);
    try {
      await updateComplaintByAdmin({
        complaint: selected,
        adminProfile,
        title: editingDetails ? editTitle.trim() : selected.title,
        description: editingDetails ? editDescription.trim() : selected.description,
        category: editingDetails ? editCategory : selected.category,
        newStatus: targetStatus,
        newPriority: editPriority,
        departmentId: dept?.id || '',
        departmentName: dept?.name || '',
        adminRemarks: editRemarks,
      });
      setEditingDetails(false);
      onDataRefresh?.();
      setSaveMessage(
        `Complaint updated to "${targetStatus}", logged in audit history, and notification sent.`,
      );
    } catch (err) {
      setSaveError(formatErrorMessage(err, 'Failed to update complaint.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await applyUpdate(editStatus);
  };

  const handleToggleAdminDeletePermission = async () => {
    if (!isSuperAdmin || !isSessionAuth || togglingPermission) return;
    const nextValue = !allowAdminComplaintDelete;
    setTogglingPermission(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const updated = await updateAdminSettings({ allowAdminComplaintDelete: nextValue });
      const resolved = updated.allowAdminComplaintDelete === 'true';
      onAdminDeletePermissionChanged?.(resolved);
      onDataRefresh?.();
      setBannerNotice(
        resolved
          ? 'Complaint deletion permission has been ENABLED for standard Administrators and logged.'
          : 'Complaint deletion permission has been DISABLED for standard Administrators (Super Admin only).',
      );
    } catch (err) {
      setBannerError(formatErrorMessage(err, 'Failed to update Admin deletion permission.'));
    } finally {
      setTogglingPermission(false);
    }
  };

  const handleDeleteConfirm = async ({ reason }: { reason?: string }) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBannerError(null);
    setBannerNotice(null);
    setSaveError(null);
    try {
      const res = await deleteComplaintByAdmin(deleteTarget.id, reason || '', {
        complaint: deleteTarget,
        actorProfile: adminProfile,
        isSuperAdmin,
      });
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      if (selectedId === deletedId) {
        setSelectedId(null);
      }
      setBannerNotice(
        res.message ||
          `Complaint ${deleteTarget.trackingId} ("${deleteTarget.title}") deleted and archived.`,
      );
      onDataRefresh?.();
      if (isSuperAdmin) {
        void loadDeletedComplaints();
      }
    } catch (err) {
      setBannerError(formatErrorMessage(err, 'Unable to delete complaint.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleRestoreConfirm = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const res = await restoreComplaintBySuperAdmin(restoreTarget.id, '', {
        actorProfile: adminProfile,
        isSuperAdmin,
      });
      setRestoreTarget(null);
      setBannerNotice(
        res.message || `Complaint ${restoreTarget.trackingId} restored to active complaints.`,
      );
      onDataRefresh?.();
      await loadDeletedComplaints();
    } catch (err) {
      setBannerError(formatErrorMessage(err, 'Unable to restore complaint.'));
      setRestoreTarget(null);
    } finally {
      setRestoring(false);
    }
  };

  const handlePermanentDeleteConfirm = async ({
    confirmationTrackingId,
  }: {
    confirmationTrackingId?: string;
  }) => {
    if (!permanentDeleteTarget || !confirmationTrackingId) return;
    setPurging(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const res = await permanentlyDeleteComplaintBySuperAdmin(
        permanentDeleteTarget.id,
        confirmationTrackingId,
        {
          actorProfile: adminProfile,
          isSuperAdmin,
        },
      );
      setPermanentDeleteTarget(null);
      setBannerNotice(
        res.message || `Complaint ${permanentDeleteTarget.trackingId} permanently removed.`,
      );
      onDataRefresh?.();
      await loadDeletedComplaints();
    } catch (err) {
      setBannerError(formatErrorMessage(err, 'Unable to permanently delete complaint.'));
      setPermanentDeleteTarget(null);
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Super Admin & Admin Governance & Deletion Control Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'active'
                ? 'bg-[#0B4F32] text-white shadow-xs'
                : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Active Complaints
            <span
              className={`font-mono tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                activeTab === 'active' ? 'bg-white/20 text-white' : 'bg-white text-[#0B4F32]'
              }`}
            >
              {complaints.length}
            </span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('deleted');
                void loadDeletedComplaints();
              }}
              className={`inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'deleted'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              Deleted Archive
              <span
                className={`font-mono tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                  activeTab === 'deleted' ? 'bg-white/20 text-white' : 'bg-white text-[#B91C1C]'
                }`}
              >
                {deletedComplaints.length}
              </span>
            </button>
          )}

          {isSuperAdmin && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('admin-audit-logs')}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              Deletion Audit Logs
            </button>
          )}
        </div>

        {isSuperAdmin && isSessionAuth ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-xs min-w-0">
                <div className="font-semibold text-[#0F172A]">
                  Admin Complaint Deletion Permission
                </div>
                <div className="text-[11px] text-[#64748B]">
                  {allowAdminComplaintDelete
                    ? 'Standard Admins and Super Admins can delete any complaint.'
                    : 'Restricted: Only Super Admins can delete complaints.'}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowAdminComplaintDelete}
              disabled={togglingPermission}
              onClick={() => void handleToggleAdminDeletePermission()}
              className={`inline-flex items-center justify-center gap-2 px-3.5 min-h-[38px] rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                allowAdminComplaintDelete
                  ? 'bg-[#0B4F32] hover:bg-[#064E3B] text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  allowAdminComplaintDelete ? 'bg-[#34D399]' : 'bg-[#94A3B8]'
                }`}
              />
              {togglingPermission
                ? 'Saving...'
                : allowAdminComplaintDelete
                  ? 'Enabled for Admins'
                  : 'Disabled for Admins'}
            </button>
          </div>
        ) : (
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              canDeleteComplaint
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#064E3B]'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
            }`}
          >
            {canDeleteComplaint ? (
              <>
                <ShieldCheck className="w-4 h-4 text-[#0B4F32] shrink-0" />
                <span>
                  {isSuperAdmin
                    ? 'Super Admin Full Deletion & Recovery Access'
                    : 'Complaint Deletion Authorized'}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-[#64748B] shrink-0" />
                <span>Complaint Deletion Restricted to Super Admin</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Confirmation / Error Notification Banner */}
      {bannerNotice && (
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs sm:text-sm font-medium text-[#064E3B] flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
            <span className="break-words">{bannerNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            aria-label="Dismiss notification"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#0B4F32] hover:bg-[#D1FAE5] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {bannerError && (
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] text-xs sm:text-sm font-medium text-[#B91C1C] flex items-center justify-between gap-3 shadow-xs">
          <span className="break-words">{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Dismiss error"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#B91C1C] hover:bg-[#FEE2E2] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* DELETED ARCHIVE VIEW (SUPER ADMIN ONLY) */}
      {activeTab === 'deleted' && isSuperAdmin ? (
        <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                Deleted Complaints Recovery Archive
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Soft-deleted complaints are safely archived here. Restore accidentally deleted cases or permanently purge them with explicit Super Admin confirmation.
              </p>
            </div>
            <div className="relative sm:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
                placeholder="Search ID, student, title, deleted by..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              />
            </div>
          </div>

          {loadingDeleted ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 bg-[#F1F5F9] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filteredDeleted.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] flex items-center justify-center">
                <Archive className="w-6 h-6" />
              </div>
              <p className="font-display text-sm font-bold text-[#0F172A]">
                No archived or deleted complaints
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Deleted complaints will appear here for Super Admin recovery or authorized permanent purge.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="lg:hidden divide-y divide-[#F1F5F9]">
                {filteredDeleted.map((c) => (
                  <div key={c.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#B91C1C]">
                        {c.trackingId}
                      </span>
                      <StatusLabel status={c.status} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A] break-words">
                        {c.title}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        Student: <span className="font-semibold text-[#0F172A]">{c.studentName}</span> ({c.studentIdNumber || c.studentEmail})
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FEF2F2]/70 border border-[#FECACA] text-xs space-y-1">
                      <div className="text-[#991B1B]">
                        Deleted by <span className="font-semibold">{c.deletedByName || c.deletedBy || 'Admin'}</span>{' '}
                        {c.deletedByRole && (
                          <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-white text-[#B91C1C]">
                            {c.deletedByRole}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {formatDateTime(c.deletedAt)}
                      </div>
                      {c.deleteReason && (
                        <div className="text-[#475569] break-words">Reason: {c.deleteReason}</div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(c)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Complaint
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentDeleteTarget(c)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Permanent Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                      <th className="py-3 px-6">Complaint ID</th>
                      <th className="py-3 px-4">Title &amp; Category</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Deleted By &amp; Date</th>
                      <th className="py-3 px-4">Original Status</th>
                      <th className="py-3 px-6 text-right">Recovery Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-sm">
                    {filteredDeleted.map((c) => (
                      <tr key={c.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 px-6 font-mono text-xs font-bold text-[#B91C1C] whitespace-nowrap">
                          {c.trackingId}
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-xs font-semibold text-[#0F172A] truncate">
                            {c.title}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {c.category}
                            {c.deleteReason ? ` · Reason: ${c.deleteReason}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-xs font-semibold text-[#0F172A]">{c.studentName}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {c.studentIdNumber || c.studentEmail}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                            <span>{c.deletedByName || c.deletedBy || 'Administrator'}</span>
                            {c.deletedByRole && (
                              <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                                {c.deletedByRole}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#64748B]">
                            {formatDateTime(c.deletedAt)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setRestoreTarget(c)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => setPermanentDeleteTarget(c)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Permanent Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          {/* Search & Filters */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 sm:gap-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
              {(['All', ...COMPLAINT_STATUSES] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 sm:px-3 min-h-[34px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-[#0B4F32] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              >
                <option value="All">All Categories</option>
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'All' | ComplaintPriority)}
                className="min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              >
                <option value="All">All Priorities</option>
                {COMPLAINT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <div className="relative sm:w-60">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, title, or student..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                />
              </div>
            </div>
          </div>

          {/* Master-Detail Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Complaint List */}
            <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] flex items-center justify-between">
                <span>Matching Complaints</span>
                <span className="font-mono tabular-nums px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#0B4F32]">
                  {filtered.length}
                </span>
              </div>
              {filtered.length === 0 ? (
                <div className="p-8 text-center">
                  <div className="w-11 h-11 mx-auto mb-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-medium text-[#64748B]">
                    No complaints match your active filters.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9] max-h-96 lg:max-h-[720px] overflow-y-auto">
                  {filtered.map((c) => {
                    const isSelected = selected?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 sm:p-4 transition-colors flex items-start justify-between gap-2.5 ${
                          isSelected ? 'bg-[#ECFDF5]/70' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(c.id);
                            if (window.innerWidth < 1024) {
                              window.requestAnimationFrame(() => {
                                inspectorRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                              });
                            }
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <span className="font-mono text-xs font-bold text-[#0B4F32]">
                              {c.trackingId}
                            </span>
                            <StatusLabel status={c.status} />
                          </div>
                          <div className="text-sm font-semibold text-[#0F172A] truncate mb-1">
                            {c.title}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#64748B] truncate">
                            <span className="truncate">{c.studentName}</span>
                            <span aria-hidden="true">&middot;</span>
                            <span className="truncate">{c.category}</span>
                          </div>
                        </button>

                        {canDeleteComplaint && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            title={`Delete complaint ${c.trackingId}`}
                            aria-label={`Delete complaint ${c.trackingId}`}
                            className="inline-flex items-center justify-center gap-1 px-2.5 min-h-[32px] rounded-lg text-[11px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs shrink-0 mt-0.5 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Complaint Inspector & Management Form */}
            <div
              ref={inspectorRef}
              className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs scroll-mt-20"
            >
              {!selected ? (
                <div className="p-8 sm:p-10 text-center text-sm text-[#64748B]">
                  Select a complaint from the queue to inspect details, edit fields, or update status.
                </div>
              ) : (
                <div className="space-y-5 sm:space-y-6">
                  <div className="pb-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-1.5">
                        <span className="font-mono font-bold text-[#0B4F32]">
                          {selected.trackingId}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span>{selected.category}</span>
                        <span aria-hidden="true">&middot;</span>
                        <PriorityLabel priority={selected.priority} />
                      </div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] break-words">
                        {selected.title}
                      </h2>
                      <p className="text-xs text-[#64748B] mt-1 break-words">
                        {selected.studentName} (
                        <span className="break-all">
                          {selected.studentIdNumber || selected.studentEmail}
                        </span>
                        ) &middot; Submitted{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTime(selected.createdAt)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <StatusLabel status={selected.status} />
                      {isSessionAuth && (
                        <button
                          type="button"
                          onClick={() => setEditingDetails((prev) => !prev)}
                          className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-lg text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] cursor-pointer"
                        >
                          <PencilLine className="w-3.5 h-3.5" />
                          {editingDetails ? 'Close Edit' : 'Edit Fields'}
                        </button>
                      )}
                      {canDeleteComplaint && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(selected)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs transition-colors cursor-pointer"
                          title="Delete complaint"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {editingDetails ? (
                    <div className="p-3.5 sm:p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                      <div className="text-xs font-bold text-[#0B4F32]">
                        Edit Complaint Record Fields
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                            Complaint Title
                          </label>
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                            Category
                          </label>
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as ComplaintCategory)}
                            className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-xl"
                          >
                            {COMPLAINT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Description
                        </label>
                        <textarea
                          rows={4}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs font-semibold text-[#64748B] mb-1.5">Description</div>
                      <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap break-words">
                        {selected.description}
                      </p>
                    </div>
                  )}

                  {selected.attachmentUrl && (
                    <div>
                      <a
                        href={selected.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 max-w-full px-4 min-h-[40px] py-2 text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl hover:bg-[#D1FAE5]"
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{selected.attachmentName || 'Attachment'}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}

                  <form onSubmit={handleSave} className="pt-5 border-t border-[#E2E8F0] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
                      <h3 className="font-display text-sm font-bold text-[#0F172A]">
                        Update Status &amp; Routing
                      </h3>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void applyUpdate('Under Review')}
                          className="px-3 min-h-[40px] text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Under Review
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void applyUpdate('In Progress')}
                          className="px-3 min-h-[40px] text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          In Progress
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void applyUpdate('Resolved')}
                          className="px-3 min-h-[40px] text-xs font-semibold text-[#047857] bg-[#ECFDF5] border border-[#6EE7B7] hover:bg-[#D1FAE5] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void applyUpdate('Rejected')}
                          className="px-3 min-h-[40px] text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>

                    {saveMessage && (
                      <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] flex items-center gap-2 break-words">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0B4F32]" />
                        <span>{saveMessage}</span>
                      </div>
                    )}

                    {saveError && (
                      <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
                        {saveError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Status
                        </label>
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                        >
                          {COMPLAINT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Priority
                        </label>
                        <select
                          value={editPriority}
                          onChange={(e) => setEditPriority(e.target.value as ComplaintPriority)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                        >
                          {COMPLAINT_PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Assign Department
                        </label>
                        <select
                          value={editDeptId}
                          onChange={(e) => setEditDeptId(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                        >
                          <option value="">Unassigned</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Administrative Remarks
                      </label>
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={editRemarks}
                        onChange={(e) => setEditRemarks(e.target.value)}
                        placeholder="Provide clear resolution details or next steps for the student..."
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
                      >
                        {saving ? 'Updating...' : 'Save & Notify Student'}
                      </button>
                    </div>
                  </form>

                  {/* Activity History */}
                  <div className="pt-5 border-t border-[#E2E8F0]">
                    <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#64748B] mb-3">
                      Activity History
                    </h3>
                    <div className="space-y-2.5">
                      {updates.map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 text-xs p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <StatusLabel status={u.newStatus} />
                              <span className="text-[#64748B]">by {u.actorName}</span>
                              {u.departmentName && (
                                <span className="text-[#0B4F32] font-medium">
                                  &middot; {u.departmentName}
                                </span>
                              )}
                            </div>
                            <p className="text-[#0F172A] break-words">{u.remarks}</p>
                          </div>
                          <span className="font-mono tabular-nums text-[#64748B] whitespace-nowrap shrink-0">
                            {formatDateTime(u.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Soft Delete Confirmation Dialog */}
      <ComplaintDeleteModal
        complaint={deleteTarget}
        mode="soft"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Restore Archived Complaint Confirmation Dialog (Super Admin) */}
      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore Archived Complaint?"
        message={`Restore complaint ${restoreTarget?.trackingId} ("${restoreTarget?.title}") submitted by ${restoreTarget?.studentName} back to the active queue and dashboard statistics?`}
        confirmLabel="Restore Complaint"
        tone="primary"
        loading={restoring}
        onConfirm={handleRestoreConfirm}
        onCancel={() => setRestoreTarget(null)}
      />

      {/* Permanent Purge Confirmation Dialog (Super Admin Explicit Authorization) */}
      <ComplaintDeleteModal
        complaint={permanentDeleteTarget}
        mode="permanent"
        loading={purging}
        onConfirm={handlePermanentDeleteConfirm}
        onCancel={() => setPermanentDeleteTarget(null)}
      />
    </div>
  );
}
