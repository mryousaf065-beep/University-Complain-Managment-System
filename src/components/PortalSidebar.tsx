import { useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardList,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { AppView, UserProfile } from '../types/ucms';
import { PortalLogo } from './PortalLogo';

interface PortalSidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onLogout: () => Promise<void> | void;
  profile: UserProfile;
  isAdmin: boolean;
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
  settings: 'Settings',
  'admin-dashboard': 'Admin Overview',
  'admin-complaints': 'All Complaints',
  'admin-students': 'Manage Students',
  'admin-departments': 'Departments',
  'admin-analytics': 'Analytics & Insights',
  'api-docs': 'API & Database Guide',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PortalSidebar({
  currentView,
  onNavigate,
  onLogout,
  profile,
  isAdmin,
  unreadNotifications,
  headerSearch,
  onHeaderSearchChange,
  children,
}: PortalSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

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
    { view: 'settings', label: 'Settings', icon: Settings },
  ];

  const adminLinks: { view: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { view: 'admin-dashboard', label: 'Overview', icon: Shield },
    { view: 'admin-complaints', label: 'All Complaints', icon: ClipboardList },
    { view: 'admin-students', label: 'Manage Students', icon: Users },
    { view: 'admin-departments', label: 'Departments', icon: Building2 },
    { view: 'admin-analytics', label: 'Analytics', icon: BarChart3 },
    { view: 'notifications', label: 'Notifications', icon: Bell },
    { view: 'profile', label: 'Admin Profile', icon: UserCircle2 },
    { view: 'settings', label: 'Settings', icon: Settings },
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
    if (isAdmin) {
      onNavigate('admin-complaints');
    } else {
      onNavigate('student-complaints');
    }
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-[#EAE6F8] w-68">
      {/* Brand Header */}
      <div className="px-5 py-4 border-b border-[#EAE6F8] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="text-left cursor-pointer"
        >
          <PortalLogo size="md" showSubtitle={true} />
        </button>
      </div>

      {/* Workspace Mode Indicator */}
      <div className="px-4 pt-4 pb-2">
        <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#F3EEFF] to-[#F8F7FC] border border-[#E5DCFA] flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6941C6]">
            {isAdmin ? 'Administrator' : 'Student Portal'}
          </span>
          <span className="text-[11px] font-mono text-[#77748B] truncate max-w-[100px]">
            {profile.studentId || (isAdmin ? 'STAFF' : 'KUST')}
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.view;
          const showBadge = item.view === 'notifications' && unreadNotifications > 0;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => handleSelect(item.view)}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-[13px] rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#6941C6] to-[#9061F9] text-white font-semibold shadow-sm shadow-[#6941C6]/20'
                  : 'text-[#5C5873] hover:text-[#24213A] hover:bg-[#F3EEFF]/70 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#77748B]'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {showBadge && (
                <span
                  className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-[#FF786B]/15 text-[#D94336]'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-[#EAE6F8]">
          <button
            type="button"
            onClick={() => handleSelect('api-docs')}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              currentView === 'api-docs'
                ? 'bg-gradient-to-r from-[#6941C6] to-[#9061F9] text-white font-semibold shadow-sm shadow-[#6941C6]/20'
                : 'text-[#5C5873] hover:text-[#24213A] hover:bg-[#F3EEFF]/70 font-medium'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>API &amp; Architecture</span>
          </button>
        </div>
      </nav>

      {/* Bottom User Card + Logout */}
      <div className="p-4 border-t border-[#EAE6F8] bg-[#F8F7FC]/70">
        <button
          type="button"
          onClick={() => handleSelect('profile')}
          className="w-full flex items-center gap-3 mb-3 text-left p-2 rounded-xl hover:bg-white transition-colors cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6941C6] to-[#21B8A6] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
            {getInitials(profile.fullName)}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#24213A] truncate">{profile.fullName}</div>
            <div className="text-[11px] text-[#77748B] truncate">{profile.email}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#5C5873] bg-white border border-[#E5E1F2] rounded-xl hover:bg-[#FFF0EE] hover:text-[#C53030] hover:border-[#FF786B]/40 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#24213A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarBody}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#24213A]/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full">
            {sidebarBody}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="m-3 p-2 h-9 w-9 bg-white rounded-xl border border-[#EAE6F8] flex items-center justify-center text-[#24213A] shadow-sm"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-[#EAE6F8] px-4 sm:px-6 py-3.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 -ml-1 text-[#5C5873] hover:text-[#24213A] rounded-xl hover:bg-[#F3EEFF]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#77748B]">
                  <span className="text-[#6941C6] font-semibold whitespace-nowrap">
                    {VIEW_LABELS[currentView]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums whitespace-nowrap hidden sm:inline">
                    {todayFormatted}
                  </span>
                </div>
                <h1 className="font-display text-sm sm:text-base font-bold text-[#24213A] truncate">
                  {isAdmin
                    ? 'Welcome back, Administrator'
                    : `Welcome back, ${firstName}`}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {/* Interactive Header Search */}
              <form onSubmit={handleHeaderSearchSubmit} className="hidden md:block relative w-64">
                <Search className="w-3.5 h-3.5 text-[#77748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={headerSearch}
                  onChange={(e) => onHeaderSearchChange(e.target.value)}
                  placeholder="Search tracking ID or keyword..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8F7FC] border border-[#EAE6F8] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#9061F9]/25 focus:border-[#6941C6] transition-all"
                />
              </form>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={() => handleSelect('notifications')}
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl bg-[#F8F7FC] border border-[#EAE6F8] text-[#5C5873] hover:text-[#6941C6] hover:bg-[#F3EEFF] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF786B] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {/* Primary Quick Action */}
              {!isAdmin && currentView !== 'submit-complaint' && (
                <button
                  type="button"
                  onClick={() => onNavigate('submit-complaint')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm shadow-[#6941C6]/25 transition-all whitespace-nowrap cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#6941C6] to-[#9061F9] rounded-xl hover:brightness-105 shadow-sm shadow-[#6941C6]/25 transition-all whitespace-nowrap cursor-pointer"
                >
                  Review Queue
                </button>
              )}

              {/* Avatar Quick Jump */}
              <button
                type="button"
                onClick={() => handleSelect('profile')}
                aria-label="Open Profile"
                className="hidden sm:flex w-9 h-9 rounded-xl bg-gradient-to-br from-[#6941C6] to-[#21B8A6] text-white font-display text-xs font-bold items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
              >
                {getInitials(profile.fullName)}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto kust-enter">
          {children}
        </main>
      </div>
    </div>
  );
}
