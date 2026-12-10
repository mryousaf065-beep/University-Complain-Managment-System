import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { CheckCircle2, ExternalLink, FileText, Search } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateTime, formatErrorMessage, toMillis } from '../lib/format';
import { updateComplaintByAdmin } from '../lib/ucmsService';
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
}

export function AdminComplaintsPage({
  complaints,
  departments,
  adminProfile,
  initialComplaintId,
}: AdminComplaintsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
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
    const path = `complaints/${selected.id}/updates`;
    const q = query(collection(db, path), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ComplaintUpdateRecord, 'id'>),
          }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setUpdates(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path),
    );
    return unsubscribe;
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
      setSaveMessage(
        `Complaint updated to "${targetStatus}" and live notification sent to student.`,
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['All', ...COMPLAINT_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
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
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="All">All Categories</option>
            {COMPLAINT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracking ID or student..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Complaint List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Matching Complaints</span>
            <span className="font-mono tabular-nums">{filtered.length}</span>
          </div>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No complaints match your active filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
              {filtered.map((c) => {
                const isSelected = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {c.trackingId}
                      </span>
                      <StatusLabel status={c.status} />
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate mb-1">
                      {c.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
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
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          {!selected ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Select a complaint from the queue to view details and update status.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="pb-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-semibold text-slate-900">
                      {selected.trackingId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.category}</span>
                    <span aria-hidden="true">·</span>
                    <PriorityLabel priority={selected.priority} />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {selected.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {selected.studentName} ({selected.studentIdNumber || selected.studentEmail}) · Submitted{' '}
                    <span className="font-mono tabular-nums">
                      {formatDateTime(selected.createdAt)}
                    </span>
                  </p>
                </div>
                <StatusLabel status={selected.status} />
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 mb-1.5">Description</div>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {selected.description}
                </p>
              </div>

              {selected.attachmentUrl && (
                <div>
                  <a
                    href={selected.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100/70"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{selected.attachmentName || 'Attachment'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <form onSubmit={handleSave} className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Update Status &amp; Routing
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Under Review')}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Move to Under Review
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Resolved')}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void applyUpdate('Rejected')}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>

                {saveMessage && (
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {saveMessage}
                  </div>
                )}

                {saveError && (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
                    {saveError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {COMPLAINT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Priority
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as ComplaintPriority)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {COMPLAINT_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assign Department
                    </label>
                    <select
                      value={editDeptId}
                      onChange={(e) => setEditDeptId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrative Remarks
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={editRemarks}
                    onChange={(e) => setEditRemarks(e.target.value)}
                    placeholder="Provide clear resolution details or next steps for the student..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {saving ? 'Updating...' : 'Save & Notify Student'}
                  </button>
                </div>
              </form>

              {/* Activity History */}
              <div className="pt-5 border-t border-slate-200">
                <h3 className="font-display text-xs font-semibold text-slate-500 mb-3">
                  Activity History
                </h3>
                <div className="space-y-3">
                  {updates.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-start justify-between gap-4 text-xs pb-2.5 border-b border-slate-100 last:border-b-0"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <StatusLabel status={u.newStatus} />
                          <span className="text-slate-500">by {u.actorName}</span>
                          {u.departmentName && (
                            <span className="text-slate-500">· {u.departmentName}</span>
                          )}
                        </div>
                        <p className="text-slate-700">{u.remarks}</p>
                      </div>
                      <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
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
