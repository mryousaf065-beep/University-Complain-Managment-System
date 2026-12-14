import { useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardList,
  FilePlus2,
  FolderKanban,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PencilLine,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { AppView, UserProfile } from '../types/ucms';
import { PortalLogo } from './PortalLogo';
import { UserAvatar } from './UserAvatar';

interface PortalSidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onLogout: () => Promise<void> | void;
  profile: UserProfile;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  unreadNotifications: number;
  headerSearch: string;
  onHeaderSearchChange: (value: string) => void;
  children: React.ReactNode;
}

const VIEW_LABELS: Record<AppView, string> = {
  landing: 'Home',
  auth: 'Sign In',
  'student-dashboard': 'Dashboard Overview',
  'student-complaints': 'My Complaints',
  'submit-complaint': 'Submit Complaint',
  'track-complaint': 'Complaint Tracking',
  notifications: 'Notifications',
  profile: 'My Profile',
  'edit-profile': 'Edit Profile',
  'change-password': 'Change Password',
  settings: 'Settings',
  'admin-dashboard': 'Admin Overview',
  'admin-complaints': 'Manage Complaints',
  'admin-students': 'Manage Students',
  'admin-departments': 'Departments',
  'admin-analytics': 'Analytics & Insights',
  'admin-management': 'Admin Management',
  'admin-audit-logs': 'Activity Logs',
  'api-docs': 'API & Database Guide',
};

