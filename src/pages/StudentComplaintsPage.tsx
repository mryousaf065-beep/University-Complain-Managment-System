import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Building2, Calendar, FilePlus2, Search } from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
import { formatDateTime } from '../lib/format';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  type AppView,
  type ComplaintRecord,
  type ComplaintStatus,
} from '../types/ucms';

interface StudentComplaintsPageProps {
  complaints: ComplaintRecord[];
  loading: boolean;
  externalSearch?: string;
  onNavigate: (view: AppView) => void;
  onInspectComplaint: (trackingId: string) => void;
}

export function StudentComplaintsPage({
  complaints,
  loading,
  externalSearch = '',
  onNavigate,
  onInspectComplaint,
}: StudentComplaintsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState(externalSearch);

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
          c.description.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [complaints, statusFilter, categoryFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-[#24213A]">
            My Submitted Complaints
          </h2>
          <p className="text-xs text-[#77748B] mt-1 tabular-nums">
            Showing {filtered.length} of {complaints.length} recorded grievances
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('submit-complaint')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm transition-all whitespace-nowrap cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          New Complaint
        </button>
      </div>

      {/* Filters Toolbar */}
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
              placeholder="Search tracking ID, title..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-[#EAE6F8] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#EAE6F8] rounded-2xl p-10 text-center">
          <div className="w-48 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
            <IllustrationImage
              src={KUST_ARTWORK.emptyState}
              alt="Empty complaints card list illustration"
              fallbackTitle="No Matching Complaints"
              className="w-full h-full object-cover"
            />
          </div>
          <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
            {complaints.length === 0 ? 'You have not filed any complaints yet' : 'No matching complaints'}
          </h3>
          <p className="text-xs text-[#77748B] mb-5">
            {complaints.length === 0
              ? 'Submit a campus complaint anytime and track its resolution step by step.'
              : 'Try adjusting your search keywords or status filters.'}
          </p>
          {complaints.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('submit-complaint')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              Submit First Complaint
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <article
              key={c.id}
              className="bg-white border border-[#EAE6F8] hover:border-[#9061F9]/60 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-md hover:shadow-[#6941C6]/8 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#F3EEFF] text-[#6941C6]">
                    {c.trackingId}
                  </span>
                  <StatusLabel status={c.status} />
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-[#24213A] line-clamp-1">
                    {c.title}
                  </h3>
                  <p className="text-xs text-[#5C5873] mt-1 line-clamp-2 leading-relaxed">
                    {c.description}
                  </p>
                </div>

                {c.adminRemarks && (
                  <div className="p-3 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8] text-xs text-[#5C5873]">
                    <span className="font-semibold text-[#24213A]">Admin Remark: </span>
                    {c.adminRemarks}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#F0ECFA] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#77748B]">
                  <PriorityLabel priority={c.priority} />
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-[#9061F9]" />
                    {c.assignedDepartmentName || c.category}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDateTime(c.createdAt)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectComplaint(c.trackingId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EEFF] text-xs font-semibold text-[#6941C6] hover:bg-[#E7DCFF] transition-colors cursor-pointer"
                >
                  View Details
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
