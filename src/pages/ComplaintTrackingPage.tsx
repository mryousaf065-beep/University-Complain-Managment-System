import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, ExternalLink, FileText, Search, XCircle } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import { findComplaintByTrackingId, subscribeToComplaintUpdates } from '../lib/ucmsService';
import type { ComplaintRecord, ComplaintStatus, ComplaintUpdateRecord } from '../types/ucms';

interface ComplaintTrackingPageProps {
  initialTrackingId: string;
  complaints: ComplaintRecord[];
  uid: string;
  isAdmin: boolean;
}

function getTimelineSteps(status: ComplaintStatus): {
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'rejected';
}[] {
  if (status === 'Rejected') {
    return [
      { label: 'Submitted', state: 'done' },
      { label: 'Under Review', state: 'done' },
      { label: 'In Progress', state: 'done' },
      { label: 'Rejected', state: 'rejected' },
    ];
  }
  const isInitial = status === 'Submitted' || status === 'Pending';
  const isReview = status === 'Under Review';
  const isProgress = status === 'In Progress';
  const isResolved = status === 'Resolved';

  return [
    {
      label: status === 'Pending' ? 'Pending' : 'Submitted',
      state: isInitial ? 'current' : 'done',
    },
    {
      label: 'Under Review',
      state: isReview ? 'current' : isProgress || isResolved ? 'done' : 'upcoming',
    },
    {
      label: 'In Progress',
      state: isProgress ? 'current' : isResolved ? 'done' : 'upcoming',
    },
    {
      label: 'Resolved',
      state: isResolved ? 'done' : 'upcoming',
    },
  ];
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

  useEffect(() => {
    if (!selected) return;
    const fresh = complaints.find((c) => c.id === selected.id);
    if (fresh) {
      setSelected(fresh);
    }
  }, [complaints, selected?.id]);

  useEffect(() => {
    if (!selected) {
      setUpdates([]);
      return;
    }
    return subscribeToComplaintUpdates(selected.id, setUpdates);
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
    <div className="space-y-5 sm:space-y-6">
      {/* Tracking Lookup Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <form
          onSubmit={handleLookup}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Enter Tracking ID (e.g., UCMS-2026-A4F9C2)"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            {searching ? 'Searching...' : 'Track Complaint'}
          </button>
        </form>

        {complaints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-[#64748B]">Recent IDs:</span>
            {complaints.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setQueryInput(c.trackingId);
                  setSelected(c);
                  setSearchError(null);
                }}
                className={`px-2.5 min-h-[30px] rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  selected?.id === c.id
                    ? 'bg-[#0B4F32] text-white'
                    : 'bg-[#ECFDF5] text-[#0B4F32] hover:bg-[#D1FAE5]'
                }`}
              >
                {c.trackingId}
              </button>
            ))}
          </div>
        )}
      </div>

      {searchError && (
        <div className="p-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#B91C1C] break-words">
          {searchError}
        </div>
      )}

      {selected ? (
        <div className="space-y-5 sm:space-y-6">
          {/* Visual Status Timeline Stepper */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 sm:mb-5">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Resolution Progress
              </h3>
              <StatusLabel status={selected.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {getTimelineSteps(selected.status).map((step, index) => {
                const isDone = step.state === 'done';
                const isCurrent = step.state === 'current';
                const isRejected = step.state === 'rejected';
                return (
                  <div
                    key={step.label}
                    className={`p-3.5 sm:p-4 rounded-xl border flex items-center gap-3 ${
                      isRejected
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        : isDone
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0B4F32]'
                          : isCurrent
                            ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                        isRejected
                          ? 'bg-[#DC2626] text-white'
                          : isDone
                            ? 'bg-[#0B4F32] text-white'
                            : isCurrent
                              ? 'bg-[#0F766E] text-white'
                              : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {isRejected ? (
                        <XCircle className="w-4 h-4" />
                      ) : isDone ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isCurrent ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        index + 1
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{step.label}</div>
                      <div className="text-[11px] opacity-80">
                        {isDone
                          ? 'Completed'
                          : isCurrent
                            ? 'Current stage'
                            : isRejected
                              ? 'Closed'
                              : 'Pending'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
            {/* Complaint Details */}
            <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 space-y-5 sm:space-y-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-[#E2E8F0]">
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
                </div>
                <StatusLabel status={selected.status} />
              </div>

              <div>
                <div className="text-xs font-semibold text-[#64748B] mb-2">Complaint Description</div>
                <p className="text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap break-words">
                  {selected.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-4 border-t border-[#E2E8F0] text-sm">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] font-semibold text-[#64748B] mb-1">
                    Assigned Department
                  </div>
                  <div className="font-semibold text-[#0F172A] text-xs break-words">
                    {selected.assignedDepartmentName || 'Pending triage assignment'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] font-semibold text-[#64748B] mb-1">Submitted On</div>
                  <div className="font-mono text-xs text-[#0F172A] tabular-nums">
                    {formatDateTime(selected.createdAt)}
                  </div>
                </div>
              </div>

              {selected.adminRemarks && (
                <div className="pt-4 border-t border-[#E2E8F0]">
                  <div className="text-xs font-semibold text-[#64748B] mb-1.5">
                    Administrative Remarks
                  </div>
                  <p className="text-sm text-[#0F172A] bg-[#ECFDF5]/60 p-3.5 sm:p-4 rounded-xl border border-[#A7F3D0] leading-relaxed break-words">
                    {selected.adminRemarks}
                  </p>
                </div>
              )}

              {selected.attachmentUrl && (
                <div className="pt-4 border-t border-[#E2E8F0]">
                  <div className="text-xs font-semibold text-[#64748B] mb-2">
                    Supporting Attachment
                  </div>
                  <a
                    href={selected.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 max-w-full px-4 min-h-[40px] py-2 text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl hover:bg-[#D1FAE5] transition-colors"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span className="truncate">{selected.attachmentName || 'View Attachment'}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}
            </div>

            {/* Live Activity History */}
            <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
              <h3 className="font-display text-base font-bold text-[#0F172A] pb-3.5 sm:pb-4 border-b border-[#E2E8F0] mb-4 sm:mb-5">
                Live Activity Timeline
              </h3>

              {updates.length === 0 ? (
                <p className="text-xs text-[#64748B]">No status transitions recorded yet.</p>
              ) : (
                <ol className="space-y-3.5 sm:space-y-4">
                  {updates.map((u) => (
                    <li
                      key={u.id}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <StatusLabel status={u.newStatus} />
                        <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                          {formatDateTime(u.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#0F172A] leading-relaxed break-words">{u.remarks}</p>
                      <div className="text-[11px] text-[#64748B] mt-1.5 break-words">
                        {u.actorName}
                        {u.departmentName ? ` · ${u.departmentName}` : ''}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center shadow-xs">
          <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <p className="font-display text-base font-bold text-[#0F172A] mb-1">
            Enter a tracking ID to inspect live status
          </p>
          <p className="text-xs text-[#64748B]">
            Example format: <span className="font-mono text-[#0B4F32]">UCMS-2026-A4F9C2</span>
          </p>
        </div>
      )}
    </div>
  );
}
