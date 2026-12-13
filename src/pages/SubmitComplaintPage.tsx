import { useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Paperclip, Send, X } from 'lucide-react';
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
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTrackingId, setSubmittedTrackingId] = useState<string | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const selected = e.target.files?.[0] || null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(selected.type)) {
      setError('Unsupported file format. Please upload PNG, JPG, WEBP, or PDF.');
      e.target.value = '';
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('Attachment exceeds the 5 MB file size limit.');
      e.target.value = '';
      return;
    }
    setFile(selected);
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

  if (submittedTrackingId) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-2.5 text-emerald-700 mb-3">
          <CheckCircle2 className="w-6 h-6 shrink-0" />
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Complaint Registered Successfully
          </h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Your grievance has been logged in the university system and is now pending administrative review. Use your tracking ID below to monitor real-time status changes.
        </p>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg mb-6">
          <div className="text-xs text-slate-500 mb-1">Unique Complaint Tracking ID</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tracking-wide">
            {submittedTrackingId}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onInspectComplaint(submittedTrackingId)}
            className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Track Complaint Status
          </button>
          <button
            type="button"
            onClick={() => setSubmittedTrackingId(null)}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Submit Another
          </button>
          <button
            type="button"
            onClick={() => onNavigate('student-dashboard')}
            className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-7">
      <div className="pb-5 mb-6 border-b border-slate-200">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Register a New Complaint
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Submitted by {profile.fullName} · {profile.studentId || profile.email}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Complaint Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Priority Level
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {COMPLAINT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Complaint Title
          </label>
          <input
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Concise summary of the issue (e.g., Campus Wi-Fi outage in Engineering Block B)"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Detailed Description
          </label>
          <textarea
            required
            rows={5}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include dates, location, course/hostel block, and steps already taken..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Optional Evidence Attachment (PNG, JPG, WEBP, or PDF up to 5 MB)
          </label>
          {!file ? (
            <label className="flex items-center justify-between px-4 py-3 border border-dashed border-slate-300 rounded-lg hover:border-slate-400 cursor-pointer transition-colors">
              <span className="inline-flex items-center gap-2 text-xs text-slate-600">
                <Paperclip className="w-4 h-4 text-slate-400" />
                Choose supporting screenshot or document...
              </span>
              <span className="text-xs font-medium text-blue-700">Browse</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          ) : (
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <span className="font-medium text-slate-800 truncate pr-4">
                {file.name} ({(file.size / 1024).toFixed(1)} KB)
              </span>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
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
            className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4 shrink-0" />
            {submitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
        </div>
      </form>
    </div>
  );
}
