import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardList, ExternalLink, FileText, PencilLine, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import {
  deleteComplaintByAdmin,
  subscribeToComplaintUpdates,
  updateComplaintByAdmin,
} from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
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
  externalSearch?: string;
  onDataRefresh?: () => void;
}

export function AdminComplaintsPage({
  complaints,
  departments,
  adminProfile,
  initialComplaintId,
  isSessionAuth,
  externalSearch = '',
  onDataRefresh,
}: AdminComplaintsPageProps) {
  const [searchQuery, setSearchQuery] = useState(externalSearch);
  const [categoryFilter, setCategoryFilter] = useState('All');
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

  const [deleteTarget, setDeleteTarget] = useState<ComplaintRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSearchQuery(externalSearch);
  }, [externalSearch]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (q) {
        return (
          c.trackingId.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.studentName.toLowerCase().includes(q) ||
          c.studentEmail.toLowerCase().includes(q) ||
          c.studentIdNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [complaints, searchQuery, categoryFilter, statusFilter]);

  const selected = useMemo(
    () => complaints.find((c) => c.id === selectedId) || filtered[0] || null,
    [complaints, filtered, selectedId],
  );

  useEffect(() => {
    if (initialComplaintId) {
      setSelectedId(initialComplaintId);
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

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await deleteComplaintByAdmin(deleteTarget.id);
      setDeleteTarget(null);
      setSelectedId(null);
      setSaveMessage('Complaint safely archived and removed from the active queue.');
      onDataRefresh?.();
    } catch (err) {
      setSaveError(formatErrorMessage(err, 'Unable to delete complaint.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Search & Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 shadow-xs">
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

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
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

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracking ID or student..."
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
            <div className="divide-y divide-[#F1F5F9] max-h-80 lg:max-h-[720px] overflow-y-auto">
              {filtered.map((c) => {
                const isSelected = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      if (window.innerWidth < 1024) {
                        window.requestAnimationFrame(() => {
                          inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        });
                      }
                    }}
                    className={`w-full text-left p-3.5 sm:p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#ECFDF5]/70' : 'hover:bg-[#F8FAFC]'
                    }`}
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
                    {selected.studentName} (<span className="break-all">{selected.studentIdNumber || selected.studentEmail}</span>) &middot; Submitted{' '}
                    <span className="font-mono tabular-nums">
                      {formatDateTime(selected.createdAt)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <StatusLabel status={selected.status} />
                  {isSessionAuth && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingDetails((prev) => !prev)}
                        className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-lg text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] cursor-pointer"
                      >
                        <PencilLine className="w-3.5 h-3.5" />
                        {editingDetails ? 'Close Edit' : 'Edit Fields'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(selected)}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                        title="Delete / archive complaint"
                        aria-label="Delete complaint"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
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
                            <span className="text-[#0B4F32] font-medium">&middot; {u.departmentName}</span>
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete / Archive Complaint"
        message={`Are you sure you want to remove complaint ${deleteTarget?.trackingId} ("${deleteTarget?.title}") from the active queue? Audit history will remain safely archived.`}
        confirmLabel="Delete Complaint"
        tone="danger"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
