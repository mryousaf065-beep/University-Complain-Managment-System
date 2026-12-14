import { useMemo } from 'react';
import { toMillis } from '../lib/format';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  type ComplaintPriority,
  type ComplaintRecord,
  type ComplaintStatus,
} from '../types/ucms';

interface ComplaintsChartProps {
  complaints: ComplaintRecord[];
}

const STATUS_COLORS: Record<ComplaintStatus, string> = {
  Submitted: '#2563EB',
  Pending: '#D97706',
  'Under Review': '#0F766E',
  'In Progress': '#0B4F32',
  Resolved: '#059669',
  Rejected: '#DC2626',
};

const PRIORITY_COLORS: Record<ComplaintPriority, string> = {
  Low: '#64748B',
  Medium: '#0F766E',
  High: '#D97706',
  Urgent: '#DC2626',
};

export function ComplaintsOverTimeChart({ complaints }: ComplaintsChartProps) {
  const series = useMemo(() => {
    const dayMap = new Map<string, { label: string; count: number; ts: number }>();
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
      dayMap.set(key, { label, count: 0, ts: d.getTime() });
    }

    for (const c of complaints) {
      const d = new Date(toMillis(c.createdAt));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const existing = dayMap.get(key);
      if (existing) {
        existing.count += 1;
      }
    }

    return Array.from(dayMap.values());
  }, [complaints]);

  const maxCount = Math.max(1, ...series.map((s) => s.count));
  const width = 520;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = series.map((item, idx) => {
    const x = padX + (series.length <= 1 ? usableW / 2 : (idx / (series.length - 1)) * usableW);
    const y = padY + usableH - (item.count / maxCount) * usableH;
    return { ...item, x, y };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + usableH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + usableH).toFixed(1)} Z`
      : '';

  const recentTotal = series.reduce((sum, item) => sum + item.count, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-[#64748B]">
        <span>7-day live submission velocity</span>
        <span className="font-mono tabular-nums font-semibold text-[#0B4F32]">
          {recentTotal} in last 7 days
        </span>
      </div>
      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 sm:h-44" role="img" aria-label="Complaints over time line chart">
          <defs>
            <linearGradient id="kustAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B4F32" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0B4F32" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((ratio) => {
            const y = padY + usableH * (1 - ratio);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="4 4"
              />
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#kustAreaGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#0B4F32"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {points.map((pt) => (
            <g key={pt.label}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r="4.5"
                fill="#FFFFFF"
                stroke="#0B4F32"
                strokeWidth="2.5"
              />
              <text
                x={pt.x}
                y={height - 4}
                textAnchor="middle"
                fill="#64748B"
                fontSize="10"
                fontFamily="DM Sans, sans-serif"
              >
                {pt.label}
              </text>
              {pt.count > 0 && (
                <text
                  x={pt.x}
                  y={Math.max(12, pt.y - 10)}
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.count}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function StatusDonutChart({ complaints }: ComplaintsChartProps) {
  const counts = useMemo(() => {
    const map: Record<ComplaintStatus, number> = {
      Submitted: 0,
      Pending: 0,
      'Under Review': 0,
      'In Progress': 0,
      Resolved: 0,
      Rejected: 0,
    };
    for (const c of complaints) {
      map[c.status] = (map[c.status] || 0) + 1;
    }
    return map;
  }, [complaints]);

  const total = complaints.length;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  const segments = (Object.keys(STATUS_COLORS) as ComplaintStatus[])
    .filter((status) => status !== 'Pending' || counts.Pending > 0)
    .map((status) => ({
      status,
      count: counts[status],
      color: STATUS_COLORS[status],
    }));

  let runningOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
      <div className="relative w-32 h-32 sm:w-36 sm:h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" role="img" aria-label="Complaint status breakdown donut chart">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="16" />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null;
              const segLen = (seg.count / total) * circumference;
              const offset = runningOffset;
              runningOffset += segLen;
              return (
                <circle
                  key={seg.status}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${segLen} ${circumference - segLen}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
            {total}
          </span>
          <span className="text-[11px] font-medium text-[#64748B]">Total</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.status} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-[#0F172A] truncate">{seg.status}</span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                <span className="font-semibold text-[#0F172A]">{seg.count}</span>
                <span className="text-[#64748B] w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DepartmentCategoryChart({ complaints }: ComplaintsChartProps) {
  const rows = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of COMPLAINT_CATEGORIES) map.set(cat, 0);
    for (const c of complaints) {
      map.set(c.category, (map.get(c.category) || 0) + 1);
    }
    return COMPLAINT_CATEGORIES.map((cat, idx) => ({
      name: cat,
      count: map.get(cat) || 0,
      color: ['#0B4F32', '#0F766E', '#0F172A', '#D97706', '#2563EB'][idx % 5],
    })).sort((a, b) => b.count - a.count);
  }, [complaints]);

  const maxCount = Math.max(1, ...rows.map((r) => r.count));

  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const pct = Math.round((row.count / maxCount) * 100);
        return (
          <div key={row.name}>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-[#0F172A] truncate pr-2">{row.name}</span>
              <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                {row.count}
              </span>
            </div>
            <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${row.count === 0 ? 0 : Math.max(5, pct)}%`,
                  backgroundColor: row.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PriorityDistributionChart({ complaints }: ComplaintsChartProps) {
  const counts = useMemo(() => {
    const map: Record<ComplaintPriority, number> = {
      Low: 0,
      Medium: 0,
      High: 0,
      Urgent: 0,
    };
    for (const c of complaints) {
      map[c.priority] = (map[c.priority] || 0) + 1;
    }
    return map;
  }, [complaints]);

  const total = complaints.length;

  return (
    <div className="space-y-4">
      <div className="h-3 w-full rounded-full bg-[#F1F5F9] overflow-hidden flex">
        {total > 0 &&
          COMPLAINT_PRIORITIES.map((p) => {
            const count = counts[p];
            if (count === 0) return null;
            return (
              <div
                key={p}
                style={{
                  width: `${(count / total) * 100}%`,
                  backgroundColor: PRIORITY_COLORS[p],
                }}
                title={`${p}: ${count}`}
              />
            );
          })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {COMPLAINT_PRIORITIES.map((p) => (
          <div
            key={p}
            className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
          >
            <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: PRIORITY_COLORS[p] }}
              />
              <span>{p}</span>
            </div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#0F172A] mt-1">
              {counts[p]}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonthlyActivityChart({ complaints }: ComplaintsChartProps) {
  const months = useMemo(() => {
    const now = new Date();
    const list: { key: string; label: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(d);
      list.push({ key, label, count: 0 });
    }

    const indexByKey = new Map(list.map((m, i) => [m.key, i]));
    for (const c of complaints) {
      const d = new Date(toMillis(c.createdAt));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        list[idx].count += 1;
      }
    }
    return list;
  }, [complaints]);

  const maxCount = Math.max(1, ...months.map((m) => m.count));

  return (
    <div className="flex items-end justify-between gap-1.5 sm:gap-3 h-36 sm:h-40 pt-4">
      {months.map((m, idx) => {
        const pct = Math.round((m.count / maxCount) * 100);
        const barColors = [
          'from-[#0B4F32] to-[#059669]',
          'from-[#0F766E] to-[#14B8A6]',
          'from-[#0F172A] to-[#334155]',
          'from-[#D97706] to-[#F59E0B]',
          'from-[#0B4F32] to-[#059669]',
          'from-[#0F766E] to-[#14B8A6]',
        ];
        return (
          <div key={m.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0F172A]">
              {m.count}
            </span>
            <div className="w-full max-w-[38px] flex-1 bg-[#F1F5F9] rounded-xl flex items-end overflow-hidden p-0.5">
              <div
                className={`w-full rounded-lg bg-gradient-to-t ${barColors[idx % barColors.length]} transition-all duration-500`}
                style={{ height: `${m.count === 0 ? 6 : Math.max(14, pct)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-[#64748B]">{m.label}</span>
          </div>
        );
      })}
    </div>
  );
}
