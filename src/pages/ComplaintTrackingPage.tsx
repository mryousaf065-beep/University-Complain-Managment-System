import { useEffect, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { ExternalLink, FileText, Search } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateTime, formatErrorMessage, toMillis } from '../lib/format';
import { findComplaintByTrackingId } from '../lib/ucmsService';
import type { ComplaintRecord, ComplaintUpdateRecord } from '../types/ucms';

interface ComplaintTrackingPageProps {
  initialTrackingId: string;
  complaints: ComplaintRecord[];
  uid: string;
  isAdmin: boolean;
}

export function ComplaintTrackingPage({
  initialTrackingId,
  complaints,
  uid,
  isAdmin,
}: ComplaintTrackingPageProps) {
  const [queryInput, setQueryInput] = useState(initialTrackingId);
  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [updates, setUpdates] = useState<ComplaintUpdateRecord[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  // Sync with live complaint list updates automatically in real time
  useEffect(() => {
    if (initialTrackingId) {
      setQueryInput(initialTrackingId);
      const localMatch = complaints.find(
        (c) => c.trackingId.toUpperCase() === initialTrackingId.toUpperCase(),
      );
      if (localMatch) {
        setSelected(localMatch);
        setSearchError(null);
      }
    } else if (!selected && complaints.length > 0) {
      setSelected(complaints[0]);
      setQueryInput(complaints[0].trackingId);
    }
  }, [initialTrackingId, complaints]);

  // Keep currently viewed complaint synced in real time when admin updates it
  useEffect(() => {
    if (!selected) return;
    const fresh = complaints.find((c) => c.id === selected.id);
    if (fresh) {
      setSelected(fresh);
    }
  }, [complaints, selected?.id]);

  // Subscribe to real-time activity history subcollection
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
        const items = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ComplaintUpdateRecord, 'id'>),
          }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setUpdates(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [selected?.id]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    const trimmed = queryInput.trim().toUpperCase();
    if (!trimmed) return;

    const local = complaints.find((c) => c.trackingId.toUpperCase() === trimmed);
    if (local) {
      setSelected(local);
      return;
    }

    setSearching(true);
    try {
      const found = await findComplaintByTrackingId(trimmed, uid, isAdmin);
      if (!found) {
        setSearchError(`No complaint found with tracking ID "${trimmed}".`);
        setSelected(null);
      } else {
        setSelected(found);
      }
    } catch (err) {
      setSearchError(formatErrorMessage(err, 'Unable to look up tracking ID.'));
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tracking Lookup Bar */}
      <form
        onSubmit={handleLookup}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Enter Tracking ID (e.g., UCMS-2026-A4F9C2)"
            className="w-full pl-10 pr-4 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
        >
          {searching ? 'Searching...' : 'Lookup Complaint'}
        </button>
      </form>

      {searchError && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 break-words overflow-hidden">
          {searchError}
        </div>
      )}

      {selected ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Complaint Details */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                  <span className="font-mono font-semibold text-slate-900">
                    {selected.trackingId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selected.category}</span>
                  <span aria-hidden="true">·</span>
                  <PriorityLabel priority={selected.priority} />
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  {selected.title}
                </h2>
              </div>
              <StatusLabel status={selected.status} />
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">Complaint Description</div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                {selected.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-sm">
              <div>
                <div className="text-xs text-slate-500 mb-1">Assigned Department</div>
                <div className="font-medium text-slate-900">
                  {selected.assignedDepartmentName || 'Pending triage assignment'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 mb-1">Submitted On</div>
                <div className="font-mono text-xs text-slate-800 tabular-nums">
                  {formatDateTime(selected.createdAt)}
                </div>
              </div>
            </div>

            {selected.adminRemarks && (
              <div className="pt-4 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-500 mb-1.5">
                  Administrative Remarks
                </div>
                <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-lg border border-slate-200 leading-relaxed">
                  {selected.adminRemarks}
                </p>
              </div>
            )}

            {selected.attachmentUrl && (
              <div className="pt-4 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-500 mb-2">Supporting Attachment</div>
                <a
                  href={selected.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50/60 border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  <span>{selected.attachmentName || 'View Attachment'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Live Activity History */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-sm font-semibold text-slate-900 pb-4 border-b border-slate-200 mb-5">
              Activity History
            </h3>

            {updates.length === 0 ? (
              <p className="text-xs text-slate-500">No status transitions recorded yet.</p>
            ) : (
              <ol className="space-y-5">
                {updates.map((u) => (
                  <li key={u.id} className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <StatusLabel status={u.newStatus} />
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {formatDateTime(u.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{u.remarks}</p>
                    <div className="text-xs text-slate-500 mt-1">
                      {u.actorName}
                      {u.departmentName ? ` · ${u.departmentName}` : ''}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900 mb-1">
            Enter a tracking ID to inspect live status
          </p>
          <p className="text-xs text-slate-500">
            Example format: <span className="font-mono">UCMS-2026-A4F9C2</span>
          </p>
        </div>
      )}
    </div>
  );
}
