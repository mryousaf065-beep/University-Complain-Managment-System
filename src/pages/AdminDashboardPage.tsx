import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ComplaintsOverTimeChart,
  DepartmentCategoryChart,
  MonthlyActivityChart,
  PriorityDistributionChart,
  StatusDonutChart,
} from '../components/AnalyticsCharts';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
import { formatDateTime, formatErrorMessage, toMillis } from '../lib/format';
import { updateComplaintByAdmin } from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  type AppView,
  type ComplaintPriority,
  type ComplaintRecord,
  type ComplaintStatus,
  type DepartmentRecord,
  type UserProfile,
} from '../types/ucms';

interface AdminDashboardPageProps {
  complaints: ComplaintRecord[];
  departments: DepartmentRecord[];
  adminProfile: UserProfile;
  studentsCount: number;
  loading: boolean;
  externalSearch?: string;
  onNavigate: (view: AppView) => void;
  onSelectComplaintForManage: (complaintId: string) => void;
  onDataRefresh?: () => void;
}

const PRIORITY_WEIGHT: Record<ComplaintPriority, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const PAGE_SIZE = 8;

export function AdminDashboardPage({
  complaints,
  departments,
  adminProfile,
  studentsCount,
  loading,
  externalSearch = '',
  onNavigate,
  onSelectComplaintForManage,
  onDataRefresh,
}: AdminDashboardPageProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(externalSearch);
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'priority' | 'status'>('newest');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSearchQuery(externalSearch);
    setPage(1);
  }, [externalSearch]);

  const stats = useMemo(() => {
    const res = { total: complaints.length, pending: 0, underReview: 0, resolved: 0, rejected: 0 };
    for (const c of complaints) {
      if (c.status === 'Pending') res.pending++;
      else if (c.status === 'Under Review') res.underReview++;
      else if (c.status === 'Resolved') res.resolved++;
      else if (c.status === 'Rejected') res.rejected++;
    }
    return res;
  }, [complaints]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (q) {
        return (
          c.trackingId.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.studentName.toLowerCase().includes(q) ||
          c.studentEmail.toLowerCase().includes(q) ||
          (c.assignedDepartmentName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'oldest') return toMillis(a.createdAt) - toMillis(b.createdAt);
      if (sortBy === 'priority') return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      return toMillis(b.createdAt) - toMillis(a.createdAt);
    });
    return list;
  }, [complaints, searchQuery, statusFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedComplaints = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const handleQuickStatus = async (complaint: ComplaintRecord, targetStatus: ComplaintStatus) => {
    setActionError(null);
    setActionNotice(null);
    setBusyId(complaint.id);
    try {
      await updateComplaintByAdmin({
        complaint,
        adminProfile,
        newStatus: targetStatus,
        newPriority: complaint.priority,
        departmentId: complaint.assignedDepartmentId,
        departmentName: complaint.assignedDepartmentName,
        adminRemarks:
          complaint.adminRemarks || `Status moved to ${targetStatus} by administrator.`,
      });
      onDataRefresh?.();
      setActionNotice(`${complaint.trackingId} moved to ${targetStatus}.`);
    } catch (err) {
      setActionError(formatErrorMessage(err, 'Unable to update complaint status.'));
    } finally {
      setBusyId(null);
    }
  };

  const kpiCards = [
    {
      label: 'Total Students',
      value: studentsCount,
      subtitle: 'Registered student accounts',
      icon: Users,
      gradient: 'from-[#6941C6] to-[#9061F9]',
      shadow: 'shadow-[#6941C6]/20',
    },
    {
      label: 'Total Complaints',
      value: stats.total,
      subtitle: `${stats.underReview} currently under review`,
      icon: ClipboardList,
      gradient: 'from-[#21B8A6] to-[#129686]',
      shadow: 'shadow-[#21B8A6]/20',
    },
    {
      label: 'Pending Complaints',
      value: stats.pending,
      subtitle: 'Awaiting initial triage',
      icon: Clock,
      gradient: 'from-[#FF786B] to-[#F25C69]',
      shadow: 'shadow-[#FF786B]/20',
    },
    {
      label: 'Resolved Complaints',
      value: stats.resolved,
      subtitle: `${stats.rejected} rejected / closed`,
      icon: CheckCircle2,
      gradient: 'from-[#845EF7] to-[#5B35B5]',
      shadow: 'shadow-[#845EF7]/20',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6941C6] via-[#7A4CE0] to-[#21B8A6] text-white p-6 shadow-md shadow-[#6941C6]/15">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#FFBD59]" />
              <span>KUST Campus Care · Administrative Operations</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              Campus Grievance Command Center
            </h2>
            <p className="text-xs sm:text-sm text-white/85 max-w-2xl leading-relaxed">
              Monitor live submissions, route cases to the {departments.length || 9} campus departments, inspect analytics, and resolve student issues in real time.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('admin-complaints')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#6941C6] text-xs font-bold hover:bg-[#F3EEFF] transition-colors cursor-pointer"
              >
                Open Complaint Manager
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-analytics')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 text-white text-xs font-semibold hover:bg-white/25 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Full Analytics
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 hidden sm:block">
            <div className="rounded-xl overflow-hidden border border-white/25 bg-white/10 aspect-[16/9] max-w-xs ml-auto">
              <IllustrationImage
                src={KUST_ARTWORK.adminBanner}
                alt="University administration workflow illustration"
                fallbackTitle="Admin Operations"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4 Colorful KPI Gradient Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br ${card.gradient} shadow-lg ${card.shadow} transition-transform hover:-translate-y-0.5`}
            >
              <div
                aria-hidden="true"
                className="absolute -right-5 -bottom-6 w-24 h-24 rounded-full bg-white/10"
              />
              <div className="flex items-center justify-between mb-3 relative">
                <span className="text-xs font-semibold text-white/90">{card.label}</span>
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                  <Icon className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="font-display font-extrabold text-3xl tabular-nums relative">
                {card.value}
              </div>
              <div className="text-xs text-white/80 mt-1 relative">{card.subtitle}</div>
            </div>
          );
        })}
      </div>

      {/* Real-Data Analytics Grid Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-[#EAE6F8] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#24213A]">
                Complaints Over Time
              </h3>
              <p className="text-xs text-[#77748B]">Daily incoming complaint trend</p>
            </div>
          </div>
          <ComplaintsOverTimeChart complaints={complaints} />
        </section>

        <section className="lg:col-span-5 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-[#EAE6F8] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#24213A]">
                Complaint Status Breakdown
              </h3>
              <p className="text-xs text-[#77748B]">Live distribution across stages</p>
            </div>
          </div>
          <StatusDonutChart complaints={complaints} />
        </section>
      </div>

      {/* Real-Data Analytics Grid Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-[#EAE6F8] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#24213A]">
                Department &amp; Category Volume
              </h3>
              <p className="text-xs text-[#77748B]">Real distribution by intake category</p>
            </div>
          </div>
          <DepartmentCategoryChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#EAE6F8] mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#24213A]">
                  Priority Distribution
                </h3>
                <p className="text-xs text-[#77748B]">Urgency mix across all complaints</p>
              </div>
            </div>
            <PriorityDistributionChart complaints={complaints} />
          </div>

          <div className="pt-4 border-t border-[#EAE6F8]">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-display text-sm font-bold text-[#24213A]">
                Monthly Activity (6 Months)
              </h4>
            </div>
            <MonthlyActivityChart complaints={complaints} />
          </div>
        </section>
      </div>

      {/* Management Table with Search, Filter, Sort, Pagination & Quick Actions */}
      <section className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#EAE6F8] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#24213A]">
              Complaint Management Queue
            </h3>
            <p className="text-xs text-[#77748B] tabular-nums">
              {filteredAndSorted.length} matching records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#77748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, student, title..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:border-[#6941C6]"
            >
              <option value="All">All Categories</option>
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | ComplaintStatus);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:border-[#6941C6]"
            >
              <option value="All">All Statuses</option>
              {COMPLAINT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'oldest' | 'priority' | 'status')
              }
              className="px-3 py-2 text-xs font-medium bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:border-[#6941C6]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="priority">Sort: Highest Priority</option>
              <option value="status">Sort: Status</option>
            </select>
          </div>
        </div>

        {actionNotice && (
          <div className="mx-6 mt-4 p-3 rounded-xl border border-[#21B8A6]/35 bg-[#E6FAF7] text-xs font-medium text-[#0F766E]">
            {actionNotice}
          </div>
        )}
        {actionError && (
          <div className="mx-6 mt-4 p-3 rounded-xl border border-[#FF786B]/40 bg-[#FFF0EE] text-xs font-medium text-[#C53030] break-words">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((r) => (
              <div key={r} className="h-12 bg-[#F3EEFF]/70 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : pagedComplaints.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-44 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
              <IllustrationImage
                src={KUST_ARTWORK.emptyState}
                alt="No complaints in queue illustration"
                fallbackTitle="No Matching Complaints"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="font-display text-sm font-bold text-[#24213A] mb-1">
              No matching complaints found
            </p>
            <p className="text-xs text-[#77748B]">
              Try adjusting your search or filter selections.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAE6F8] bg-[#F8F7FC] text-xs font-semibold text-[#77748B]">
                    <th className="py-3 px-6">Complaint ID</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Department &amp; Category</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECFA] text-sm">
                  {pagedComplaints.map((c) => {
                    const isBusy = busyId === c.id;
                    return (
                      <tr key={c.id} className="hover:bg-[#F8F7FC]/90 transition-colors">
                        <td className="py-3.5 px-6 font-mono text-xs font-bold text-[#6941C6] whitespace-nowrap">
                          {c.trackingId}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-xs font-semibold text-[#24213A]">{c.studentName}</div>
                          <div className="text-[11px] text-[#77748B]">
                            {c.studentIdNumber || c.studentEmail}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[200px]">
                          <div className="text-xs font-semibold text-[#24213A] truncate max-w-xs">
                            {c.title}
                          </div>
                          <div className="text-[11px] text-[#77748B]">
                            {c.assignedDepartmentName || c.category}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#77748B] whitespace-nowrap">
                          {formatDateTime(c.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <PriorityLabel priority={c.priority} />
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={c.status} />
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectComplaintForManage(c.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#6941C6] bg-[#F3EEFF] hover:bg-[#E7DCFF] rounded-lg transition-colors cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Details
                            </button>
                            {c.status !== 'Under Review' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatus(c, 'Under Review')}
                                className="px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#E6FAF7] hover:bg-[#CCF5EE] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                Review
                              </button>
                            )}
                            {c.status !== 'Resolved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatus(c, 'Resolved')}
                                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] hover:brightness-105 rounded-lg disabled:opacity-50 transition-all cursor-pointer"
                              >
                                Resolve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            {totalPages > 1 && (
              <div className="px-6 py-3.5 border-t border-[#EAE6F8] bg-[#F8F7FC] flex items-center justify-between text-xs text-[#77748B]">
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E5E1F2] font-semibold text-[#24213A] disabled:opacity-45 hover:bg-[#F3EEFF] cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E5E1F2] font-semibold text-[#24213A] disabled:opacity-45 hover:bg-[#F3EEFF] cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
