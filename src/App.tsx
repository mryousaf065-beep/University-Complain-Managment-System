import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalLogo } from './components/PortalLogo';
import { PortalSidebar } from './components/PortalSidebar';
import { fetchSessionMe, logoutSession } from './lib/authApi';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { toMillis } from './lib/format';
import {
  checkIsAdmin,
  ensureDefaultDepartments,
  fetchSessionPortalData,
  fetchUserProfile,
} from './lib/ucmsService';
import { AdminAuditLogsPage } from './pages/AdminAuditLogsPage';
import { AdminComplaintsPage } from './pages/AdminComplaintsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import {
  AdminAnalyticsPage,
  AdminDepartmentsPage,
} from './pages/AdminDepartmentsAnalyticsPage';
import { AdminManagementPage } from './pages/AdminManagementPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { ApiDocsPage } from './pages/ApiDocsPage';
import { AuthPage } from './pages/AuthPage';
import { ComplaintTrackingPage } from './pages/ComplaintTrackingPage';
import { LandingPage } from './pages/LandingPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { StudentComplaintsPage } from './pages/StudentComplaintsPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { SubmitComplaintPage } from './pages/SubmitComplaintPage';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  COMPLAINT_CATEGORIES,
  type AppView,
  type ComplaintCategory,
  type ComplaintRecord,
  type DepartmentRecord,
  type NotificationRecord,
  type UserProfile,
} from './types/ucms';

