import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_DEPARTMENTS,
  type AdminAuditLogRecord,
  type ComplaintCategory,
  type ComplaintPriority,
  type ComplaintRecord,
  type ComplaintStatus,
  type ComplaintUpdateRecord,
  type DepartmentRecord,
  type NotificationRecord,
  type SystemSettingsRecord,
  type UserProfile,
  type UserRole,
} from '../types/ucms';
import { apiUrl } from './apiBase';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { generateTrackingId, toMillis } from './format';

async function sessionApiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(apiUrl(url), {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(options.headers || {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as T & { detail?: string };
  if (!response.ok) {
    throw new Error(payload.detail || 'Request failed.');
  }
  return payload;
}

function isUsingSessionApi(): boolean {
  return !auth.currentUser;
}

export async function fetchSessionPortalData(isAdminUser: boolean): Promise<{
  complaints: ComplaintRecord[];
  notifications: NotificationRecord[];
  departments: DepartmentRecord[];
  users: UserProfile[];
}> {
  const [complaints, departments, notifications, users] = await Promise.all([
    sessionApiFetch<ComplaintRecord[]>('/api/complaints'),
    sessionApiFetch<DepartmentRecord[]>('/api/departments'),
    isAdminUser
      ? Promise.resolve<NotificationRecord[]>([])
      : sessionApiFetch<NotificationRecord[]>('/api/notifications'),
    isAdminUser
      ? sessionApiFetch<UserProfile[]>('/api/admin/students')
      : Promise.resolve<UserProfile[]>([]),
  ]);
  return { complaints, notifications, departments, users };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsAdmin(uid: string, email: string | null): Promise<boolean> {
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && auth.currentUser?.emailVerified) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createOrUpdateUserProfile(input: {
  uid: string;
  email: string;
  fullName: string;
  studentId: string;
  program: string;
  department: string;
  phone: string;
  isExisting: boolean;
  isAdminUser: boolean;
}): Promise<UserProfile> {
  const path = `users/${input.uid}`;
  try {
    const ref = doc(db, 'users', input.uid);
    if (!input.isExisting) {
      const payload = {
        uid: input.uid,
        fullName: input.fullName.trim().slice(0, 120),
        email: input.email.trim().slice(0, 160),
        studentId: input.studentId.trim().slice(0, 40),
        program: input.program.trim().slice(0, 120),
        department: input.department.trim().slice(0, 120),
        phone: input.phone.trim().slice(0, 30),
        role: input.isAdminUser ? ('admin' as const) : ('student' as const),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      const created = await getDoc(ref);
      return created.data() as UserProfile;
    } else {
      await updateDoc(ref, {
        fullName: input.fullName.trim().slice(0, 120),
        studentId: input.studentId.trim().slice(0, 40),
        program: input.program.trim().slice(0, 120),
        department: input.department.trim().slice(0, 120),
        phone: input.phone.trim().slice(0, 30),
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(ref);
      return updated.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureDefaultDepartments(): Promise<DepartmentRecord[]> {
  const path = 'departments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    if (!snap.empty) {
      return snap.docs.map((d) => d.data() as DepartmentRecord);
    }
    const batch = writeBatch(db);
    for (const dept of DEFAULT_DEPARTMENTS) {
      const ref = doc(db, path, dept.id);
      batch.set(ref, {
        ...dept,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const seeded = await getDocs(query(collection(db, path), limit(50)));
    return seeded.docs.map((d) => d.data() as DepartmentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadAttachment(file: File): Promise<{ url: string; originalName: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const user = auth.currentUser;
  const headers: Record<string, string> = {};
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(apiUrl('/api/uploads'), {
    method: 'POST',
    credentials: 'include',
    headers,
    body: formData,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new Error(errBody.detail || 'Attachment upload failed.');
  }

  const uploaded = (await response.json()) as { url: string; originalName: string };
  return {
    ...uploaded,
    url: uploaded.url.startsWith('/') ? apiUrl(uploaded.url) : uploaded.url,
  };
}

export async function submitComplaint(input: {
  profile: UserProfile;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  attachmentFile: File | null;
}): Promise<{ complaintId: string; trackingId: string }> {
  let attachmentUrl = '';
  let attachmentName = '';

  if (input.attachmentFile) {
    const uploaded = await uploadAttachment(input.attachmentFile);
    attachmentUrl = uploaded.url.slice(0, 500);
    attachmentName = uploaded.originalName.slice(0, 200);
  }

  if (isUsingSessionApi()) {
    return sessionApiFetch<{ complaintId: string; trackingId: string }>('/api/complaints', {
      method: 'POST',
      body: JSON.stringify({
        category: input.category,
        title: input.title.trim(),
        description: input.description.trim(),
        priority: input.priority,
        attachmentUrl,
        attachmentName,
      }),
    });
  }

  const complaintRef = doc(collection(db, 'complaints'));
  const updateRef = doc(collection(db, 'complaints', complaintRef.id, 'updates'));
  const trackingId = generateTrackingId();

  const path = `complaints/${complaintRef.id}`;
  try {
    await setDoc(complaintRef, {
      trackingId,
      studentUid: input.profile.uid,
      studentName: input.profile.fullName.slice(0, 120),
      studentEmail: input.profile.email.slice(0, 160),
      studentIdNumber: (input.profile.studentId || '').slice(0, 40),
      category: input.category,
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 5000),
      priority: input.priority,
      status: 'Pending',
      assignedDepartmentId: '',
      assignedDepartmentName: '',
      adminRemarks: '',
      attachmentUrl,
      attachmentName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(updateRef, {
      complaintId: complaintRef.id,
      actorUid: input.profile.uid,
      actorName: input.profile.fullName.slice(0, 120),
      actorRole: 'student',
      oldStatus: 'New',
      newStatus: 'Pending',
      departmentName: '',
      remarks: 'Complaint submitted via student portal.',
      createdAt: serverTimestamp(),
    });

    return { complaintId: complaintRef.id, trackingId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComplaintByAdmin(input: {
  complaint: ComplaintRecord;
  adminProfile: UserProfile;
  title?: string;
  description?: string;
  category?: ComplaintCategory;
  newStatus: ComplaintStatus;
  newPriority: ComplaintPriority;
  departmentId: string;
  departmentName: string;
  adminRemarks: string;
}): Promise<void> {
  if (isUsingSessionApi()) {
    await sessionApiFetch(`/api/admin/complaints/${encodeURIComponent(input.complaint.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: input.title,
        description: input.description,
        category: input.category,
        newStatus: input.newStatus,
        newPriority: input.newPriority,
        departmentId: input.departmentId,
        departmentName: input.departmentName,
        adminRemarks: input.adminRemarks,
      }),
    });
    return;
  }

  const path = `complaints/${input.complaint.id}`;
  try {
    const complaintRef = doc(db, 'complaints', input.complaint.id);
    const updateRef = doc(collection(db, 'complaints', input.complaint.id, 'updates'));
    const notifRef = doc(collection(db, 'notifications'));

    const remarksTrimmed = input.adminRemarks.trim().slice(0, 2000);
    const firestoreStatus =
      input.newStatus === 'Submitted'
        ? 'Pending'
        : input.newStatus === 'In Progress'
          ? 'Under Review'
          : input.newStatus;

    await updateDoc(complaintRef, {
      status: firestoreStatus,
      priority: input.newPriority,
      assignedDepartmentId: input.departmentId.slice(0, 64),
      assignedDepartmentName: input.departmentName.slice(0, 120),
      adminRemarks: remarksTrimmed,
      updatedAt: serverTimestamp(),
    });

    await setDoc(updateRef, {
      complaintId: input.complaint.id,
      actorUid: input.adminProfile.uid,
      actorName: input.adminProfile.fullName.slice(0, 120),
      actorRole: 'admin',
      oldStatus: input.complaint.status,
      newStatus: firestoreStatus,
      departmentName: input.departmentName.slice(0, 120),
      remarks:
        remarksTrimmed ||
        `Status changed from ${input.complaint.status} to ${firestoreStatus}.`,
      createdAt: serverTimestamp(),
    });

    const deptSuffix = input.departmentName
      ? ` Assigned to ${input.departmentName}.`
      : '';
    const notifMessage = remarksTrimmed
      ? `${remarksTrimmed.slice(0, 380)}${deptSuffix}`
      : `Status updated from ${input.complaint.status} to ${firestoreStatus}.${deptSuffix}`;

    await setDoc(notifRef, {
      recipientUid: input.complaint.studentUid,
      complaintId: input.complaint.id,
      trackingId: input.complaint.trackingId,
      title: `${input.complaint.trackingId} marked ${firestoreStatus}`,
      message: notifMessage.slice(0, 500),
      newStatus: firestoreStatus,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComplaintByAdmin(complaintId: string): Promise<void> {
  if (!isUsingSessionApi()) {
    throw new Error('Safe complaint archival requires session admin authentication.');
  }
  await sessionApiFetch(`/api/admin/complaints/${encodeURIComponent(complaintId)}`, {
    method: 'DELETE',
  });
}

export async function fetchStudentDetailByAdmin(uid: string): Promise<{
  student: UserProfile;
  complaints: ComplaintRecord[];
}> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}`);
}

export async function updateStudentByAdmin(
  uid: string,
  payload: {
    fullName: string;
    email: string;
    studentId: string;
    department: string;
    program: string;
    semester: string;
    phone: string;
    avatarUrl?: string;
  },
): Promise<{ user: UserProfile }> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function setStudentStatusByAdmin(
  uid: string,
  isActive: boolean,
  reason = '',
): Promise<{ user: UserProfile; message?: string }> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      isActive,
      status: isActive ? 'active' : 'suspended',
      reason,
    }),
  });
}

export async function resetStudentPasswordByAdmin(
  uid: string,
  newPassword: string,
): Promise<{ message: string }> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

export async function removeStudentByAdmin(
  uid: string,
  reason = '',
): Promise<{ user: UserProfile; message?: string }> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
}

export async function restoreStudentByAdmin(
  uid: string,
  reason = '',
): Promise<{ user: UserProfile; message?: string }> {
  return sessionApiFetch(`/api/admin/students/${encodeURIComponent(uid)}/restore`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function deleteStudentByAdmin(uid: string): Promise<void> {
  await removeStudentByAdmin(uid);
}

export async function fetchAdminsList(): Promise<UserProfile[]> {
  return sessionApiFetch<UserProfile[]>('/api/admin/admins');
}

export async function createAdminAccount(payload: {
  fullName: string;
  email: string;
  staffId: string;
  department: string;
  program: string;
  phone: string;
  role: 'admin' | 'super_admin';
  password: string;
}): Promise<{ user: UserProfile }> {
  return sessionApiFetch('/api/admin/admins', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminAccount(
  uid: string,
  payload: {
    fullName: string;
    department: string;
    program: string;
    phone: string;
    role: UserRole;
  },
): Promise<{ user: UserProfile }> {
  return sessionApiFetch(`/api/admin/admins/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function setAdminStatus(uid: string, isActive: boolean): Promise<void> {
  await sessionApiFetch(`/api/admin/admins/${encodeURIComponent(uid)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export async function deleteAdminAccount(uid: string): Promise<void> {
  await sessionApiFetch(`/api/admin/admins/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

export async function createDepartmentByAdmin(payload: {
  name: string;
  contactOffice: string;
  slaHours: number;
  description: string;
}): Promise<DepartmentRecord> {
  return sessionApiFetch('/api/admin/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateDepartmentByAdmin(
  deptId: string,
  payload: {
    name: string;
    contactOffice: string;
    slaHours: number;
    description: string;
  },
): Promise<void> {
  await sessionApiFetch(`/api/admin/departments/${encodeURIComponent(deptId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminAuditLogs(actionType = 'All'): Promise<AdminAuditLogRecord[]> {
  const qs = actionType && actionType !== 'All' ? `?actionType=${encodeURIComponent(actionType)}` : '';
  return sessionApiFetch<AdminAuditLogRecord[]>(`/api/admin/audit-logs${qs}`);
}

export async function fetchAdminSettings(): Promise<SystemSettingsRecord> {
  return sessionApiFetch<SystemSettingsRecord>('/api/admin/settings');
}

export async function updateAdminSettings(
  payload: Partial<{
    portalName: string;
    allowStudentRegistration: boolean;
    allowComplaintAttachments: boolean;
    defaultSlaHours: number;
    portalAnnouncement: string;
  }>,
): Promise<SystemSettingsRecord> {
  return sessionApiFetch<SystemSettingsRecord>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function subscribeToComplaintUpdates(
  complaintId: string,
  onData: (rows: ComplaintUpdateRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  if (isUsingSessionApi()) {
    let active = true;
    const load = () => {
      sessionApiFetch<ComplaintUpdateRecord[]>(
        `/api/complaints/${encodeURIComponent(complaintId)}/updates`,
      )
        .then((rows) => {
          if (active) {
            onData([...rows].sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt)));
          }
        })
        .catch((err) => {
          if (active && onError) onError(err);
        });
    };
    load();
    const timer = window.setInterval(load, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }

  const path = `complaints/${complaintId}/updates`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ComplaintUpdateRecord, 'id'>),
        }))
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function findComplaintByTrackingId(
  trackingId: string,
  uid: string,
  isAdminUser: boolean,
): Promise<ComplaintRecord | null> {
  const normalized = trackingId.trim().toUpperCase();
  if (isUsingSessionApi()) {
    try {
      return await sessionApiFetch<ComplaintRecord>(
        `/api/complaints/track/${encodeURIComponent(normalized)}`,
      );
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('no complaint found')) {
        return null;
      }
      throw err;
    }
  }

  const path = 'complaints';
  try {
    const q = isAdminUser
      ? query(collection(db, path), where('trackingId', '==', normalized), limit(1))
      : query(
          collection(db, path),
          where('studentUid', '==', uid),
          where('trackingId', '==', normalized),
          limit(1),
        );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return {
      id: d.id,
      ...(d.data() as Omit<ComplaintRecord, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (isUsingSessionApi()) {
    await sessionApiFetch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
    });
    return;
  }

  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  if (isUsingSessionApi()) {
    await sessionApiFetch('/api/notifications/read-all', { method: 'POST' });
    return;
  }

  const path = 'notifications';
  try {
    const batch = writeBatch(db);
    for (const id of ids) {
      batch.update(doc(db, 'notifications', id), { isRead: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setStudentAdminRole(
  student: UserProfile,
  grantAdmin: boolean,
  role?: UserRole,
): Promise<void> {
  if (isUsingSessionApi()) {
    await sessionApiFetch(`/api/admin/students/${encodeURIComponent(student.uid)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ grantAdmin, role }),
    });
    return;
  }

  const path = `admins/${student.uid}`;
  try {
    const adminRef = doc(db, 'admins', student.uid);
    const userRef = doc(db, 'users', student.uid);
    if (grantAdmin) {
      await setDoc(adminRef, {
        uid: student.uid,
        email: student.email,
        grantedAt: serverTimestamp(),
      });
      await updateDoc(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(adminRef);
      await updateDoc(userRef, {
        role: 'student',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
