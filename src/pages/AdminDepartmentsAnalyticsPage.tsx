import { useMemo } from 'react';
import { Building2, Clock, MapPin } from 'lucide-react';
import {
  ComplaintsOverTimeChart,
  DepartmentCategoryChart,
  MonthlyActivityChart,
  PriorityDistributionChart,
  StatusDonutChart,
} from '../components/AnalyticsCharts';
import { DEFAULT_DEPARTMENTS, type ComplaintRecord, type DepartmentRecord } from '../types/ucms';

interface AdminDepartmentsPageProps {
  departments: DepartmentRecord[];
  complaints: ComplaintRecord[];
}

export function AdminDepartmentsPage({ departments, complaints }: AdminDepartmentsPageProps) {
  const list = departments.length > 0 ? departments : DEFAULT_DEPARTMENTS;

  const assignedCountByDept = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of complaints) {
      if (c.assignedDepartmentId) {
        map.set(c.assignedDepartmentId, (map.get(c.assignedDepartmentId) || 0) + 1);
      }
    }
    return map;
  }, [complaints]);

  const badgeColors = [
    'from-[#6941C6] to-[#9061F9]',
    'from-[#21B8A6] to-[#129686]',
    'from-[#FF786B] to-[#F25C69]',
    'from-[#845EF7] to-[#5B35B5]',
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#24213A]">
            University Offices &amp; Routing Departments
          </h2>
          <p className="text-xs text-[#77748B] mt-1">
            Official campus units handling student grievances with SLA response targets.
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-xl bg-[#F3EEFF] text-xs font-bold text-[#6941C6] font-mono tabular-nums self-start sm:self-auto">
          {list.length} Active Offices
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {list.map((dept, idx) => {
          const assignedCount = assignedCountByDept.get(dept.id) || 0;
          return (
            <div
              key={dept.id}
              className="bg-white border border-[#EAE6F8] hover:border-[#9061F9]/60 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${
                      badgeColors[idx % badgeColors.length]
                    } text-white flex items-center justify-center shrink-0`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3EEFF] text-[11px] font-mono font-bold text-[#6941C6]">
                    <Clock className="w-3 h-3" />
                    {dept.slaHours}h SLA
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-[#24213A]">{dept.name}</h3>
                  <p className="text-xs text-[#5C5873] mt-1 leading-relaxed">{dept.description}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#F0ECFA] flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#77748B] truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#21B8A6] shrink-0" />
                  <span className="truncate">{dept.contactOffice}</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-[#24213A] shrink-0">
                  {assignedCount} assigned
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminAnalyticsPage({ complaints }: { complaints: ComplaintRecord[] }) {
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const resolutionRate =
    complaints.length > 0 ? Math.round((resolvedCount / complaints.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#24213A]">
            Real-Time Campus Analytics
          </h2>
          <p className="text-xs text-[#77748B] mt-1">
            Live metrics computed directly from submitted complaint records.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="px-4 py-2 rounded-xl bg-[#F3EEFF] border border-[#E2D6FC]">
            <div className="text-[11px] font-semibold text-[#77748B]">Resolution Rate</div>
            <div className="font-mono text-lg font-bold text-[#6941C6] tabular-nums">
              {resolutionRate}%
            </div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#E6FAF7] border border-[#21B8A6]/30">
            <div className="text-[11px] font-semibold text-[#77748B]">Total Cases</div>
            <div className="font-mono text-lg font-bold text-[#0F766E] tabular-nums">
              {complaints.length}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
            Complaints Over Time
          </h3>
          <p className="text-xs text-[#77748B] mb-4">7-day live submission velocity</p>
          <ComplaintsOverTimeChart complaints={complaints} />
        </section>

        <section className="lg:col-span-5 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
            Status Breakdown
          </h3>
          <p className="text-xs text-[#77748B] mb-4">Current case lifecycle mix</p>
          <StatusDonutChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
            Category &amp; Department Volume
          </h3>
          <p className="text-xs text-[#77748B] mb-4">Distribution across all nine categories</p>
          <DepartmentCategoryChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#EAE6F8] rounded-2xl p-6 shadow-xs space-y-6">
          <div>
            <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
              Priority Distribution
            </h3>
            <p className="text-xs text-[#77748B] mb-4">Urgency breakdown across active &amp; closed cases</p>
            <PriorityDistributionChart complaints={complaints} />
          </div>
          <div className="pt-4 border-t border-[#EAE6F8]">
            <h3 className="font-display text-base font-bold text-[#24213A] mb-1">
              Monthly Activity
            </h3>
            <p className="text-xs text-[#77748B]">Recent 6-month filing volume</p>
            <MonthlyActivityChart complaints={complaints} />
          </div>
        </section>
      </div>
    </div>
  );
}
