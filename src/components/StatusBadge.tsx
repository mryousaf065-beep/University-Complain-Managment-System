import { CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import type { ComplaintPriority, ComplaintStatus } from '../types/ucms';

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF4E5] border border-[#FFBD59]/35 text-[11px] font-semibold text-[#9A5B00] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
          Pending
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E6FAF7] border border-[#21B8A6]/35 text-[11px] font-semibold text-[#0F766E] whitespace-nowrap">
          <Search className="w-3.5 h-3.5 shrink-0 text-[#21B8A6]" />
          Under Review
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F3EEFF] border border-[#6941C6]/25 text-[11px] font-semibold text-[#6941C6] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#6941C6]" />
          Resolved
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF0EE] border border-[#FF786B]/40 text-[11px] font-semibold text-[#C53030] whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0 text-[#FF786B]" />
          Rejected
        </span>
      );
  }
}

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  const styles: Record<ComplaintPriority, { dot: string; text: string }> = {
    Low: { dot: 'bg-[#77748B]', text: 'text-[#77748B]' },
    Medium: { dot: 'bg-[#21B8A6]', text: 'text-[#24213A]' },
    High: { dot: 'bg-[#FFBD59]', text: 'text-[#9A5B00] font-semibold' },
    Urgent: { dot: 'bg-[#FF786B]', text: 'text-[#C53030] font-semibold' },
  };

  const s = styles[priority];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${s.text}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
      {priority}
    </span>
  );
}
