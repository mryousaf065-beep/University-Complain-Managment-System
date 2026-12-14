import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderKanban,
  HelpCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { StatusDonutChart } from '../components/AnalyticsCharts';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
import { formatDateTime } from '../lib/format';
import { markAllNotificationsRead, markNotificationRead } from '../lib/ucmsService';
import {
  COMPLAINT_STATUSES,
  DEFAULT_DEPARTMENTS,
  type AppView,
  type ComplaintRecord,
  type ComplaintStatus,
  type NotificationRecord,
} from '../types/ucms';

interface StudentDashboardPageProps {
  complaints: ComplaintRecord[];
  notifications: NotificationRecord[];
  loading: boolean;
  externalSearch?: string;
  onNavigate: (view: AppView) => void;
  onInspectComplaint: (trackingId: string) => void;
  onDataRefresh?: () => void;
}

export function StudentDashboardPage({
  complaints,
  notifications,
  loading,
  externalSearch = '',
  onNavigate,
  onInspectComplaint,
  onDataRefresh,
}: StudentDashboardPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [searchQuery, setSearchQuery] = useState(externalSearch);

  useEffect(() => {
    setSearchQuery(externalSearch);
  }, [externalSearch]);

  const stats = useMemo(() => {
    const counts = { total: complaints.length, pending: 0, underReview: 0, resolved: 0, rejected: 0 };
    for (const c of complaints) {
      if (c.status === 'Pending') counts.pending++;
      else if (c.status === 'Under Review') counts.underReview++;
      else if (c.status === 'Resolved') counts.resolved++;
      else if (c.status === 'Rejected') counts.rejected++;
    }
    return counts;
  }, [complaints]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (q) {
        return (
          c.trackingId.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [complaints, statusFilter, searchQuery]);

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.isRead).map((n) => n.id),
    [notifications],
  );

  // Recent activity timeline derived from real notifications + recent complaints
  const recentActivity = useMemo(() => {
    if (notifications.length > 0) {
      return notifications.slice(0, 4).map((n) => ({
        id: n.id,
        trackingId: n.trackingId,
        title: n.title,
        detail: n.message,
        status: n.newStatus,
        time: formatDateTime(n.createdAt),
      }));
    }
    return complaints.slice(0, 4).map((c) => ({
      id: c.id,
      trackingId: c.trackingId,
      title: c.title,
      detail: c.assignedDepartmentName
        ? `Assigned to ${c.assignedDepartmentName}`
        : `Submitted under ${c.category}`,
      status: c.status,
      time: formatDateTime(c.updatedAt || c.createdAt),
    }));
  }, [notifications, complaints]);

  const kpiCards = [
    {
      label: 'Total Complaints',
      value: stats.total,
      subtitle: 'All submitted grievances',
      icon: FolderKanban,
      gradient: 'from-[#6941C6] to-[#9061F9]',
      shadow: 'shadow-[#6941C6]/20',
    },
    {
      label: 'Pending',
      value: stats.pending,
      subtitle: 'Awaiting initial triage',
      icon: Clock,
      gradient: 'from-[#FF786B] to-[#F25C69]',
      shadow: 'shadow-[#FF786B]/20',
    },
    {
      label: 'Under Review',
      value: stats.underReview,
      subtitle: 'Active department review',
      icon: Search,
      gradient: 'from-[#21B8A6] to-[#129686]',
      shadow: 'shadow-[#21B8A6]/20',
    },
    {
      label: 'Resolved',
      value: stats.resolved,
      subtitle: stats.rejected > 0 ? `${stats.rejected} closed/rejected` : 'Completed resolutions',
      icon: CheckCircle2,
      gradient: 'from-[#845EF7] to-[#5B35B5]',
      shadow: 'shadow-[#845EF7]/20',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 4 Colorful Gradient Statistics Cards */}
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

      {/* Middle Bento Grid: Status Overview + Quick Submit + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Status Overview Chart */}
        <section className="lg:col-span-5 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-bold text-[#24213A]">
                Complaint Status Overview
              </h2>
              <p className="text-xs text-[#77748B] mt-0.5">Live breakdown across your submissions</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('student-complaints')}
              className="text-xs font-semibold text-[#6941C6] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <StatusDonutChart complaints={complaints} />
        </section>

        {/* Recent Activity Timeline */}
        <section className="lg:col-span-4 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#24213A]">
                Recent Activity
              </h2>
              <p className="text-xs text-[#77748B] mt-0.5">Latest status updates &amp; logs</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#6941C6] hover:underline cursor-pointer"
            >
              Alerts
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <Sparkles className="w-6 h-6 text-[#9061F9] mb-2" />
              <p className="text-xs font-medium text-[#24213A]">No recent activity yet</p>
              <p className="text-[11px] text-[#77748B] mt-1">
                Updates appear automatically once you file a grievance.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {recentActivity.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onInspectComplaint(item.trackingId)}
                  className="w-full text-left p-3 rounded-xl bg-[#F8F7FC] hover:bg-[#F3EEFF] border border-[#EAE6F8] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-[11px] font-bold text-[#6941C6]">
                      {item.trackingId}
                    </span>
                    <StatusLabel status={item.status} />
                  </div>
                  <div className="text-xs font-semibold text-[#24213A] truncate">{item.title}</div>
                  <div className="text-[11px] text-[#77748B] truncate mt-0.5">{item.detail}</div>
                  <div className="text-[10px] font-mono text-[#77748B] mt-1 tabular-nums">
                    {item.time}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Quick Submission & Campus Help Card */}
        <section className="lg:col-span-3 flex flex-col gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-[#F3EEFF] via-white to-[#E6FAF7] border border-[#E2D6FC] p-5 flex-1 flex flex-col justify-between">
            <div>
              <div className="rounded-xl overflow-hidden bg-white border border-[#EAE6F8] aspect-[16/9] mb-4">
                <IllustrationImage
                  src={KUST_ARTWORK.studentBanner}
                  alt="Student filing complaint desk illustration"
                  fallbackTitle="Quick Complaint Filing"
                  className="w-full h-full object-cover"
                />
              </div>
              <h3 className="font-display text-base font-bold text-[#24213A]">
                Quick Complaint Submission
              </h3>
              <p className="text-xs text-[#5C5873] mt-1 leading-relaxed">
                Need academic, hostel, IT, or fee assistance? Log a case and get an instant tracking ID.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('submit-complaint')}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm transition-all cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              File New Complaint
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[#EAE6F8] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#24213A] mb-1.5">
              <HelpCircle className="w-4 h-4 text-[#21B8A6]" />
              <span>Campus Desk SLA Info</span>
            </div>
            <p className="text-[11px] text-[#77748B] leading-relaxed">
              IT Helpdesk responds within <span className="font-semibold text-[#24213A]">{DEFAULT_DEPARTMENTS[7].slaHours}h</span>; Exam &amp; Hostel desks within <span className="font-semibold text-[#24213A]">24h</span>.
            </p>
          </div>
        </section>
      </div>

      {/* Unread Real-Time Alerts Banner (when present) */}
      {notifications.length > 0 && (
        <section className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#EAE6F8] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F3EEFF] flex items-center justify-center text-[#6941C6]">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#24213A]">
                  Real-Time Status Notifications
                </h2>
                <p className="text-[11px] text-[#77748B]">
                  {unreadIds.length > 0
                    ? `${unreadIds.length} unread update${unreadIds.length > 1 ? 's' : ''}`
                    : 'All notifications read'}
                </p>
              </div>
            </div>
            {unreadIds.length > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(unreadIds).then(() => onDataRefresh?.())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3EEFF] text-xs font-semibold text-[#6941C6] hover:bg-[#E7DCFF] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-[#F0ECFA] max-h-60 overflow-y-auto">
            {notifications.slice(0, 5).map((notif) => (
              <div
                key={notif.id}
                className={`px-6 py-3.5 flex items-start justify-between gap-4 transition-colors ${
                  notif.isRead ? 'bg-white' : 'bg-[#F3EEFF]/45'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!notif.isRead) void markNotificationRead(notif.id).then(() => onDataRefresh?.());
                    onInspectComplaint(notif.trackingId);
                  }}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#77748B] mb-1">
                    <span className="font-mono text-[#6941C6] font-bold">
                      {notif.trackingId}
                    </span>
                    <StatusLabel status={notif.newStatus} />
                    <span className="tabular-nums">{formatDateTime(notif.createdAt)}</span>
                  </div>
                  <p className="text-sm text-[#24213A] truncate">{notif.message}</p>
                </button>
                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(notif.id).then(() => onDataRefresh?.())}
                    className="text-xs font-semibold text-[#6941C6] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Complaints Table */}
      <section className="bg-white border border-[#EAE6F8] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#EAE6F8] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#77748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracking ID or title..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#E5E1F2] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 bg-[#F3EEFF]/70 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center max-w-md mx-auto">
            <div className="w-48 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
              <IllustrationImage
                src={KUST_ARTWORK.emptyState}
                alt="No complaints empty state illustration"
                fallbackTitle="No Complaints Yet"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="font-display text-base font-bold text-[#24213A] mb-1">
              {complaints.length === 0
                ? 'No complaints submitted yet'
                : 'No complaints match your filter'}
            </p>
            <p className="text-xs text-[#77748B] mb-5 leading-relaxed">
              {complaints.length === 0
                ? 'Register your first campus grievance to receive a unique tracking ID and live updates.'
                : 'Try clearing your search query or switching status tabs.'}
            </p>
            {complaints.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('submit-complaint')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm transition-all cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                Submit First Complaint
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6F8] bg-[#F8F7FC] text-xs font-semibold text-[#77748B]">
                  <th className="py-3 px-6">Tracking ID</th>
                  <th className="py-3 px-4">Title &amp; Category</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECFA] text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8F7FC]/90 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs font-bold text-[#6941C6] whitespace-nowrap">
                      {c.trackingId}
                    </td>
                    <td className="py-3.5 px-4 min-w-[220px]">
                      <div className="font-semibold text-[#24213A] truncate max-w-xs">{c.title}</div>
                      <div className="text-xs text-[#77748B]">{c.category}</div>
                      {c.adminRemarks && (
                        <div className="text-xs text-[#5C5873] mt-1 truncate max-w-xs">
                          Remark: {c.adminRemarks}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <PriorityLabel priority={c.priority} />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-[#5C5873] whitespace-nowrap">
                      {c.assignedDepartmentName || 'Pending Assignment'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#77748B] tabular-nums whitespace-nowrap">
                      {formatDateTime(c.createdAt)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectComplaint(c.trackingId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EEFF] text-xs font-semibold text-[#6941C6] hover:bg-[#E7DCFF] whitespace-nowrap cursor-pointer"
                      >
                        Track
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
