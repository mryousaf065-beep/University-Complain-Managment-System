import { CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import type { ComplaintPriority, ComplaintStatus } from '../types/ucms';

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Pending
        </span>
      );
    case 'Under Review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
          <Search className="w-3.5 h-3.5 shrink-0" />
          Under Review
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Resolved
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Rejected
        </span>
      );
  }
}

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  const colorMap: Record<ComplaintPriority, string> = {
    Low: 'text-slate-500',
    Medium: 'text-slate-700',
    High: 'text-amber-700 font-medium',
    Urgent: 'text-red-700 font-semibold',
  };

  return (
    <span className={`text-xs whitespace-nowrap ${colorMap[priority]}`}>
      {priority}
    </span>
  );
}
