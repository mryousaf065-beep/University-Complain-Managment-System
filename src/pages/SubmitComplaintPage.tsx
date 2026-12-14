import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  FilePlus2,
  GraduationCap,
  Paperclip,
  Send,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatErrorMessage } from '../lib/format';
import { submitComplaint } from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  type AppView,
  type ComplaintCategory,
  type ComplaintPriority,
  type UserProfile,
} from '../types/ucms';

interface SubmitComplaintPageProps {
  profile: UserProfile;
  initialCategory?: ComplaintCategory;
  onNavigate: (view: AppView) => void;
  onInspectComplaint: (trackingId: string) => void;
  onDataRefresh?: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export function SubmitComplaintPage({
  profile,
  initialCategory,
  onNavigate,
  onInspectComplaint,
  onDataRefresh,
}: SubmitComplaintPageProps) {
  const [category, setCategory] = useState<ComplaintCategory>(
    initialCategory || COMPLAINT_CATEGORIES[0],
  );
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTrackingId, setSubmittedTrackingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const validateAndSetFile = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(selected.type)) {
      setError('Unsupported file format. Please upload PNG, JPG, WEBP, or PDF.');
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('Attachment exceeds the 5 MB file size limit.');
      return;
    }
    setFile(selected);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    validateAndSetFile(selected);
    if (!selected || !ACCEPTED_TYPES.includes(selected.type) || selected.size > MAX_BYTES) {
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    validateAndSetFile(dropped);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError('Complaint title must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please provide a detailed description (minimum 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitComplaint({
        profile,
        category,
        title: title.trim(),
        description: description.trim(),
        priority,
        attachmentFile: file,
      });
      onDataRefresh?.();
      setSubmittedTrackingId(result.trackingId);
      setTitle('');
      setDescription('');
      setFile(null);
    } catch (err) {
      setError(formatErrorMessage(err, 'Unable to submit complaint.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyTrackingId = () => {
    if (!submittedTrackingId) return;
    void navigator.clipboard?.writeText(submittedTrackingId);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 2000);
  };

  if (submittedTrackingId) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-sm text-center">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#0B4F32] text-white flex items-center justify-center mx-auto mb-5 shadow-xs">
          <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mb-2">
          Complaint Registered Successfully
        </h2>
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed max-w-md mx-auto mb-6">
          Your grievance is now logged in KUST Campus Care and queued for administrative routing. Save your unique tracking ID below.
        </p>

        <div className="p-4 sm:p-5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl mb-6 w-full sm:w-auto inline-flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          <div className="text-center sm:text-left min-w-0 max-w-full">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#064E3B]">
              Tracking ID
            </div>
            <div className="font-mono text-lg sm:text-2xl font-bold text-[#0B4F32] tracking-wide break-all">
              {submittedTrackingId}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyTrackingId}
            className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#A7F3D0] text-xs font-semibold text-[#0B4F32] hover:bg-[#D1FAE5] shrink-0 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            {copiedId ? 'Copied!' : 'Copy ID'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onInspectComplaint(submittedTrackingId)}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            Track Complaint Status
          </button>
          <button
            type="button"
            onClick={() => setSubmittedTrackingId(null)}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#0F172A] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            Submit Another
          </button>
          <button
            type="button"
            onClick={() => onNavigate('student-dashboard')}
            className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Institutional Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#064E3B] via-[#0B4F32] to-[#0F172A] text-white p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 text-xs font-semibold">
              <GraduationCap className="w-3.5 h-3.5 text-[#FDE68A]" />
              <span>New Student Grievance</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              Submit a Campus Complaint
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed break-words">
              Provide clear details and optional supporting evidence. Your complaint will be tracked under{' '}
              <span className="font-semibold text-white">{profile.fullName}</span> ({profile.studentId || profile.email}).
            </p>
          </div>
          <div className="hidden md:flex items-center gap-3 px-4 py-3 rounded-xl bg-white/10 border border-white/15 shrink-0">
            <FilePlus2 className="w-5 h-5 text-[#FDE68A]" />
            <div className="text-xs">
              <div className="font-semibold text-white">Direct Office Triage</div>
              <div className="text-white/75">Instant tracking ID issued</div>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-7 space-y-5 shadow-xs"
        >
          {error && (
            <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Category / Department Area
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full min-h-[42px] px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              >
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Priority Level
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-1.5">
                {COMPLAINT_PRIORITIES.map((p) => {
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`min-h-[42px] py-2.5 px-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0B4F32] text-white border-[#0B4F32] shadow-xs'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-[#ECFDF5] hover:text-[#0B4F32]'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Complaint Title
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise summary (e.g., Campus Wi-Fi outage in Engineering Block B)"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            />
            <p className="text-[11px] text-[#64748B] mt-1">
              Keep the subject clear so administrators can assign the right department immediately.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Detailed Description
            </label>
            <textarea
              required
              rows={5}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include dates, location, course/hostel block, and steps already taken..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Supporting Attachment (Optional &middot; PNG, JPG, WEBP, PDF up to 5 MB)
            </label>
            {!file ? (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center text-center px-5 py-6 border-2 border-dashed rounded-2xl cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#0B4F32] bg-[#ECFDF5]/60'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0B4F32]'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0B4F32] flex items-center justify-center mb-2">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-[#0F172A]">
                  Drag &amp; drop a file here, or <span className="text-[#0B4F32]">browse</span>
                </span>
                <span className="text-[11px] text-[#64748B] mt-0.5">
                  Screenshots, fee receipts, or official letters (max 5 MB)
                </span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="flex items-center justify-between px-4 py-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-[#0F172A] truncate pr-4">
                  <Paperclip className="w-4 h-4 text-[#0B4F32] shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="font-mono text-[#64748B] shrink-0">
                    ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="p-1 rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-white cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('student-dashboard')}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>

        {/* Right Helpful Sidebar Column */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B4F32]">
              <ShieldCheck className="w-4 h-4" />
              <span>Student Identity Verified</span>
            </div>
            <div className="text-sm font-semibold text-[#0F172A] break-words">{profile.fullName}</div>
            <div className="text-xs text-[#64748B] space-y-1">
              <div className="break-words">
                ID: <span className="font-mono text-[#0F172A]">{profile.studentId || '—'}</span>
              </div>
              <div className="break-words">
                Department: <span className="text-[#0F172A]">{profile.department || '—'}</span>
              </div>
              <div className="break-all">
                Email: <span className="text-[#0F172A]">{profile.email}</span>
              </div>
            </div>
          </div>

          <div className="bg-[#ECFDF5]/60 border border-[#A7F3D0]/70 rounded-2xl p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Tips for Faster Resolution
            </h3>
            <ul className="text-xs text-[#475569] space-y-2 leading-relaxed list-disc pl-4">
              <li>Mention exact room, lab, hostel block, or course code.</li>
              <li>
                Select <span className="font-semibold text-[#0F172A]">Urgent</span> only for active safety, outage, or deadline-critical issues.
              </li>
              <li>Attach screenshots or receipts if your concern involves LMS or fee records.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
