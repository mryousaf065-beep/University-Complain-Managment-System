import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalSidebar } from './components/PortalSidebar';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { toMillis } from './lib/format';
import {
  checkIsAdmin,
  ensureDefaultDepartments,
  fetchUserProfile,
} from './lib/ucmsService';
import { AdminComplaintsPage } from './pages/AdminComplaintsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { ApiDocsPage } from './pages/ApiDocsPage';
import { AuthPage } from './pages/AuthPage';
import { ComplaintTrackingPage } from './pages/ComplaintTrackingPage';
import { LandingPage } from './pages/LandingPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { SubmitComplaintPage } from './pages/SubmitComplaintPage';
import type {
  AppView,
  ComplaintRecord,
  DepartmentRecord,
  NotificationRecord,
  UserProfile,
} from './types/ucms';

function UCMSWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>('landing');

  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [activeTrackingId, setActiveTrackingId] = useState('');
  const [selectedAdminComplaintId, setSelectedAdminComplaintId] = useState<string | null>(null);

  // 1. Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setComplaints([]);
        setNotifications([]);
        setDepartments([]);
        setAllUsers([]);
        setAuthReady(true);
        return;
      }

      try {
        const [adminFlag, existingProfile] = await Promise.all([
          checkIsAdmin(user.uid, user.email),
          fetchUserProfile(user.uid),
        ]);
        setIsAdmin(adminFlag);
        setProfile(existingProfile);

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
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // 2. Real-Time Complaints Listener (Strict Role Scoping)
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;
    setLoadingData(true);

    const path = 'complaints';
    const q = isAdmin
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
  }, [authReady, firebaseUser?.uid, profile?.uid, isAdmin]);

  // 3. Real-Time Student Notifications Listener
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isAdmin) return;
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
  }, [authReady, firebaseUser?.uid, profile?.uid, isAdmin]);

  // 4. Admin-only Real-Time Users & Departments Listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || !isAdmin) return;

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
  }, [authReady, firebaseUser?.uid, profile?.uid, isAdmin]);

  const handleNavigate = (view: AppView) => {
    if (view === 'landing' || view === 'api-docs' || view === 'auth') {
      setCurrentView(view);
      return;
    }
    if (!firebaseUser || !profile) {
      setCurrentView('auth');
      return;
    }
    if (
      (view === 'admin-dashboard' ||
        view === 'admin-complaints' ||
        view === 'admin-students') &&
      !isAdmin
    ) {
      setCurrentView('student-dashboard');
      return;
    }
    setCurrentView(view);
  };

  const handleInspectComplaint = (trackingId: string) => {
    setActiveTrackingId(trackingId);
    setCurrentView('track-complaint');
  };

  const handleSelectComplaintForManage = (complaintId: string) => {
    setSelectedAdminComplaintId(complaintId);
    setCurrentView('admin-complaints');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading University Complaint System...</div>
      </div>
    );
  }

  if (currentView === 'landing') {
    return (
      <LandingPage
        onNavigate={handleNavigate}
        isSignedIn={Boolean(firebaseUser && profile)}
        isAdmin={isAdmin}
      />
    );
  }

  if (currentView === 'api-docs' && (!firebaseUser || !profile)) {
    return <ApiDocsPage onBack={handleNavigate} isInsidePortal={false} />;
  }

  if (currentView === 'auth' || !firebaseUser || !profile) {
    return (
      <AuthPage
        firebaseUser={firebaseUser}
        profile={profile}
        isAdmin={isAdmin}
        onProfileSaved={(saved) => setProfile(saved)}
        onNavigate={handleNavigate}
      />
    );
  }

  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  return (
    <PortalSidebar
      currentView={currentView}
      onNavigate={handleNavigate}
      profile={profile}
      isAdmin={isAdmin}
      unreadNotifications={unreadNotifications}
    >
      {currentView === 'student-dashboard' && (
        <StudentDashboardPage
          complaints={complaints}
          notifications={notifications}
          loading={loadingData}
          onNavigate={handleNavigate}
          onInspectComplaint={handleInspectComplaint}
        />
      )}

      {currentView === 'submit-complaint' && (
        <SubmitComplaintPage
          profile={profile}
          onNavigate={handleNavigate}
          onInspectComplaint={handleInspectComplaint}
        />
      )}

      {currentView === 'track-complaint' && (
        <ComplaintTrackingPage
          initialTrackingId={activeTrackingId}
          complaints={complaints}
          uid={firebaseUser.uid}
          isAdmin={isAdmin}
        />
      )}

      {currentView === 'admin-dashboard' && isAdmin && (
        <AdminDashboardPage
          complaints={complaints}
          departments={departments}
          adminProfile={profile}
          studentsCount={allUsers.filter((u) => u.role === 'student').length}
          loading={loadingData}
          onNavigate={handleNavigate}
          onSelectComplaintForManage={handleSelectComplaintForManage}
        />
      )}

      {currentView === 'admin-complaints' && isAdmin && (
        <AdminComplaintsPage
          complaints={complaints}
          departments={departments}
          adminProfile={profile}
          initialComplaintId={selectedAdminComplaintId}
        />
      )}

      {currentView === 'admin-students' && isAdmin && (
        <AdminStudentsPage
          users={allUsers}
          complaints={complaints}
          currentAdminUid={firebaseUser.uid}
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
