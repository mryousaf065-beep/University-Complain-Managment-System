import { Activity, CheckCircle2, Clock, FileCheck, Search, XCircle } from 'lucide-react';
import type { ComplaintPriority, ComplaintStatus } from '../types/ucms';

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case 'Submitted':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap">
          <FileCheck className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />
          Submitted
        </span>
      );
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] font-semibold text-[#B45309] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
          Pending
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-[11px] font-semibold text-[#0F766E] whitespace-nowrap">
          <Search className="w-3.5 h-3.5 shrink-0 text-[#0F766E]" />
          Under Review
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#0B4F32] whitespace-nowrap">
          <Activity className="w-3.5 h-3.5 shrink-0 text-[#0B4F32]" />
          In Progress
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-[11px] font-semibold text-[#047857] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#059669]" />
          Resolved
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[11px] font-semibold text-[#B91C1C] whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0 text-[#DC2626]" />
          Rejected
        </span>
      );
  }
}

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  const styles: Record<ComplaintPriority, { dot: string; text: string }> = {
    Low: { dot: 'bg-[#64748B]', text: 'text-[#475569]' },
    Medium: { dot: 'bg-[#0F766E]', text: 'text-[#0F172A]' },
    High: { dot: 'bg-[#D97706]', text: 'text-[#B45309] font-semibold' },
    Urgent: { dot: 'bg-[#DC2626]', text: 'text-[#B91C1C] font-semibold' },
  };

  const s = styles[priority];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${s.text}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
      {priority}
    </span>
  );
}
