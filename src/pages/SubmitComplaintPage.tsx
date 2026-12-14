import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { KUST_ARTWORK } from '../lib/artwork';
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
  onNavigate: (view: AppView) => void;
  onInspectComplaint: (trackingId: string) => void;
  onDataRefresh?: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export function SubmitComplaintPage({
  profile,
  onNavigate,
  onInspectComplaint,
  onDataRefresh,
}: SubmitComplaintPageProps) {
  const [category, setCategory] = useState<ComplaintCategory>(COMPLAINT_CATEGORIES[0]);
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
      <div className="max-w-2xl mx-auto bg-white border border-[#EAE6F8] rounded-3xl p-8 shadow-lg shadow-[#6941C6]/8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#21B8A6] to-[#6941C6] text-white flex items-center justify-center mx-auto mb-5 shadow-md shadow-[#21B8A6]/25">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#24213A] mb-2">
          Complaint Registered Successfully
        </h2>
        <p className="text-sm text-[#5C5873] leading-relaxed max-w-md mx-auto mb-6">
          Your grievance is now logged in KUST Campus Care and queued for administrative routing. Save your unique tracking ID below.
        </p>

        <div className="p-5 bg-gradient-to-r from-[#F3EEFF] via-white to-[#E6FAF7] border border-[#E2D6FC] rounded-2xl mb-6 inline-flex flex-col sm:flex-row items-center gap-4">
          <div className="text-left">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#77748B]">
              Tracking ID
            </div>
            <div className="font-mono text-2xl font-bold text-[#6941C6] tracking-wide">
              {submittedTrackingId}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyTrackingId}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2D6FC] text-xs font-semibold text-[#6941C6] hover:bg-[#F3EEFF] cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            {copiedId ? 'Copied!' : 'Copy ID'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onInspectComplaint(submittedTrackingId)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm transition-all cursor-pointer"
          >
            Track Complaint Status
          </button>
          <button
            type="button"
            onClick={() => setSubmittedTrackingId(null)}
            className="px-5 py-2.5 text-sm font-semibold text-[#24213A] border border-[#E5E1F2] rounded-xl hover:bg-[#F8F7FC] transition-colors cursor-pointer"
          >
            Submit Another
          </button>
          <button
            type="button"
            onClick={() => onNavigate('student-dashboard')}
            className="px-4 py-2.5 text-sm font-semibold text-[#77748B] hover:text-[#24213A] cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Decorative Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6941C6] via-[#7E52DF] to-[#21B8A6] text-white p-6 sm:p-7 shadow-md shadow-[#6941C6]/15">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#FFBD59]" />
              <span>New Student Grievance</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              Submit a Campus Complaint
            </h2>
            <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">
              Provide clear details and optional supporting evidence. Your complaint will be tracked under{' '}
              <span className="font-semibold text-white">{profile.fullName}</span> ({profile.studentId || profile.email}).
            </p>
          </div>
          <div className="lg:col-span-4 hidden sm:block">
            <div className="rounded-xl overflow-hidden border border-white/25 bg-white/10 aspect-[16/9] max-w-xs ml-auto">
              <IllustrationImage
                src={KUST_ARTWORK.studentBanner}
                alt="Student desk illustration for submitting a complaint"
                fallbackTitle="KUST Campus Care"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-[#EAE6F8] rounded-2xl p-6 sm:p-7 space-y-5 shadow-xs"
        >
          {error && (
            <div className="p-3.5 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs text-[#C53030] break-words">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                Category / Department Area
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
              >
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
                Priority Level
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {COMPLAINT_PRIORITIES.map((p) => {
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`py-2.5 px-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#6941C6] text-white border-[#6941C6] shadow-xs'
                          : 'bg-[#F8F7FC] text-[#5C5873] border-[#E5E1F2] hover:bg-[#F3EEFF]'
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
            <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
              Complaint Title
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise summary (e.g., Campus Wi-Fi outage in Engineering Block B)"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
            <p className="text-[11px] text-[#77748B] mt-1">
              Keep the subject clear so administrators can assign the right department immediately.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
              Detailed Description
            </label>
            <textarea
              required
              rows={5}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include dates, location, course/hostel block, and steps already taken..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#24213A] mb-1.5">
              Supporting Attachment (Optional · PNG, JPG, WEBP, PDF up to 5 MB)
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
                    ? 'border-[#6941C6] bg-[#F3EEFF]/60'
                    : 'border-[#DCD5F2] bg-[#F8F7FC] hover:border-[#9061F9]'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#6941C6] flex items-center justify-center mb-2">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-[#24213A]">
                  Drag &amp; drop a file here, or <span className="text-[#6941C6]">browse</span>
                </span>
                <span className="text-[11px] text-[#77748B] mt-0.5">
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
              <div className="flex items-center justify-between px-4 py-3 bg-[#F3EEFF] border border-[#DFD5FA] rounded-xl text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-[#24213A] truncate pr-4">
                  <Paperclip className="w-4 h-4 text-[#6941C6] shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="font-mono text-[#77748B] shrink-0">
                    ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="p-1 rounded-lg text-[#77748B] hover:text-[#C53030] hover:bg-white cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('student-dashboard')}
              className="px-4 py-2.5 text-sm font-semibold text-[#5C5873] border border-[#E5E1F2] rounded-xl hover:bg-[#F8F7FC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 disabled:opacity-60 shadow-md shadow-[#6941C6]/20 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>

        {/* Right Helpful Sidebar Column */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#EAE6F8] rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6941C6]">
              <ShieldCheck className="w-4 h-4" />
              <span>Student Identity Verified</span>
            </div>
            <div className="text-sm font-semibold text-[#24213A]">{profile.fullName}</div>
            <div className="text-xs text-[#77748B] space-y-1">
              <div>ID: <span className="font-mono text-[#24213A]">{profile.studentId || '—'}</span></div>
              <div>Department: <span className="text-[#24213A]">{profile.department || '—'}</span></div>
              <div>Email: <span className="text-[#24213A]">{profile.email}</span></div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-[#F3EEFF] to-white border border-[#E2D6FC] rounded-2xl p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-[#24213A]">
              Tips for Faster Resolution
            </h3>
            <ul className="text-xs text-[#5C5873] space-y-2 leading-relaxed list-disc pl-4">
              <li>Mention exact room, lab, hostel block, or course code.</li>
              <li>Select <span className="font-semibold text-[#24213A]">Urgent</span> only for active safety, outage, or deadline-critical issues.</li>
              <li>Attach screenshots or receipts if your concern involves LMS or fee records.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
