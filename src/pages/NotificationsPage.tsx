import { useMemo, useState } from 'react';
import { ArrowRight, Bell, Check, Clock } from 'lucide-react';
import { IllustrationImage } from '../components/IllustrationImage';
import { PriorityLabel, StatusLabel } from '../components/StatusBadge';
import { KUST_ARTWORK } from '../lib/artwork';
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
      complaints.filter((c) => c.status === 'Pending' || c.status === 'Under Review'),
    [complaints],
  );

  if (isAdmin) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#6941C6] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#24213A]">
                Admin Triage Alerts
              </h2>
              <p className="text-xs text-[#77748B]">
                Live feed of Pending and Under Review student submissions requiring attention.
              </p>
            </div>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-[#FFF0EE] text-xs font-bold text-[#C53030] font-mono tabular-nums self-start sm:self-auto">
            {pendingQueue.length} active cases
          </span>
        </div>

        {pendingQueue.length === 0 ? (
          <div className="bg-white border border-[#EAE6F8] rounded-2xl p-10 text-center shadow-xs">
            <div className="w-44 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
              <IllustrationImage
                src={KUST_ARTWORK.emptyState}
                alt="All admin alerts clear illustration"
                fallbackTitle="Inbox Clear"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="font-display text-base font-bold text-[#24213A]">
              All caught up!
            </p>
            <p className="text-xs text-[#77748B] mt-1">
              There are no pending or active review complaints awaiting administrative action.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#EAE6F8] rounded-2xl divide-y divide-[#F0ECFA] overflow-hidden shadow-xs">
            {pendingQueue.map((c) => (
              <div
                key={c.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8F7FC] transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#6941C6]">{c.trackingId}</span>
                    <StatusLabel status={c.status} />
                    <PriorityLabel priority={c.priority} />
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#77748B] tabular-nums">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(c.createdAt)}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#24213A] truncate">{c.title}</div>
                  <div className="text-xs text-[#77748B]">
                    Submitted by <span className="font-medium text-[#24213A]">{c.studentName}</span> · {c.category}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectComplaintForManage(c.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3EEFF] text-xs font-semibold text-[#6941C6] hover:bg-[#E7DCFF] whitespace-nowrap shrink-0 cursor-pointer"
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
    <div className="space-y-6">
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#6941C6] flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#24213A]">
              My Notifications
            </h2>
            <p className="text-xs text-[#77748B] tabular-nums">
              {unreadIds.length} unread update{unreadIds.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#F3EEFF] rounded-xl">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filterMode === 'all' ? 'bg-white text-[#6941C6] shadow-xs' : 'text-[#5C5873]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filterMode === 'unread' ? 'bg-white text-[#6941C6] shadow-xs' : 'text-[#5C5873]'
              }`}
            >
              Unread
            </button>
          </div>

          {unreadIds.length > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead(unreadIds).then(() => onDataRefresh?.())}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6941C6] to-[#9061F9] text-white text-xs font-semibold hover:brightness-105 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {visibleNotifications.length === 0 ? (
        <div className="bg-white border border-[#EAE6F8] rounded-2xl p-10 text-center shadow-xs">
          <div className="w-44 aspect-[4/3] mx-auto mb-4 rounded-2xl overflow-hidden border border-[#EAE6F8] bg-[#F8F7FC]">
            <IllustrationImage
              src={KUST_ARTWORK.emptyState}
              alt="No notifications empty state illustration"
              fallbackTitle="No Notifications"
              className="w-full h-full object-cover"
            />
          </div>
          <p className="font-display text-base font-bold text-[#24213A]">
            {filterMode === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="text-xs text-[#77748B] mt-1">
            You will be notified here whenever an administrator updates or routes your complaints.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#EAE6F8] rounded-2xl divide-y divide-[#F0ECFA] overflow-hidden shadow-xs">
          {visibleNotifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                notif.isRead ? 'bg-white' : 'bg-[#F3EEFF]/45'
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
                  <span className="font-mono font-bold text-[#6941C6]">{notif.trackingId}</span>
                  <StatusLabel status={notif.newStatus} />
                  <span className="text-[11px] text-[#77748B] tabular-nums">
                    {formatDateTime(notif.createdAt)}
                  </span>
                </div>
                <div className="font-semibold text-sm text-[#24213A]">{notif.title}</div>
                <p className="text-xs text-[#5C5873] leading-relaxed">{notif.message}</p>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(notif.id).then(() => onDataRefresh?.())}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E1F2] text-xs font-semibold text-[#6941C6] hover:bg-[#F3EEFF] cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onInspectComplaint(notif.trackingId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F3EEFF] text-xs font-semibold text-[#6941C6] hover:bg-[#E7DCFF] cursor-pointer"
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
