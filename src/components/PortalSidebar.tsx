import { useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  BookOpen,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { AppView, UserProfile } from '../types/ucms';

interface PortalSidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  profile: UserProfile;
  isAdmin: boolean;
  unreadNotifications: number;
  children: React.ReactNode;
}

const VIEW_LABELS: Record<AppView, string> = {
  landing: 'Home',
  auth: 'Sign In',
  'student-dashboard': 'Student Dashboard',
  'submit-complaint': 'Submit Complaint',
  'track-complaint': 'Track Complaint',
  'admin-dashboard': 'Admin Overview',
  'admin-complaints': 'Complaint Management',
  'admin-students': 'Student Management',
  'api-docs': 'API & MySQL Guide',
};

export function PortalSidebar({
  currentView,
  onNavigate,
  profile,
  isAdmin,
  unreadNotifications,
  children,
}: PortalSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const studentLinks: { view: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { view: 'student-dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { view: 'submit-complaint', label: 'Submit Complaint', icon: FilePlus2 },
    { view: 'track-complaint', label: 'Track Complaint', icon: Search },
  ];

  const adminLinks: { view: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { view: 'admin-dashboard', label: 'Admin Dashboard', icon: Shield },
    { view: 'admin-complaints', label: 'Complaints', icon: ClipboardList },
    { view: 'admin-students', label: 'Students', icon: Users },
    { view: 'track-complaint', label: 'Tracking Lookup', icon: Search },
  ];

  const navItems = isAdmin ? adminLinks : studentLinks;

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
        >
          UCMS
        </button>
        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
          {isAdmin ? 'Admin' : 'Student'}
        </span>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.view;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => handleSelect(item.view)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {!isAdmin && item.view === 'student-dashboard' && unreadNotifications > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs ${
                    active ? 'text-blue-300' : 'text-blue-700 font-semibold'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => handleSelect('api-docs')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              currentView === 'api-docs'
                ? 'bg-slate-900 text-white font-medium'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>API &amp; MySQL Docs</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200">
        <div className="mb-3">
          <div className="text-sm font-medium text-slate-900 truncate">{profile.fullName}</div>
          <div className="text-xs text-slate-500 truncate">
            {profile.studentId ? `${profile.studentId} · ` : ''}
            {profile.email}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            void signOut(auth).then(() => onNavigate('landing'));
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{sidebarBody}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full">
            {sidebarBody}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="m-3 p-2 h-9 w-9 bg-white rounded-lg border border-slate-200 flex items-center justify-center text-slate-700"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap">UCMS</span>
              <span className="text-slate-300">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {VIEW_LABELS[currentView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isAdmin && currentView !== 'submit-complaint' && (
              <button
                type="button"
                onClick={() => onNavigate('submit-complaint')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
                New Complaint
              </button>
            )}
            {isAdmin && currentView !== 'admin-complaints' && (
              <button
                type="button"
                onClick={() => onNavigate('admin-complaints')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Review Queue
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
