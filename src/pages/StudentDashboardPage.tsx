import { useMemo, useState } from 'react';
import { Bell, Check, FilePlus2, Search } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime } from '../lib/format';
import { markAllNotificationsRead, markNotificationRead } from '../lib/ucmsService';
import {
  COMPLAINT_STATUSES,
  type AppView,
  type ComplaintRecord,
  type ComplaintStatus,
  type NotificationRecord,
} from '../types/ucms';

interface StudentDashboardPageProps {
  complaints: ComplaintRecord[];
  notifications: NotificationRecord[];
  loading: boolean;
  onNavigate: (view: AppView) => void;
  onInspectComplaint: (trackingId: string) => void;
  onDataRefresh?: () => void;
}

export function StudentDashboardPage({
  complaints,
  notifications,
  loading,
  onNavigate,
  onInspectComplaint,
  onDataRefresh,
}: StudentDashboardPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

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

  return (
    <div className="space-y-8">
      {/* Real-Time Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 border border-slate-200 bg-white rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Total Submitted</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1">
            {stats.total}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Pending</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-amber-700 mt-1">
            {stats.pending}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Under Review</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-blue-700 mt-1">
            {stats.underReview}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Resolved</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-emerald-700 mt-1">
            {stats.resolved}
          </div>
        </div>
        <div className="p-4 col-span-2 md:col-span-1">
          <div className="text-xs text-slate-500">Rejected</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-red-700 mt-1">
            {stats.rejected}
          </div>
        </div>
      </div>

      {/* Real-Time Notifications Section */}
      {notifications.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Real-Time Status Notifications
              </h2>
              {unreadIds.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-blue-700">
                  · {unreadIds.length} unread
                </span>
              )}
            </div>
            {unreadIds.length > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(unreadIds).then(() => onDataRefresh?.())}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
            {notifications.slice(0, 6).map((notif) => (
              <div
                key={notif.id}
                className={`px-5 py-3 flex items-start justify-between gap-4 transition-colors ${
                  notif.isRead ? 'bg-white' : 'bg-blue-50/40'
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
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
                    <span className="font-mono text-slate-900 font-medium">
                      {notif.trackingId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <StatusLabel status={notif.newStatus} />
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(notif.createdAt)}</span>
                  </div>
                  <p className="text-sm text-slate-700 truncate">{notif.message}</p>
                </button>
                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(notif.id).then(() => onDataRefresh?.())}
                    className="text-xs text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Complaints Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', ...COMPLAINT_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracking ID or title..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900 mb-1">
              {complaints.length === 0
                ? 'No complaints submitted yet'
                : 'No complaints match your filter'}
            </p>
            <p className="text-xs text-slate-500 mb-5">
              {complaints.length === 0
                ? 'Register your first campus grievance to receive a unique tracking ID and live updates.'
                : 'Try clearing the search query or switching status tabs.'}
            </p>
            {complaints.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('submit-complaint')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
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
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Tracking ID</th>
                  <th className="py-2.5 px-4">Title &amp; Category</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">Submitted</th>
                  <th className="py-2.5 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {c.trackingId}
                    </td>
                    <td className="py-3 px-4 min-w-[220px]">
                      <div className="font-medium text-slate-900 truncate max-w-xs">{c.title}</div>
                      <div className="text-xs text-slate-500">{c.category}</div>
                      {c.adminRemarks && (
                        <div className="text-xs text-slate-600 mt-1 truncate max-w-xs">
                          Remark: {c.adminRemarks}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <PriorityLabel priority={c.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {c.assignedDepartmentName || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(c.createdAt)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectComplaint(c.trackingId)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                      >
                        Track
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
