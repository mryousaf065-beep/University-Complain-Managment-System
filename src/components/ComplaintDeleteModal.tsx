import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, Trash2, X } from 'lucide-react';
import type { ComplaintRecord } from '../types/ucms';
import { StatusLabel } from './StatusBadge';

interface ComplaintDeleteModalProps {
  complaint: ComplaintRecord | null;
  mode: 'soft' | 'permanent';
  loading?: boolean;
  onConfirm: (payload: { reason?: string; confirmationTrackingId?: string }) => void | Promise<void>;
  onCancel: () => void;
}

export function ComplaintDeleteModal({
  complaint,
  mode,
  loading = false,
  onConfirm,
  onCancel,
}: ComplaintDeleteModalProps) {
  const [reason, setReason] = useState('');
  const [typedTrackingId, setTypedTrackingId] = useState('');
  const [explicitChecked, setExplicitChecked] = useState(false);

  useEffect(() => {
    setReason('');
    setTypedTrackingId('');
    setExplicitChecked(false);
  }, [complaint?.id, mode]);

  useEffect(() => {
    if (!complaint) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [complaint, loading, onCancel]);

  if (!complaint) return null;

  const isPermanent = mode === 'permanent';
  const expectedCode = complaint.trackingId.trim().toUpperCase();
  const permanentReady =
    !isPermanent ||
    (explicitChecked && typedTrackingId.trim().toUpperCase() === expectedCode);

  const handleConfirmClick = () => {
    if (!permanentReady || loading) return;
    void onConfirm({
      reason: reason.trim(),
      confirmationTrackingId: typedTrackingId.trim().toUpperCase(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-delete-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 shadow-2xl shadow-[#0F172A]/20 space-y-4 kust-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center justify-center shrink-0">
              {isPermanent ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3
                id="complaint-delete-modal-title"
                className="font-display text-base font-bold text-[#0F172A]"
              >
                {isPermanent
                  ? 'Permanently Delete Complaint?'
                  : 'Are you sure you want to delete this complaint?'}
              </h3>
              <p className="text-xs text-[#64748B]">
                {isPermanent
                  ? 'Irreversible Super Admin purge of record and related history'
                  : 'This complaint will be removed from the active queue and archived with a Super Admin restore option.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close delete confirmation"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Complaint Identity Summary Card */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
            <div>
              <div className="text-[11px] font-medium text-[#64748B]">Complaint ID</div>
              <div className="font-mono text-sm font-bold text-[#0B4F32]">
                {complaint.trackingId}
              </div>
            </div>
            <StatusLabel status={complaint.status} />
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#64748B]">Complaint Title</div>
            <div className="text-sm font-semibold text-[#0F172A] break-words mt-0.5">
              {complaint.title}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <div>
              <div className="text-[11px] font-medium text-[#64748B]">Student Name</div>
              <div className="text-xs font-semibold text-[#0F172A] break-words mt-0.5">
                {complaint.studentName}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#64748B]">Student ID / Email</div>
              <div className="text-xs text-[#475569] break-all mt-0.5">
                {complaint.studentIdNumber || complaint.studentEmail}
              </div>
            </div>
          </div>
        </div>

        {!isPermanent ? (
          <>
            <p className="text-xs text-[#475569] leading-relaxed">
              This complaint will be safely soft-deleted and removed from student views, active queues, and dashboard statistics. Your identity, complaint ID, and timestamp will be recorded in the Super Admin audit log, and a Super Admin can restore it from the Deleted Archive if needed.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Reason for Deletion (Optional — Recorded in Audit Log)
              </label>
              <input
                type="text"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Duplicate submission or filed in error"
                disabled={loading}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#B91C1C]/20 focus:border-[#B91C1C]"
              />
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
              <strong>Warning:</strong> Permanently deleting this archived complaint will erase the complaint row along with its timeline updates and linked notifications inside a database transaction. This cannot be undone; only the immutable Super Admin audit record will remain.
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Type <span className="font-mono text-[#B91C1C]">{expectedCode}</span> to confirm permanent deletion
              </label>
              <input
                type="text"
                value={typedTrackingId}
                onChange={(e) => setTypedTrackingId(e.target.value)}
                placeholder={expectedCode}
                disabled={loading}
                className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#B91C1C]/20 focus:border-[#B91C1C]"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={explicitChecked}
                disabled={loading}
                onChange={(e) => setExplicitChecked(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#B91C1C] shrink-0"
              />
              <span className="text-xs text-[#0F172A] leading-snug">
                I authorize the permanent, irreversible deletion of complaint{' '}
                <strong className="font-mono">{expectedCode}</strong> and its related records as Super Admin.
              </span>
            </label>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-xs font-semibold text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !permanentReady}
            onClick={handleConfirmClick}
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-xl shadow-xs disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {loading
              ? isPermanent
                ? 'Purging...'
                : 'Deleting...'
              : isPermanent
                ? 'Permanently Delete'
                : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
