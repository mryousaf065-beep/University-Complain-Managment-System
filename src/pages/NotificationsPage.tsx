import { useMemo, useState } from 'react';
import { ArrowRight, Bell, Check, CheckCircle2, Clock } from 'lucide-react';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { formatDateTime } from '../lib/format';
import { markAllNotificationsRead, markNotificationRead } from '../lib/ucmsService';
import type { ComplaintRecord, NotificationRecord } from '../types/ucms';

interface NotificationsPageProps {
  isAdmin: boolean;
  notifications: NotificationRecord[];
  complaints: ComplaintRecord[];
  onInspectComplaint: (trackingId: string) => void;
  onSelectComplaintForManage: (complaintId: string) => void;
  onDataRefresh?: () => void;
}

export function NotificationsPage({
  isAdmin,
  notifications,
  complaints,
  onInspectComplaint,
  onSelectComplaintForManage,
  onDataRefresh,
}: NotificationsPageProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.isRead).map((n) => n.id),
    [notifications],
  );

  const visibleNotifications = useMemo(
    () =>
      filterMode === 'unread' ? notifications.filter((n) => !n.isRead) : notifications,
    [notifications, filterMode],
  );

  const pendingQueue = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.status === 'Submitted' ||
          c.status === 'Pending' ||
          c.status === 'Under Review' ||
          c.status === 'In Progress',
      ),
    [complaints],
  );

  if (isAdmin) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0B4F32] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Admin Triage Alerts
              </h2>
              <p className="text-xs text-[#64748B]">
                Live feed of Submitted, Pending, Under Review, and In Progress student complaints.
              </p>
            </div>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs font-bold text-[#B45309] font-mono tabular-nums self-start sm:self-auto shrink-0">
            {pendingQueue.length} active cases
          </span>
        </div>

        {pendingQueue.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center shadow-xs">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-bold text-[#0F172A]">
              All caught up!
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              There are no pending or active review complaints awaiting administrative action.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#F1F5F9] overflow-hidden shadow-xs">
            {pendingQueue.map((c) => (
              <div
                key={c.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0B4F32]">{c.trackingId}</span>
                    <StatusLabel status={c.status} />
                    <PriorityLabel priority={c.priority} />
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(c.createdAt)}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#0F172A] break-words sm:truncate">{c.title}</div>
                  <div className="text-xs text-[#64748B] break-words">
                    Submitted by <span className="font-medium text-[#0F172A]">{c.studentName}</span> &middot; {c.category}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectComplaintForManage(c.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#ECFDF5] text-xs font-semibold text-[#0B4F32] hover:bg-[#D1FAE5] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Review Case
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0B4F32] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              My Notifications
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {unreadIds.length} unread update{unreadIds.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#F1F5F9] rounded-xl">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                filterMode === 'all' ? 'bg-white text-[#0B4F32] shadow-xs' : 'text-[#475569]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                filterMode === 'unread' ? 'bg-white text-[#0B4F32] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Unread
            </button>
          </div>

          {unreadIds.length > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead(unreadIds).then(() => onDataRefresh?.())}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {visibleNotifications.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center shadow-xs">
          <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0B4F32] flex items-center justify-center">
            <Bell className="w-6 h-6" />
          </div>
          <p className="font-display text-base font-bold text-[#0F172A]">
            {filterMode === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            You will be notified here whenever an administrator updates or routes your complaints.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#F1F5F9] overflow-hidden shadow-xs">
          {visibleNotifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 transition-colors ${
                notif.isRead ? 'bg-white' : 'bg-[#ECFDF5]/45'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (!notif.isRead) void markNotificationRead(notif.id).then(() => onDataRefresh?.());
                  onInspectComplaint(notif.trackingId);
                }}
                className="text-left flex-1 min-w-0 cursor-pointer space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-[#0B4F32]">{notif.trackingId}</span>
                  <StatusLabel status={notif.newStatus} />
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {formatDateTime(notif.createdAt)}
                  </span>
                </div>
                <div className="font-semibold text-sm text-[#0F172A] break-words">{notif.title}</div>
                <p className="text-xs text-[#475569] leading-relaxed break-words">{notif.message}</p>
              </button>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(notif.id).then(() => onDataRefresh?.())}
                    className="px-3 min-h-[38px] rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0B4F32] hover:bg-[#ECFDF5] cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onInspectComplaint(notif.trackingId)}
                  className="inline-flex items-center gap-1 px-3.5 min-h-[38px] rounded-xl bg-[#ECFDF5] text-xs font-semibold text-[#0B4F32] hover:bg-[#D1FAE5] cursor-pointer"
                >
                  Open
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
