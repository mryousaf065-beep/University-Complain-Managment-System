import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, ExternalLink, FileText, Search, XCircle } from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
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
      { label: 'Submitted (Pending)', state: 'done' },
      { label: 'Under Review', state: 'done' },
      { label: 'Rejected', state: 'rejected' },
    ];
  }
  return [
    {
      label: 'Pending',
      state: status === 'Pending' ? 'current' : 'done',
    },
    {
      label: 'Under Review',
      state: status === 'Under Review' ? 'current' : status === 'Resolved' ? 'done' : 'upcoming',
    },
    {
      label: 'Resolved',
      state: status === 'Resolved' ? 'done' : 'upcoming',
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
    <div className="space-y-6">
      {/* Tracking Lookup Bar */}
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-5 shadow-xs space-y-3">
        <form
          onSubmit={handleLookup}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#77748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Enter Tracking ID (e.g., UCMS-2026-A4F9C2)"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-sm transition-all whitespace-nowrap cursor-pointer"
          >
            {searching ? 'Searching...' : 'Track Complaint'}
          </button>
        </form>

        {complaints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-[#77748B]">Recent IDs:</span>
            {complaints.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setQueryInput(c.trackingId);
                  setSelected(c);
                  setSearchError(null);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  selected?.id === c.id
                    ? 'bg-[#6941C6] text-white'
                    : 'bg-[#F3EEFF] text-[#6941C6] hover:bg-[#E7DCFF]'
                }`}
              >
                {c.trackingId}
              </button>
            ))}
          </div>
        )}
      </div>

      {searchError && (
        <div className="p-4 rounded-2xl border border-[#FF786B]/40 bg-[#FFF0EE] text-sm text-[#C53030] break-words">
          {searchError}
        </div>
      )}

      {selected ? (
        <div className="space-y-6">
          {/* Visual Status Timeline Stepper */}
          <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <h3 className="font-display text-sm font-bold text-[#24213A]">
                Resolution Progress
              </h3>
              <StatusLabel status={selected.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {getTimelineSteps(selected.status).map((step, index) => {
                const isDone = step.state === 'done';
                const isCurrent = step.state === 'current';
                const isRejected = step.state === 'rejected';
                return (
                  <div
                    key={step.label}
                    className={`p-4 rounded-xl border flex items-center gap-3 ${
                      isRejected
                        ? 'bg-[#FFF0EE] border-[#FF786B]/40 text-[#C53030]'
                        : isDone
                          ? 'bg-[#F3EEFF] border-[#9061F9]/40 text-[#6941C6]'
                          : isCurrent
                            ? 'bg-[#E6FAF7] border-[#21B8A6]/45 text-[#0F766E]'
                            : 'bg-[#F8F7FC] border-[#EAE6F8] text-[#77748B]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-mono text-xs font-bold ${
                        isRejected
                          ? 'bg-[#FF786B] text-white'
                          : isDone
                            ? 'bg-[#6941C6] text-white'
                            : isCurrent
                              ? 'bg-[#21B8A6] text-white'
                              : 'bg-white border border-[#E5E1F2] text-[#77748B]'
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Complaint Details */}
            <div className="lg:col-span-7 bg-white border border-[#EAE6F8] rounded-2xl p-6 space-y-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EAE6F8]">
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
                </div>
                <StatusLabel status={selected.status} />
              </div>

              <div>
                <div className="text-xs font-semibold text-[#77748B] mb-2">Complaint Description</div>
                <p className="text-sm text-[#24213A] leading-relaxed whitespace-pre-wrap">
                  {selected.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#EAE6F8] text-sm">
                <div className="p-3.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]">
                  <div className="text-[11px] font-semibold text-[#77748B] mb-1">
                    Assigned Department
                  </div>
                  <div className="font-semibold text-[#24213A] text-xs">
                    {selected.assignedDepartmentName || 'Pending triage assignment'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]">
                  <div className="text-[11px] font-semibold text-[#77748B] mb-1">Submitted On</div>
                  <div className="font-mono text-xs text-[#24213A] tabular-nums">
                    {formatDateTime(selected.createdAt)}
                  </div>
                </div>
              </div>

              {selected.adminRemarks && (
                <div className="pt-4 border-t border-[#EAE6F8]">
                  <div className="text-xs font-semibold text-[#77748B] mb-1.5">
                    Administrative Remarks
                  </div>
                  <p className="text-sm text-[#24213A] bg-[#F3EEFF]/60 p-4 rounded-xl border border-[#E2D6FC] leading-relaxed">
                    {selected.adminRemarks}
                  </p>
                </div>
              )}

              {selected.attachmentUrl && (
                <div className="pt-4 border-t border-[#EAE6F8]">
                  <div className="text-xs font-semibold text-[#77748B] mb-2">
                    Supporting Attachment
                  </div>
                  <a
                    href={selected.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#6941C6] bg-[#F3EEFF] border border-[#E2D6FC] rounded-xl hover:bg-[#E7DCFF] transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{selected.attachmentName || 'View Attachment'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Live Activity History */}
            <div className="lg:col-span-5 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
              <h3 className="font-display text-base font-bold text-[#24213A] pb-4 border-b border-[#EAE6F8] mb-5">
                Live Activity Timeline
              </h3>

              {updates.length === 0 ? (
                <p className="text-xs text-[#77748B]">No status transitions recorded yet.</p>
              ) : (
                <ol className="space-y-4">
                  {updates.map((u) => (
                    <li
                      key={u.id}
                      className="p-3.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8]"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <StatusLabel status={u.newStatus} />
                        <span className="text-[11px] font-mono tabular-nums text-[#77748B]">
                          {formatDateTime(u.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#24213A] leading-relaxed">{u.remarks}</p>
                      <div className="text-[11px] text-[#77748B] mt-1.5">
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
        <div className="bg-white border border-[#EAE6F8] rounded-2xl p-10 text-center shadow-xs">
          <div className="w-48 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
            <IllustrationImage
              src={KUST_ARTWORK.emptyState}
              alt="Complaint lookup empty state illustration"
              fallbackTitle="Track a Complaint"
              className="w-full h-full object-cover"
            />
          </div>
          <p className="font-display text-base font-bold text-[#24213A] mb-1">
            Enter a tracking ID to inspect live status
          </p>
          <p className="text-xs text-[#77748B]">
            Example format: <span className="font-mono text-[#6941C6]">UCMS-2026-A4F9C2</span>
          </p>
        </div>
      )}
    </div>
  );
}