export function PortalSidebar({
  currentView,
  onNavigate,
  onLogout,
  profile,
  isAdmin,
  isSuperAdmin,
  unreadNotifications,
  headerSearch,
  onHeaderSearchChange,
  children,
}: PortalSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const studentLinks: { view: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { view: 'student-dashboard', label: 'Overview', icon: LayoutDashboard },
    { view: 'submit-complaint', label: 'Submit Complaint', icon: FilePlus2 },
    { view: 'student-complaints', label: 'My Complaints', icon: FolderKanban },
    { view: 'track-complaint', label: 'Complaint Tracking', icon: Search },
    { view: 'notifications', label: 'Notifications', icon: Bell },
    { view: 'profile', label: 'My Profile', icon: UserCircle2 },
    { view: 'edit-profile', label: 'Edit Profile', icon: PencilLine },
    { view: 'change-password', label: 'Change Password', icon: KeyRound },
    { view: 'settings', label: 'Settings', icon: Settings },
  ];

  const adminLinks: { view: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { view: 'admin-dashboard', label: 'Overview', icon: Shield },
    { view: 'admin-students', label: 'Manage Students', icon: Users },
    { view: 'admin-complaints', label: 'Manage Complaints', icon: ClipboardList },
    { view: 'admin-departments', label: 'Departments', icon: Building2 },
    { view: 'admin-analytics', label: 'Analytics', icon: BarChart3 },
    ...(isSuperAdmin
      ? [
          { view: 'admin-audit-logs' as AppView, label: 'Audit Logs', icon: History },
          { view: 'admin-management' as AppView, label: 'Admin Management', icon: ShieldCheck },
        ]
      : []),
    { view: 'notifications', label: 'Notifications', icon: Bell },
    { view: 'profile', label: 'Admin Profile', icon: UserCircle2 },
    { view: 'edit-profile', label: 'Edit Profile', icon: PencilLine },
    { view: 'change-password', label: 'Change Password', icon: KeyRound },
    { view: 'settings', label: 'Admin Settings', icon: Settings },
  ];

  const navItems = isAdmin ? adminLinks : studentLinks;
  const firstName = profile.fullName.trim().split(/\s+/)[0] || profile.fullName;

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  const handleHeaderSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!headerSearch.trim()) return;
    setMobileOpen(false);
    if (isAdmin) {
      onNavigate('admin-complaints');
    } else {
      onNavigate('student-complaints');
    }
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0] w-[min(86vw,18rem)] lg:w-72">
      {/* Brand Header */}
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="text-left min-w-0 flex-1 cursor-pointer"
        >
          <PortalLogo size="md" showSubtitle={true} subtitleText="KUST Grievance Portal" />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Mode Indicator */}
      <div className="px-4 pt-3.5 pb-2 shrink-0 space-y-2.5">
        <div className="px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/70 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B4F32] truncate">
            {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Administrator' : 'Student Portal'}
          </span>
          <span className="text-[11px] font-mono text-[#475569] truncate max-w-[100px]">
            {profile.studentId || (isAdmin ? 'STAFF' : 'KUST')}
          </span>
        </div>

        {/* Mobile Drawer Quick Search */}
        <form onSubmit={handleHeaderSearchSubmit} className="md:hidden relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={headerSearch}
            onChange={(e) => onHeaderSearchChange(e.target.value)}
            placeholder="Search tracking ID or keyword..."
            className="w-full pl-8 pr-3 py-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32]"
          />
        </form>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Portal navigation" className="flex-1 px-3 py-2 space-y-1 overflow-y-auto overscroll-contain">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.view;
          const showBadge = item.view === 'notifications' && unreadNotifications > 0;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => handleSelect(item.view)}
              className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-[13px] rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0B4F32] text-white font-semibold shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B]'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {showBadge && (
                <span
                  className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => handleSelect('api-docs')}
            className={`w-full min-h-[42px] flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              currentView === 'api-docs'
                ? 'bg-[#0B4F32] text-white font-semibold shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] font-medium'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>API &amp; Architecture</span>
          </button>
        </div>
      </nav>

      {/* Bottom User Card + Logout */}
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#E2E8F0] bg-[#F8FAFC] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('profile')}
          className="w-full flex items-center gap-3 mb-3 text-left p-2 rounded-xl hover:bg-white transition-colors cursor-pointer"
        >
          <UserAvatar name={profile.fullName} avatarUrl={profile.avatarUrl} size="md" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F172A] truncate">{profile.fullName}</div>
            <div className="text-[11px] text-[#64748B] truncate">{profile.email}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] rounded-xl hover:bg-[#FEF2F2] hover:text-[#B91C1C] hover:border-[#FECACA] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-dvh">{sidebarBody}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Portal navigation drawer"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-dvh max-w-full shadow-2xl">
            {sidebarBody}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-3 sm:px-6 py-2.5 sm:py-3.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-1 text-[#475569] hover:text-[#0F172A] rounded-xl hover:bg-[#F1F5F9] shrink-0 cursor-pointer"
                aria-label="Open navigation"
                aria-expanded={mobileOpen}
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#64748B]">
                  <span className="text-[#0B4F32] font-semibold truncate">
                    {isAdmin && currentView === 'profile'
                      ? 'Admin Profile'
                      : isAdmin && currentView === 'settings'
                        ? 'Admin Settings'
                        : VIEW_LABELS[currentView]}
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline">&middot;</span>
                  <span className="tabular-nums whitespace-nowrap hidden sm:inline">
                    {todayFormatted}
                  </span>
                </div>
                <h1 className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
                  {isSuperAdmin
                    ? `Welcome, ${firstName} (Super Admin)`
                    : isAdmin
                      ? `Welcome, ${firstName} (Admin)`
                      : `Welcome back, ${firstName}`}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Interactive Header Search */}
              <form onSubmit={handleHeaderSearchSubmit} className="hidden md:block relative w-52 lg:w-64">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={headerSearch}
                  onChange={(e) => onHeaderSearchChange(e.target.value)}
                  placeholder="Search tracking ID or keyword..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4F32]/20 focus:border-[#0B4F32] transition-all"
                />
              </form>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={() => handleSelect('notifications')}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-10 h-10 sm:w-auto sm:h-auto sm:p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-[#0B4F32] hover:bg-[#ECFDF5] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {/* Primary Quick Action */}
              {!isAdmin && currentView !== 'submit-complaint' && (
                <button
                  type="button"
                  onClick={() => onNavigate('submit-complaint')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Submit Complaint</span>
                  <span className="sm:hidden">New</span>
                </button>
              )}

              {isAdmin && currentView !== 'admin-complaints' && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin-complaints')}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#064E3B] rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="hidden sm:inline">Review Queue</span>
                  <span className="sm:hidden">Queue</span>
                </button>
              )}

              {/* Avatar Quick Jump */}
              <button
                type="button"
                onClick={() => handleSelect('profile')}
                aria-label="Open Profile"
                className="hidden sm:flex rounded-xl hover:scale-105 transition-transform cursor-pointer"
              >
                <UserAvatar name={profile.fullName} avatarUrl={profile.avatarUrl} size="md" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-w-7xl w-full mx-auto kust-enter">
          {children}
        </main>
      </div>
    </div>
  );
}
