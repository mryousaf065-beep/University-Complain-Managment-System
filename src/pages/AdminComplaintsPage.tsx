import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, FileText, Search } from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import { subscribeToComplaintUpdates, updateComplaintByAdmin } from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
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
  externalSearch?: string;
  onDataRefresh?: () => void;
}

export function AdminComplaintsPage({
  complaints,
  departments,
  adminProfile,
  initialComplaintId,
  externalSearch = '',
  onDataRefresh,
}: AdminComplaintsPageProps) {
  const [searchQuery, setSearchQuery] = useState(externalSearch);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(initialComplaintId);

  const [editStatus, setEditStatus] = useState<ComplaintStatus>('Pending');
  const [editPriority, setEditPriority] = useState<ComplaintPriority>('Medium');
  const [editDeptId, setEditDeptId] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [updates, setUpdates] = useState<ComplaintUpdateRecord[]>([]);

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
          c.studentEmail.toLowerCase().includes(q)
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
        newStatus: targetStatus,
        newPriority: editPriority,
        departmentId: dept?.id || '',
        departmentName: dept?.name || '',
        adminRemarks: editRemarks,
      });
      onDataRefresh?.();
      setSaveMessage(
        `Complaint updated to "${targetStatus}" and notification sent to student.`,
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

  return (
    <div className="space-y-6">
      {/* Search & Filters */}
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3EEFF] rounded-xl">
          {(['All', ...COMPLAINT_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-[#6941C6] shadow-xs'
                  : 'text-[#5C5873] hover:text-[#24213A]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
          >
            <option value="All">All Categories</option>
            {COMPLAINT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[#77748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracking ID or student..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Complaint List */}
        <div className="lg:col-span-5 bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-[#EAE6F8] bg-[#F8F7FC] text-xs font-semibold text-[#5C5873] flex items-center justify-between">
            <span>Matching Complaints</span>
            <span className="font-mono tabular-nums px-2 py-0.5 rounded-md bg-[#F3EEFF] text-[#6941C6]">
              {filtered.length}
            </span>
          </div>
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <div className="w-40 aspect-[4/3] mx-auto mb-3 rounded-xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
                <IllustrationImage
                  src={KUST_ARTWORK.emptyState}
                  alt="No matching complaints illustration"
                  fallbackTitle="No Matches"
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-xs font-medium text-[#77748B]">
                No complaints match your active filters.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0ECFA] max-h-[680px] overflow-y-auto">
              {filtered.map((c) => {
                const isSelected = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F3EEFF]/80' : 'hover:bg-[#F8F7FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs font-bold text-[#6941C6]">
                        {c.trackingId}
                      </span>
                      <StatusLabel status={c.status} />
                    </div>
                    <div className="text-sm font-semibold text-[#24213A] truncate mb-1">
                      {c.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#77748B] truncate">
                      <span>{c.studentName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{c.category}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Complaint Inspector & Management Form */}
        <div className="lg:col-span-7 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          {!selected ? (
            <div className="p-10 text-center text-sm text-[#77748B]">
              Select a complaint from the queue to inspect details and update status.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="pb-4 border-b border-[#EAE6F8] flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#77748B] mb-1.5">
                    <span className="font-mono font-bold text-[#6941C6]">
                      {selected.trackingId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.category}</span>
                    <span aria-hidden="true">·</span>
                    <PriorityLabel priority={selected.priority} />
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#24213A]">
                    {selected.title}
                  </h2>
                  <p className="text-xs text-[#77748B] mt-1">
                    {selected.studentName} ({selected.studentIdNumber || selected.studentEmail}) · Submitted{' '}
                    <span className="font-mono tabular-nums">
                      {formatDateTime(selected.createdAt)}
                    </span>
                  </p>
                </div>
                <StatusLabel status={selected.status} />
              </div>

              <div>
                <div className="text-xs font-semibold text-[#77748B] mb-1.5">Description</div>
                <p className="text-sm text-[#24213A] leading-relaxed whitespace-pre-wrap">
                  {selected.description}
                </p>
              </div>

              {selected.attachmentUrl && (
                <div>
                  <a
                    href={selected.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#6941C6] bg-[#F3EEFF] border border-[#E2D6FC] rounded-xl hover:bg-[#E7DCFF]"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{selected.attachmentName || 'Attachment'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <form onSubmit={handleSave} className="pt-5 border-t border-[#EAE6F8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-bold text-[#24213A]">
                    Update Status &amp; Routing
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Under Review')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#E6FAF7] hover:bg-[#CCF5EE] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Move to Under Review
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Resolved')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#6941C6] bg-[#F3EEFF] hover:bg-[#E7DCFF] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Rejected')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#C53030] bg-[#FFF0EE] hover:bg-[#FFE0DC] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>

                {saveMessage && (
                  <div className="p-3.5 rounded-xl border border-[#21B8A6]/35 bg-[#E6FAF7] text-xs font-medium text-[#0F766E] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#21B8A6]" />
                    {saveMessage}
                  </div>
                )}

                {saveError && (
                  <div className="p-3.5 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs font-medium text-[#C53030] break-words">
                    {saveError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                      className="w-full px-3 py-2 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                    >
                      {COMPLAINT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1">
                      Priority
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as ComplaintPriority)}
                      className="w-full px-3 py-2 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                    >
                      {COMPLAINT_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#24213A] mb-1">
                      Assign Department
                    </label>
                    <select
                      value={editDeptId}
                      onChange={(e) => setEditDeptId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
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
                  <label className="block text-xs font-semibold text-[#24213A] mb-1">
                    Administrative Remarks
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={editRemarks}
                    onChange={(e) => setEditRemarks(e.target.value)}
                    placeholder="Provide clear resolution details or next steps for the student..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-sm transition-all cursor-pointer"
                  >
                    {saving ? 'Updating...' : 'Save & Notify Student'}
                  </button>
                </div>
              </form>

              {/* Activity History */}
              <div className="pt-5 border-t border-[#EAE6F8]">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#77748B] mb-3">
                  Activity History
                </h3>
                <div className="space-y-2.5">
                  {updates.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-start justify-between gap-4 text-xs p-3 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <StatusLabel status={u.newStatus} />
                          <span className="text-[#77748B]">by {u.actorName}</span>
                          {u.departmentName && (
                            <span className="text-[#6941C6] font-medium">· {u.departmentName}</span>
                          )}
                        </div>
                        <p className="text-[#24213A]">{u.remarks}</p>
                      </div>
                      <span className="font-mono tabular-nums text-[#77748B] whitespace-nowrap">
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
    </div>
  );
}
