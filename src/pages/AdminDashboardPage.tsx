import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ComplaintsOverTimeChart,
  DepartmentCategoryChart,
  MonthlyActivityChart,
  PriorityDistributionChart,
  StatusDonutChart,
} from '../components/AnalyticsCharts';
import { ComplaintDeleteModal } from '../components/ComplaintDeleteModal';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime, formatErrorMessage, toMillis } from '../lib/format';
import { deleteComplaintByAdmin, updateComplaintByAdmin } from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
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
  isSessionAuth: boolean;
  isSuperAdmin: boolean;
  allowAdminComplaintDelete: boolean;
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
  isSessionAuth,
  isSuperAdmin,
  allowAdminComplaintDelete,
  externalSearch = '',
  onNavigate,
  onSelectComplaintForManage,
  onDataRefresh,
}: AdminDashboardPageProps) {
  const canDeleteComplaint = isSuperAdmin || allowAdminComplaintDelete;
  void isSessionAuth;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplaintRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [searchQuery, setSearchQuery] = useState(externalSearch);
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | ComplaintPriority>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'priority' | 'status'>('newest');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSearchQuery(externalSearch);
    setPage(1);
  }, [externalSearch]);

  const stats = useMemo(() => {
    const res = { total: complaints.length, pending: 0, underReview: 0, resolved: 0, rejected: 0 };
    for (const c of complaints) {
      if (c.status === 'Pending' || c.status === 'Submitted') res.pending++;
      else if (c.status === 'Under Review' || c.status === 'In Progress') res.underReview++;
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
      if (priorityFilter !== 'All' && c.priority !== priorityFilter) return false;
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
  }, [complaints, searchQuery, statusFilter, categoryFilter, priorityFilter, sortBy]);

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

  const handleDeleteConfirm = async ({ reason }: { reason?: string }) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await deleteComplaintByAdmin(deleteTarget.id, reason || '', {
        complaint: deleteTarget,
        actorProfile: adminProfile,
        isSuperAdmin,
      });
      setDeleteTarget(null);
      setActionNotice(
        res.message ||
          `Complaint ${deleteTarget.trackingId} ("${deleteTarget.title}") deleted and archived.`,
      );
      onDataRefresh?.();
    } catch (err) {
      setActionError(formatErrorMessage(err, 'Unable to delete complaint.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const kpiCards = [
    {
      label: 'Total Students',
      value: studentsCount,
      subtitle: 'Registered student accounts',
      icon: Users,
      gradient: 'from-[#0F172A] to-[#1E293B]',
      shadow: 'shadow-[#0F172A]/15',
    },
    {
      label: 'Total Complaints',
      value: stats.total,
      subtitle: `${stats.underReview} currently under review`,
      icon: ClipboardList,
      gradient: 'from-[#0B4F32] to-[#064E3B]',
      shadow: 'shadow-[#0B4F32]/15',
    },
    {
      label: 'Pending Complaints',
      value: stats.pending,
      subtitle: 'Awaiting initial triage',
      icon: Clock,
      gradient: 'from-[#B45309] to-[#D97706]',
      shadow: 'shadow-[#D97706]/15',
    },
    {
      label: 'Resolved Complaints',
      value: stats.resolved,
      subtitle: `${stats.rejected} rejected / closed`,
      icon: CheckCircle2,
      gradient: 'from-[#047857] to-[#059669]',
      shadow: 'shadow-[#059669]/15',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Executive Institutional Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#064E3B] via-[#0B4F32] to-[#0F172A] text-white p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FDE68A] shrink-0" />
              <span>KUST Campus Care &middot; Administrative Operations</span>
            </div>
            <h2 className="font-display text-lg sm:text-2xl font-bold">
              Campus Grievance Command Center
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              Monitor live submissions, route cases to the {departments.length || 9} campus departments, inspect analytics, and resolve student issues in real time.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('admin-complaints')}
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-white text-[#0B4F32] text-xs font-bold hover:bg-[#ECFDF5] transition-colors cursor-pointer"
              >
                Open Complaint Manager
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-analytics')}
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-white/15 text-white text-xs font-semibold hover:bg-white/25 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Full Analytics
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-2 gap-3 shrink-0 text-xs">
            <div className="px-4 py-3 rounded-xl bg-white/10 border border-white/15">
              <div className="text-white/75">Active Offices</div>
              <div className="font-display font-bold text-lg text-white tabular-nums mt-0.5">
                {departments.length || 9}
              </div>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white/10 border border-white/15">
              <div className="text-white/75">Active Triage</div>
              <div className="font-display font-bold text-lg text-[#FDE68A] tabular-nums mt-0.5">
                {stats.pending + stats.underReview}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Institutional KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 text-white bg-gradient-to-br ${card.gradient} shadow-md ${card.shadow} transition-transform hover:-translate-y-0.5`}
            >
              <div
                aria-hidden="true"
                className="absolute -right-5 -bottom-6 w-24 h-24 rounded-full bg-white/10"
              />
              <div className="flex items-center justify-between mb-2.5 sm:mb-3 relative">
                <span className="text-xs font-semibold text-white/90">{card.label}</span>
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl tabular-nums relative">
                {card.value}
              </div>
              <div className="text-xs text-white/80 mt-1 relative">{card.subtitle}</div>
            </div>
          );
        })}
      </div>

      {/* Real-Data Analytics Grid Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#E2E8F0] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Complaints Over Time
              </h3>
              <p className="text-xs text-[#64748B]">Daily incoming complaint trend</p>
            </div>
          </div>
          <ComplaintsOverTimeChart complaints={complaints} />
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#E2E8F0] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Complaint Status Breakdown
              </h3>
              <p className="text-xs text-[#64748B]">Live distribution across stages</p>
            </div>
          </div>
          <StatusDonutChart complaints={complaints} />
        </section>
      </div>

      {/* Real-Data Analytics Grid Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#E2E8F0] mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Department &amp; Category Volume
              </h3>
              <p className="text-xs text-[#64748B]">Real distribution by intake category</p>
            </div>
          </div>
          <DepartmentCategoryChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between gap-5 sm:gap-6">
          <div>
            <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#E2E8F0] mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Priority Distribution
                </h3>
                <p className="text-xs text-[#64748B]">Urgency mix across all complaints</p>
              </div>
            </div>
            <PriorityDistributionChart complaints={complaints} />
          </div>

          <div className="pt-4 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-display text-sm font-bold text-[#0F172A]">
                Monthly Activity (6 Months)
              </h4>
            </div>
            <MonthlyActivityChart complaints={complaints} />
          </div>
        </section>
      </div>

      {/* Management Table with Search, Filter, Sort, Pagination & Quick Actions */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Complaint Management Queue
            </h3>
            <p className="text-xs text-[#64748B] tabular-nums">
              {filteredAndSorted.length} matching records
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-wrap items-center gap-2.5">
            <div className="relative sm:col-span-2 xl:w-56">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, student, title..."
                className="w-full min-h-[40px] pl-8 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="w-full xl:w-auto min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#0B4F32]"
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
              className="w-full xl:w-auto min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#0B4F32]"
            >
              <option value="All">All Statuses</option>
              {COMPLAINT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as 'All' | ComplaintPriority);
                setPage(1);
              }}
              className="w-full xl:w-auto min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#0B4F32]"
            >
              <option value="All">All Priorities</option>
              {COMPLAINT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'oldest' | 'priority' | 'status')
              }
              className="w-full sm:col-span-2 xl:w-auto min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#0B4F32]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="priority">Sort: Highest Priority</option>
              <option value="status">Sort: Status</option>
            </select>
          </div>
        </div>

        {actionNotice && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] break-words">
            {actionNotice}
          </div>
        )}
        {actionError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((r) => (
              <div key={r} className="h-12 bg-[#F1F5F9] rounded-xl animate-pulse" />
            ))}
          </div>
        ) : pagedComplaints.length === 0 ? (
          <div className="p-8 sm:p-10 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <p className="font-display text-sm font-bold text-[#0F172A] mb-1">
              No matching complaints found
            </p>
            <p className="text-xs text-[#64748B]">
              Try adjusting your search or filter selections.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Stacked Cards */}
            <div className="md:hidden divide-y divide-[#F1F5F9]">
              {pagedComplaints.map((c) => {
                const isBusy = busyId === c.id;
                return (
                  <div key={c.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B4F32]">
                        {c.trackingId}
                      </span>
                      <StatusLabel status={c.status} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-[#0F172A] break-words">
                        {c.title}
                      </h4>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {c.assignedDepartmentName || c.category}
                      </div>
                    </div>
                    <div className="text-xs text-[#475569] break-words">
                      <span className="font-semibold text-[#0F172A]">{c.studentName}</span>{' '}
                      <span className="text-[#64748B] break-all">
                        ({c.studentIdNumber || c.studentEmail})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <PriorityLabel priority={c.priority} />
                      <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
                        {formatDateTime(c.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectComplaintForManage(c.id)}
                        className="inline-flex items-center justify-center gap-1 px-3 min-h-[38px] text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] rounded-xl transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                      {c.status !== 'Under Review' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickStatus(c, 'Under Review')}
                          className="px-3 min-h-[38px] text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Review
                        </button>
                      )}
                      {c.status !== 'Resolved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickStatus(c, 'Resolved')}
                          className="px-3 min-h-[38px] text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                      {canDeleteComplaint && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(c)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-xl shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-6">Complaint ID</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Department &amp; Category</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {pagedComplaints.map((c) => {
                    const isBusy = busyId === c.id;
                    return (
                      <tr key={c.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3.5 px-6 font-mono text-xs font-bold text-[#0B4F32] whitespace-nowrap">
                          {c.trackingId}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-xs font-semibold text-[#0F172A]">{c.studentName}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {c.studentIdNumber || c.studentEmail}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[200px]">
                          <div className="text-xs font-semibold text-[#0F172A] truncate max-w-xs">
                            {c.title}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {c.assignedDepartmentName || c.category}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap">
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] hover:bg-[#D1FAE5] rounded-lg transition-colors cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Details
                            </button>
                            {c.status !== 'Under Review' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatus(c, 'Under Review')}
                                className="px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                Review
                              </button>
                            )}
                            {c.status !== 'Resolved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatus(c, 'Resolved')}
                                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                Resolve
                              </button>
                            )}
                            {canDeleteComplaint && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteTarget(c)}
                                title={`Delete complaint ${c.trackingId}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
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
              <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#64748B]">
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex-1 sm:flex-initial px-3.5 min-h-[38px] rounded-lg bg-white border border-[#E2E8F0] font-semibold text-[#0F172A] disabled:opacity-45 hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="flex-1 sm:flex-initial px-3.5 min-h-[38px] rounded-lg bg-white border border-[#E2E8F0] font-semibold text-[#0F172A] disabled:opacity-45 hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <ComplaintDeleteModal
        complaint={deleteTarget}
        mode="soft"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
