import { useMemo, useState, type FormEvent } from 'react';
import { Building2, Clock, MapPin, PencilLine, Plus, X } from 'lucide-react';
import {
  ComplaintsOverTimeChart,
  DepartmentCategoryChart,
  MonthlyActivityChart,
  PriorityDistributionChart,
  StatusDonutChart,
} from '../components/AnalyticsCharts';
import { formatErrorMessage } from '../lib/format';
import { createDepartmentByAdmin, updateDepartmentByAdmin } from '../lib/ucmsService';
import { DEFAULT_DEPARTMENTS, type ComplaintRecord, type DepartmentRecord } from '../types/ucms';

interface AdminDepartmentsPageProps {
  departments: DepartmentRecord[];
  complaints: ComplaintRecord[];
  isSessionAuth: boolean;
  onDataRefresh?: () => void;
}

export function AdminDepartmentsPage({
  departments,
  complaints,
  isSessionAuth,
  onDataRefresh,
}: AdminDepartmentsPageProps) {
  const list = departments.length > 0 ? departments : DEFAULT_DEPARTMENTS;

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingDeptId, setEditingDeptId] = useState('');
  const [name, setName] = useState('');
  const [contactOffice, setContactOffice] = useState('');
  const [slaHours, setSlaHours] = useState(48);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    'bg-[#0B4F32]',
    'bg-[#0F172A]',
    'bg-[#0F766E]',
    'bg-[#B45309]',
  ];

  const openCreateModal = () => {
    setModalMode('create');
    setEditingDeptId('');
    setName('');
    setContactOffice('');
    setSlaHours(48);
    setDescription('');
    setModalError(null);
  };

  const openEditModal = (dept: Omit<DepartmentRecord, 'createdAt'>) => {
    setModalMode('edit');
    setEditingDeptId(dept.id);
    setName(dept.name);
    setContactOffice(dept.contactOffice);
    setSlaHours(dept.slaHours);
    setDescription(dept.description);
    setModalError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setNotice(null);
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await createDepartmentByAdmin({
          name: name.trim(),
          contactOffice: contactOffice.trim(),
          slaHours,
          description: description.trim(),
        });
        setNotice(`Department "${name.trim()}" created.`);
      } else if (modalMode === 'edit') {
        await updateDepartmentByAdmin(editingDeptId, {
          name: name.trim(),
          contactOffice: contactOffice.trim(),
          slaHours,
          description: description.trim(),
        });
        setNotice(`Department "${name.trim()}" updated.`);
      }
      setModalMode(null);
      onDataRefresh?.();
    } catch (err) {
      setModalError(formatErrorMessage(err, 'Unable to save department details.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            University Offices &amp; Routing Departments
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Official campus units handling student grievances with SLA response targets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 self-start sm:self-auto">
          <span className="px-3.5 py-1.5 rounded-xl bg-[#ECFDF5] text-xs font-bold text-[#0B4F32] font-mono tabular-nums">
            {list.length} Active Offices
          </span>
          {isSessionAuth && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-[#0B4F32] hover:bg-[#064E3B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Department
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-medium text-[#064E3B] break-words">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
        {list.map((dept, idx) => {
          const assignedCount = assignedCountByDept.get(dept.id) || 0;
          return (
            <div
              key={dept.id}
              className="bg-white border border-[#E2E8F0] hover:border-[#0B4F32]/60 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl ${
                      badgeColors[idx % badgeColors.length]
                    } text-white flex items-center justify-center shrink-0`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[11px] font-mono font-bold text-[#0B4F32]">
                      <Clock className="w-3 h-3" />
                      {dept.slaHours}h SLA
                    </span>
                    {isSessionAuth && (
                      <button
                        type="button"
                        onClick={() => openEditModal(dept)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-[#0B4F32] hover:bg-[#ECFDF5] cursor-pointer"
                        title="Edit department"
                        aria-label="Edit department"
                      >
                        <PencilLine className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A] break-words">{dept.name}</h3>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed break-words">{dept.description}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#64748B] min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span className="truncate">{dept.contactOffice}</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-[#0F172A] shrink-0">
                  {assignedCount} assigned
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 kust-enter">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                {modalMode === 'create' ? 'Create Campus Department' : 'Edit Campus Department'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs text-[#B91C1C] break-words">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Contact Office / Room
                  </label>
                  <input
                    type="text"
                    required
                    value={contactOffice}
                    onChange={(e) => setContactOffice(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    SLA (Hours)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={720}
                    value={slaHours}
                    onChange={(e) => setSlaHours(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Scope Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl"
                />
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-[#475569] border border-[#E2E8F0] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : modalMode === 'create' ? 'Create Department' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAnalyticsPage({ complaints }: { complaints: ComplaintRecord[] }) {
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const resolutionRate =
    complaints.length > 0 ? Math.round((resolvedCount / complaints.length) * 100) : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            Real-Time Campus Analytics
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Live metrics computed directly from submitted complaint records.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-3 sm:gap-4">
          <div className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
            <div className="text-[11px] font-semibold text-[#64748B]">Resolution Rate</div>
            <div className="font-mono text-lg font-bold text-[#0B4F32] tabular-nums">
              {resolutionRate}%
            </div>
          </div>
          <div className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] font-semibold text-[#64748B]">Total Cases</div>
            <div className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
              {complaints.length}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#0F172A] mb-1">
            Complaints Over Time
          </h3>
          <p className="text-xs text-[#64748B] mb-4">7-day live submission velocity</p>
          <ComplaintsOverTimeChart complaints={complaints} />
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#0F172A] mb-1">
            Status Breakdown
          </h3>
          <p className="text-xs text-[#64748B] mb-4">Current case lifecycle mix</p>
          <StatusDonutChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs">
          <h3 className="font-display text-base font-bold text-[#0F172A] mb-1">
            Category &amp; Department Volume
          </h3>
          <p className="text-xs text-[#64748B] mb-4">Distribution across all nine categories</p>
          <DepartmentCategoryChart complaints={complaints} />
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6 shadow-xs space-y-5 sm:space-y-6">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A] mb-1">
              Priority Distribution
            </h3>
            <p className="text-xs text-[#64748B] mb-4">Urgency breakdown across active &amp; closed cases</p>
            <PriorityDistributionChart complaints={complaints} />
          </div>
          <div className="pt-4 border-t border-[#E2E8F0]">
            <h3 className="font-display text-base font-bold text-[#0F172A] mb-1">
              Monthly Activity
            </h3>
            <p className="text-xs text-[#64748B]">Recent 6-month filing volume</p>
            <MonthlyActivityChart complaints={complaints} />
          </div>
        </section>
      </div>
    </div>
  );
}
