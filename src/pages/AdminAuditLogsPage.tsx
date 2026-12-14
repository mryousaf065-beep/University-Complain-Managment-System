import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Lock, RefreshCw, Search } from 'lucide-react';
import { formatDateTime, formatErrorMessage } from '../lib/format';
import { fetchAdminAuditLogs } from '../lib/ucmsService';
import type { AdminAuditLogRecord } from '../types/ucms';

const ACTION_FILTERS = [
  'All',
  'STUDENT_UPDATED',
  'STUDENT_SUSPENDED',
  'STUDENT_ACTIVATED',
  'STUDENT_PASSWORD_RESET',
  'STUDENT_REMOVED',
  'STUDENT_RESTORED',
  'STUDENT_DELETED',
  'COMPLAINT_UPDATED',
  'COMPLAINT_RESOLVED',
  'COMPLAINT_DELETED',
  'ADMIN_CREATED',
  'ADMIN_UPDATED',
  'ADMIN_ROLE_CHANGED',
  'ADMIN_ACTIVATED',
  'ADMIN_DEACTIVATED',
  'ADMIN_DELETED',
  'DEPARTMENT_CREATED',
  'DEPARTMENT_UPDATED',
  'SETTINGS_UPDATED',
] as const;

function parseJsonSummary(raw: string): [string, string][] {
  if (!raw || raw === '{}') return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return Object.entries(parsed).map(([k, v]) => [k, String(v ?? '')]);
  } catch {
    return [];
  }
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [actionFilter, setActionFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAuditLogs(actionFilter);
      setLogs(data);
    } catch (err) {
      setError(formatErrorMessage(err, 'Unable to load administrative activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.adminName.toLowerCase().includes(q) ||
        l.adminEmail.toLowerCase().includes(q) ||
        l.targetLabel.toLowerCase().includes(q) ||
        l.actionType.toLowerCase().includes(q),
    );
  }, [logs, searchQuery]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#0B4F32] shrink-0" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Administrative Activity &amp; Audit Logs
            </h2>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Chronological security log of student, complaint, department, and role changes.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#0B4F32] self-start lg:self-auto">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          Immutable Audit Trail (Read-Only)
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by admin, target, or action..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="flex-1 sm:flex-initial min-h-[40px] px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          >
            {ACTION_FILTERS.map((a) => (
              <option key={a} value={a}>
                {a === 'All' ? 'All Action Types' : a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-[#0B4F32] bg-[#ECFDF5] border border-[#A7F3D0] hover:bg-[#D1FAE5] rounded-xl shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#B91C1C] break-words">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-[#F1F5F9] rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 sm:p-10 text-center text-sm text-[#64748B]">
            No administrative audit events recorded yet for this filter.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {filtered.map((log) => {
              const prevPairs = parseJsonSummary(log.previousValues);
              const nextPairs = parseJsonSummary(log.updatedValues);
              const isDanger =
                log.actionType.includes('DELETED') ||
                log.actionType.includes('REMOVED') ||
                log.actionType.includes('DEACTIVATED');
              const isWarning = log.actionType.includes('SUSPENDED');
              const isSuccess =
                log.actionType.includes('RESTORED') || log.actionType.includes('ACTIVATED');
              return (
                <div
                  key={log.id}
                  className="p-4 sm:p-5 hover:bg-[#F8FAFC] transition-colors flex flex-col lg:flex-row lg:items-start justify-between gap-3.5 sm:gap-4"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold ${
                          isDanger
                            ? 'bg-[#FEF2F2] text-[#B91C1C]'
                            : isWarning
                              ? 'bg-[#FFF7ED] text-[#C2410C]'
                              : isSuccess
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#F0FDFA] text-[#0F766E]'
                        }`}
                      >
                        {log.actionType}
                      </span>
                      <span className="text-xs font-semibold text-[#0F172A] break-words">
                        {log.targetLabel}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        ({log.targetType})
                      </span>
                    </div>

                    <div className="text-xs text-[#475569] break-words">
                      Performed by <span className="font-semibold text-[#0F172A]">{log.adminName}</span>{' '}
                      <span className="text-[#64748B] break-all">({log.adminEmail})</span>
                    </div>

                    {(prevPairs.length > 0 || nextPairs.length > 0) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-[11px]">
                        {prevPairs.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                            <div className="font-semibold text-[#64748B] mb-1">Previous Values</div>
                            <div className="space-y-0.5 text-[#475569]">
                              {prevPairs.map(([k, v]) => (
                                <div key={k} className="break-all">
                                  <span className="font-mono text-[#64748B]">{k}:</span> {v || '—'}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {nextPairs.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0]">
                            <div className="font-semibold text-[#0B4F32] mb-1">Updated Values</div>
                            <div className="space-y-0.5 text-[#0F172A]">
                              {nextPairs.map(([k, v]) => (
                                <div key={k} className="break-all">
                                  <span className="font-mono text-[#0B4F32]">{k}:</span> {v || '—'}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="text-xs font-mono tabular-nums text-[#64748B] whitespace-nowrap shrink-0">
                    {formatDateTime(log.createdAt)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
