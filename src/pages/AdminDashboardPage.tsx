import { useMemo, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Search, XCircle } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import { updateComplaintByAdmin } from '../lib/ucmsService';
import {
  COMPLAINT_CATEGORIES,
  type AppView,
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
  onNavigate: (view: AppView) => void;
  onSelectComplaintForManage: (complaintId: string) => void;
  onDataRefresh?: () => void;
}

export function AdminDashboardPage({
  complaints,
  departments,
  adminProfile,
  studentsCount,
  loading,
  onNavigate,
  onSelectComplaintForManage,
  onDataRefresh,
}: AdminDashboardPageProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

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

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cat of COMPLAINT_CATEGORIES) counts.set(cat, 0);
    for (const c of complaints) {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    }
    return COMPLAINT_CATEGORIES.map((cat) => ({
      category: cat,
      count: counts.get(cat) || 0,
    })).sort((a, b) => b.count - a.count);
  }, [complaints]);

  const maxCategoryCount = Math.max(1, ...categoryBreakdown.map((item) => item.count));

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
          complaint.adminRemarks ||
          `Status moved to ${targetStatus} by administrator.`,
      });
      onDataRefresh?.();
      setActionNotice(`${complaint.trackingId} moved to ${targetStatus}.`);
    } catch (err) {
      setActionError(formatErrorMessage(err, 'Unable to update complaint status.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Live Statistics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 border border-slate-200 bg-white rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Total Complaints</div>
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
        <div className="p-4">
          <div className="text-xs text-slate-500">Rejected</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-red-700 mt-1">
            {stats.rejected}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Registered Students</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1">
            {studentsCount}
          </div>
        </div>
      </div>

      {/* Category Distribution & Departments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Volume by Category
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {complaints.length} total cases
            </span>
          </div>

          <div className="space-y-3.5">
            {categoryBreakdown.map((item) => {
              const pct = Math.round((item.count / maxCategoryCount) * 100);
              return (
                <div key={item.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-500">{item.count}</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 rounded-full transition-all"
                      style={{ width: `${item.count === 0 ? 0 : Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Active Departments
            </h2>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {departments.map((dept) => (
              <div key={dept.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">{dept.name}</div>
                  <div className="text-xs text-slate-500 truncate">{dept.contactOffice}</div>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {dept.slaHours}h SLA
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Incoming Queue with Direct Status Controls */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Recent Submissions &amp; Quick Triage
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('admin-complaints')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            Full Complaint Manager
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {actionNotice && (
          <div className="mx-5 mt-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {actionNotice}
          </div>
        )}
        {actionError && (
          <div className="mx-5 mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 break-words overflow-hidden">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((r) => (
              <div key={r} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900 mb-1">No complaints recorded yet</p>
            <p className="text-xs text-slate-500">
              Incoming student complaints will appear here automatically in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Tracking ID</th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Issue</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Submitted</th>
                  <th className="py-2.5 px-5 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {complaints.slice(0, 10).map((c) => {
                  const isBusy = busyId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {c.trackingId}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-900">{c.studentName}</div>
                        <div className="text-xs text-slate-500">
                          {c.studentIdNumber || c.studentEmail}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="text-sm font-medium text-slate-900 truncate max-w-xs">
                          {c.title}
                        </div>
                        <div className="text-xs text-slate-500">{c.category}</div>
                      </td>
                      <td className="py-3 px-4">
                        <PriorityLabel priority={c.priority} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateTime(c.createdAt)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {c.status !== 'Under Review' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(c, 'Under Review')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Search className="w-3 h-3" />
                              Review
                            </button>
                          )}
                          {c.status !== 'Resolved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(c, 'Resolved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Resolve
                            </button>
                          )}
                          {c.status !== 'Rejected' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(c, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectComplaintForManage(c.id)}
                            className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