function isRoleAdmin(role: UserProfile['role'] | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

function UCMSWorkspace() {
  const [cookieAuthChecked, setCookieAuthChecked] = useState(false);
  const [firebaseAuthChecked, setFirebaseAuthChecked] = useState(false);
  const [sessionUser, setSessionUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseProfile, setFirebaseProfile] = useState<UserProfile | null>(null);
  const [firebaseIsAdmin, setFirebaseIsAdmin] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>('landing');

  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allowAdminComplaintDelete, setAllowAdminComplaintDelete] = useState(true);
  const [loadingData, setLoadingData] = useState(false);

  const [activeTrackingId, setActiveTrackingId] = useState('');
  const [preselectedCategory, setPreselectedCategory] = useState<ComplaintCategory>(
    COMPLAINT_CATEGORIES[0],
  );
  const [selectedAdminComplaintId, setSelectedAdminComplaintId] = useState<string | null>(null);
  const [headerSearch, setHeaderSearch] = useState('');

  const authReady = cookieAuthChecked && firebaseAuthChecked;
  const activeProfile = sessionUser ?? (firebaseUser ? firebaseProfile : null);
  const activeIsAdmin = sessionUser ? isRoleAdmin(sessionUser.role) : firebaseIsAdmin;
  const activeIsSuperAdmin = sessionUser
    ? sessionUser.role === 'super_admin' ||
      sessionUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
    : firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  const activeUid = sessionUser?.uid || firebaseUser?.uid || '';
  const isAuthenticated = Boolean(sessionUser || (firebaseUser && firebaseProfile));

  // 1a. Hydrate HTTP-only Cookie Session on load
  useEffect(() => {
    let mounted = true;
    fetchSessionMe()
      .then((res) => {
        if (!mounted) return;
        if (res.authenticated && res.user) {
          setSessionUser(res.user);
          setCurrentView((prev) => {
            if (prev === 'auth' || prev === 'landing') {
              return isRoleAdmin(res.user!.role) ? 'admin-dashboard' : 'student-dashboard';
            }
            return prev;
          });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setCookieAuthChecked(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // 1b. Hydrate Firebase Auth State (Google Sign-In preserved)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setFirebaseProfile(null);
        setFirebaseIsAdmin(false);
        setFirebaseAuthChecked(true);
        return;
      }

      try {
        const [adminFlag, existingProfile] = await Promise.all([
          checkIsAdmin(user.uid, user.email),
          fetchUserProfile(user.uid),
        ]);
        setFirebaseIsAdmin(adminFlag);
        setFirebaseProfile(existingProfile);

        if (adminFlag) {
          void ensureDefaultDepartments().then((depts) => setDepartments(depts));
        }

        setCurrentView((prev) => {
          if (prev === 'auth' || prev === 'landing') {
            if (!existingProfile) return 'auth';
            return adminFlag ? 'admin-dashboard' : 'student-dashboard';
          }
          return prev;
        });
      } catch (err) {
        console.error('Auth hydration error:', err);
      } finally {
        setFirebaseAuthChecked(true);
      }
    });
    return unsubscribe;
  }, []);

  // 2a. Session Cookie Portal Data Loader & Immediate Role Sync
  const refreshSessionData = useCallback(async () => {
    if (!sessionUser) return;
    try {
      const me = await fetchSessionMe();
      if (!me.authenticated || !me.user) {
        setSessionUser(null);
        setCurrentView('auth');
        return;
      }
      const latestUser = me.user;
      const latestIsAdmin = isRoleAdmin(latestUser.role);
      const latestIsSuperAdmin =
        latestUser.role === 'super_admin' ||
        latestUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

      if (latestUser.role !== sessionUser.role || latestUser.fullName !== sessionUser.fullName) {
        setSessionUser(latestUser);
        setCurrentView((prev) => {
          const isAdminView =
            prev === 'admin-dashboard' ||
            prev === 'admin-complaints' ||
            prev === 'admin-students' ||
            prev === 'admin-departments' ||
            prev === 'admin-analytics' ||
            prev === 'admin-audit-logs' ||
            prev === 'admin-management';
          if (!latestIsAdmin && isAdminView) return 'student-dashboard';
          if (
            !latestIsSuperAdmin &&
            (prev === 'admin-management' || prev === 'admin-audit-logs')
          ) {
            return 'admin-dashboard';
          }
          if (latestIsAdmin && prev === 'student-dashboard') return 'admin-dashboard';
          return prev;
        });
      }

      const data = await fetchSessionPortalData(latestIsAdmin);
      setComplaints(data.complaints);
      setDepartments(data.departments);
      setNotifications(data.notifications);
      setAllUsers(data.users);
      setAllowAdminComplaintDelete(data.allowAdminComplaintDelete);
    } catch (err) {
      console.error('Session data sync error:', err);
    } finally {
      setLoadingData(false);
    }
  }, [sessionUser?.uid, sessionUser?.role, sessionUser?.fullName]);

  useEffect(() => {
    if (!authReady || !sessionUser) return;
    setLoadingData(true);
    void refreshSessionData();
    const interval = window.setInterval(() => {
      void refreshSessionData();
    }, 10000);
    return () => window.clearInterval(interval);
  }, [authReady, sessionUser?.uid, refreshSessionData]);

  // 2a-ii. Real-Time Firebase Role Sync (immediately applies Make Admin / Remove Admin changes)
  useEffect(() => {
    if (!authReady || sessionUser || !firebaseUser) return;
    const isBootstrapped =
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
      firebaseUser.emailVerified;

    const unsubAdminDoc = onSnapshot(
      doc(db, 'admins', firebaseUser.uid),
      (snap) => {
        const nextIsAdmin = Boolean(isBootstrapped || snap.exists());
        setFirebaseIsAdmin(nextIsAdmin);
        setCurrentView((prev) => {
          const isAdminView =
            prev === 'admin-dashboard' ||
            prev === 'admin-complaints' ||
            prev === 'admin-students' ||
            prev === 'admin-departments' ||
            prev === 'admin-analytics' ||
            prev === 'admin-audit-logs' ||
            prev === 'admin-management';
          if (!nextIsAdmin && isAdminView) return 'student-dashboard';
          if (nextIsAdmin && prev === 'student-dashboard') return 'admin-dashboard';
          return prev;
        });
      },
      () => undefined,
    );

    const unsubUserDoc = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setFirebaseProfile(snap.data() as UserProfile);
        }
      },
      () => undefined,
    );

    return () => {
      unsubAdminDoc();
      unsubUserDoc();
    };
  }, [authReady, sessionUser, firebaseUser?.uid, firebaseUser?.email, firebaseUser?.emailVerified]);

  // 2b. Real-Time Firestore Listeners for Firebase-authenticated users
  useEffect(() => {
    if (!authReady || sessionUser || !firebaseUser || !firebaseProfile) return;
    setLoadingData(true);

    const path = 'complaints';
    const q = firebaseIsAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('studentUid', '==', firebaseUser.uid), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ComplaintRecord, 'id'>),
          }))
          .filter((c) => !c.isDeleted && !c.deletedAt)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setComplaints(rows);
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, sessionUser, firebaseUser?.uid, firebaseProfile?.uid, firebaseIsAdmin]);

  useEffect(() => {
    if (!authReady || sessionUser || !firebaseUser || !firebaseProfile || firebaseIsAdmin) return;
    const path = 'notifications';
    const q = query(
      collection(db, path),
      where('recipientUid', '==', firebaseUser.uid),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationRecord, 'id'>),
          }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setNotifications(rows);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path),
    );
    return unsubscribe;
  }, [authReady, sessionUser, firebaseUser?.uid, firebaseProfile?.uid, firebaseIsAdmin]);

  useEffect(() => {
    if (!authReady || sessionUser || !firebaseUser || !firebaseProfile || !firebaseIsAdmin) return;

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as UserProfile)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAllUsers(rows);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users'),
    );

    const unsubDepts = onSnapshot(
      query(collection(db, 'departments'), limit(50)),
      (snap) => {
        setDepartments(snap.docs.map((d) => d.data() as DepartmentRecord));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'departments'),
    );

    return () => {
      unsubUsers();
      unsubDepts();
    };
  }, [authReady, sessionUser, firebaseUser?.uid, firebaseProfile?.uid, firebaseIsAdmin]);

  const handleSessionAuthenticated = (user: UserProfile) => {
    setSessionUser(user);
    if (activeTrackingId) {
      setCurrentView('track-complaint');
      return;
    }
    setCurrentView(isRoleAdmin(user.role) ? 'admin-dashboard' : 'student-dashboard');
  };

  const handleLogout = async () => {
    await logoutSession();
    if (auth.currentUser) {
      await signOut(auth).catch(() => undefined);
    }
    setSessionUser(null);
    setFirebaseProfile(null);
    setFirebaseIsAdmin(false);
    setComplaints([]);
    setNotifications([]);
    setDepartments([]);
    setAllUsers([]);
    setAllowAdminComplaintDelete(true);
    setActiveTrackingId('');
    setHeaderSearch('');
    setCurrentView('auth');
  };

  const handleNavigate = (view: AppView) => {
    if (view === 'landing' || view === 'api-docs' || view === 'auth') {
      setCurrentView(view);
      return;
    }
    if (!isAuthenticated) {
      setCurrentView('auth');
      return;
    }
    if (
      (view === 'admin-dashboard' ||
        view === 'admin-complaints' ||
        view === 'admin-students' ||
        view === 'admin-departments' ||
        view === 'admin-analytics' ||
        view === 'admin-audit-logs' ||
        view === 'admin-management') &&
      !activeIsAdmin
    ) {
      setCurrentView('student-dashboard');
      return;
    }
    if ((view === 'admin-management' || view === 'admin-audit-logs') && !activeIsSuperAdmin) {
      setCurrentView('admin-dashboard');
      return;
    }
    setCurrentView(view);
  };

  const handleInspectComplaint = (trackingId: string) => {
    setActiveTrackingId(trackingId);
    setCurrentView('track-complaint');
  };

  const handleLandingQuickTrack = (trackingId: string) => {
    setActiveTrackingId(trackingId.trim().toUpperCase());
    if (isAuthenticated) {
      setCurrentView('track-complaint');
    } else {
      setCurrentView('auth');
    }
  };

  const handleLandingSelectCategory = (category: ComplaintCategory) => {
    setPreselectedCategory(category);
    if (!isAuthenticated) {
      setCurrentView('auth');
    } else if (activeIsAdmin) {
      setCurrentView('admin-complaints');
    } else {
      setCurrentView('submit-complaint');
    }
  };

  const handleSelectComplaintForManage = (complaintId: string) => {
    setSelectedAdminComplaintId(complaintId);
    setCurrentView('admin-complaints');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4 p-6">
        <PortalLogo size="lg" showSubtitle={true} />
        <div className="text-xs font-medium text-[#64748B]">
          Loading KUST Campus Care...
        </div>
      </div>
    );
  }

  if (currentView === 'landing') {
    return (
      <LandingPage
        onNavigate={handleNavigate}
        onQuickTrack={handleLandingQuickTrack}
        onSelectCategory={handleLandingSelectCategory}
        isSignedIn={isAuthenticated}
        isAdmin={activeIsAdmin}
      />
    );
  }

  if (currentView === 'api-docs' && !isAuthenticated) {
    return <ApiDocsPage onBack={handleNavigate} isInsidePortal={false} />;
  }

  if (currentView === 'auth' || !isAuthenticated || !activeProfile) {
    return (
      <AuthPage
        firebaseUser={firebaseUser}
        profile={firebaseProfile}
        isAdmin={firebaseIsAdmin}
        onProfileSaved={(saved) => setFirebaseProfile(saved)}
        onSessionAuthenticated={handleSessionAuthenticated}
        onNavigate={handleNavigate}
      />
    );
  }

  const unreadNotifications = activeIsAdmin
    ? complaints.filter((c) => c.status === 'Pending' || c.status === 'Submitted').length
    : notifications.filter((n) => !n.isRead).length;
  const sessionRefreshProp = sessionUser ? () => void refreshSessionData() : undefined;

  return (
    <PortalSidebar
      currentView={currentView}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
      profile={activeProfile}
      isAdmin={activeIsAdmin}
      isSuperAdmin={activeIsSuperAdmin}
      unreadNotifications={unreadNotifications}
      headerSearch={headerSearch}
      onHeaderSearchChange={setHeaderSearch}
    >
      {currentView === 'student-dashboard' && (
        <StudentDashboardPage
          complaints={complaints}
          notifications={notifications}
          loading={loadingData}
          externalSearch={headerSearch}
          onNavigate={handleNavigate}
          onInspectComplaint={handleInspectComplaint}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'student-complaints' && (
        <StudentComplaintsPage
          complaints={complaints}
          loading={loadingData}
          externalSearch={headerSearch}
          onNavigate={handleNavigate}
          onInspectComplaint={handleInspectComplaint}
        />
      )}

      {currentView === 'submit-complaint' && (
        <SubmitComplaintPage
          profile={activeProfile}
          initialCategory={preselectedCategory}
          onNavigate={handleNavigate}
          onInspectComplaint={handleInspectComplaint}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'track-complaint' && (
        <ComplaintTrackingPage
          initialTrackingId={activeTrackingId}
          complaints={complaints}
          uid={activeUid}
          isAdmin={activeIsAdmin}
        />
      )}

      {currentView === 'notifications' && (
        <NotificationsPage
          isAdmin={activeIsAdmin}
          notifications={notifications}
          complaints={complaints}
          onInspectComplaint={handleInspectComplaint}
          onSelectComplaintForManage={handleSelectComplaintForManage}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {(currentView === 'profile' ||
        currentView === 'edit-profile' ||
        currentView === 'change-password' ||
        currentView === 'settings') && (
        <ProfileSettingsPage
          mode={currentView}
          profile={activeProfile}
          isAdmin={activeIsAdmin}
          isSuperAdmin={activeIsSuperAdmin}
          isSessionAuth={Boolean(sessionUser)}
          canEditFirestoreProfile={Boolean(!sessionUser && firebaseUser)}
          onProfileSaved={(updated) => {
            if (sessionUser) {
              setSessionUser(updated);
            } else {
              setFirebaseProfile(updated);
            }
          }}
          onNavigate={handleNavigate}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-dashboard' && activeIsAdmin && (
        <AdminDashboardPage
          complaints={complaints}
          departments={departments}
          adminProfile={activeProfile}
          studentsCount={
            allUsers.filter(
              (u) =>
                u.role === 'student' &&
                u.accountStatus !== 'removed' &&
                !u.deletedAt &&
                !u.removedAt,
            ).length
          }
          loading={loadingData}
          isSessionAuth={Boolean(sessionUser)}
          isSuperAdmin={activeIsSuperAdmin}
          allowAdminComplaintDelete={allowAdminComplaintDelete}
          externalSearch={headerSearch}
          onNavigate={handleNavigate}
          onSelectComplaintForManage={handleSelectComplaintForManage}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-complaints' && activeIsAdmin && (
        <AdminComplaintsPage
          complaints={complaints}
          departments={departments}
          adminProfile={activeProfile}
          initialComplaintId={selectedAdminComplaintId}
          isSessionAuth={Boolean(sessionUser)}
          isSuperAdmin={activeIsSuperAdmin}
          allowAdminComplaintDelete={allowAdminComplaintDelete}
          onAdminDeletePermissionChanged={setAllowAdminComplaintDelete}
          onNavigate={handleNavigate}
          externalSearch={headerSearch}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-students' && activeIsAdmin && (
        <AdminStudentsPage
          users={allUsers}
          complaints={complaints}
          isSessionAuth={Boolean(sessionUser)}
          isSuperAdmin={activeIsSuperAdmin}
          currentAdminUid={activeUid}
          adminProfile={activeProfile}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-departments' && activeIsAdmin && (
        <AdminDepartmentsPage
          departments={departments}
          complaints={complaints}
          isSessionAuth={Boolean(sessionUser)}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-analytics' && activeIsAdmin && (
        <AdminAnalyticsPage complaints={complaints} />
      )}

      {currentView === 'admin-audit-logs' && activeIsSuperAdmin && (
        <AdminAuditLogsPage
          adminProfile={activeProfile}
          isSuperAdmin={activeIsSuperAdmin}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'admin-management' && activeIsSuperAdmin && (
        <AdminManagementPage
          allUsers={allUsers}
          currentAdminUid={activeUid}
          adminProfile={activeProfile}
          onNavigate={handleNavigate}
          onDataRefresh={sessionRefreshProp}
        />
      )}

      {currentView === 'api-docs' && (
        <ApiDocsPage onBack={handleNavigate} isInsidePortal={true} />
      )}
    </PortalSidebar>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <UCMSWorkspace />
    </ErrorBoundary>
  );
}
