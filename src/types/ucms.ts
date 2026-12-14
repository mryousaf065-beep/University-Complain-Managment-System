import type { Timestamp } from 'firebase/firestore';

export type TimestampValue = Timestamp | string | null | undefined;

export const COMPLAINT_CATEGORIES = [
  'Academic Issues',
  'Teachers and Faculty',
  'Examination Issues',
  'Fee and Accounts',
  'Hostel Issues',
  'Transport Issues',
  'Library Issues',
  'IT and Internet Issues',
  'Other Issues',
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;

export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export type UserRole = 'student' | 'admin' | 'super_admin';
export type AccountStatus = 'active' | 'suspended' | 'removed';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  studentId: string;
  program: string;
  department: string;
  semester?: string;
  phone: string;
  avatarUrl?: string;
  role: UserRole;
  accountStatus?: AccountStatus;
  isActive?: boolean;
  deletedAt?: string;
  removedAt?: string;
  removedBy?: string;
  statusReason?: string;
  complaintCount?: number;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  contactOffice: string;
  slaHours: number;
  description: string;
  createdAt?: TimestampValue;
}

export interface ComplaintRecord {
  id: string;
  trackingId: string;
  studentUid: string;
  studentName: string;
  studentEmail: string;
  studentIdNumber: string;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assignedDepartmentId: string;
  assignedDepartmentName: string;
  adminRemarks: string;
  attachmentUrl: string;
  attachmentName: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deletedByName?: string;
  deletedByRole?: string;
  deleteReason?: string;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface ComplaintUpdateRecord {
  id: string;
  complaintId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  oldStatus: string;
  newStatus: ComplaintStatus;
  departmentName: string;
  remarks: string;
  createdAt?: TimestampValue;
}

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  complaintId: string;
  trackingId: string;
  title: string;
  message: string;
  newStatus: ComplaintStatus;
  isRead: boolean;
  createdAt?: TimestampValue;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUid: string;
  adminName: string;
  adminEmail: string;
  actionType: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  previousValues: string;
  updatedValues: string;
  createdAt?: TimestampValue;
}

export interface SystemSettingsRecord {
  portalName: string;
  allowStudentRegistration: string;
  allowComplaintAttachments: string;
  allowAdminComplaintDelete: string;
  defaultSlaHours: string;
  portalAnnouncement: string;
}

export interface PortalConfigRecord {
  portalName: string;
  allowStudentRegistration: boolean;
  allowComplaintAttachments: boolean;
  portalAnnouncement: string;
}

export type AppView =
  | 'landing'
  | 'auth'
  | 'student-dashboard'
  | 'student-complaints'
  | 'submit-complaint'
  | 'track-complaint'
  | 'notifications'
  | 'profile'
  | 'edit-profile'
  | 'change-password'
  | 'settings'
  | 'admin-dashboard'
  | 'admin-complaints'
  | 'admin-students'
  | 'admin-departments'
  | 'admin-analytics'
  | 'admin-management'
  | 'admin-audit-logs'
  | 'api-docs';

export const DEFAULT_DEPARTMENTS: Omit<DepartmentRecord, 'createdAt'>[] = [
  {
    id: 'academic',
    name: 'Office of Academic Affairs',
    contactOffice: 'Administration Block, Room 104',
    slaHours: 48,
    description: 'Course registration, curriculum conflicts, and credit transfers.',
  },
  {
    id: 'faculty',
    name: 'Faculty & Deans Council',
    contactOffice: 'Academic Wing, Suite 210',
    slaHours: 72,
    description: 'Faculty conduct, class scheduling, and instructional grievances.',
  },
  {
    id: 'examinations',
    name: 'Controller of Examinations',
    contactOffice: 'Exam Cell Building, Ground Floor',
    slaHours: 24,
    description: 'Grade re-evaluations, exam timetables, and transcript holds.',
  },
  {
    id: 'finance',
    name: 'Student Accounts & Finance',
    contactOffice: 'Bursar Hall, Counter 1-4',
    slaHours: 48,
    description: 'Tuition invoices, scholarship disbursements, and fee refunds.',
  },
  {
    id: 'hostel',
    name: 'Residential & Hostel Services',
    contactOffice: 'Student Village Warden Office',
    slaHours: 24,
    description: 'Dormitory maintenance, utilities, and dining hall standards.',
  },
  {
    id: 'transport',
    name: 'Campus Transport Authority',
    contactOffice: 'North Gate Fleet Office',
    slaHours: 36,
    description: 'Shuttle routes, bus passes, and transit schedules.',
  },
  {
    id: 'library',
    name: 'Central Library Administration',
    contactOffice: 'Main Library, Mezzanine Desk',
    slaHours: 48,
    description: 'Digital journal access, book lending, and study hall facilities.',
  },
  {
    id: 'it_support',
    name: 'Information Technology Services',
    contactOffice: 'Tech Center, Helpdesk Lab 2',
    slaHours: 12,
    description: 'Campus Wi-Fi, LMS access, student email, and lab hardware.',
  },
  {
    id: 'student_affairs',
    name: 'Office of Student Affairs',
    contactOffice: 'Student Union Building, Room 12',
    slaHours: 48,
    description: 'General campus welfare, student organizations, and interdisciplinary matters.',
  },
];

export const SEMESTER_OPTIONS = [
  '1st Semester',
  '2nd Semester',
  '3rd Semester',
  '4th Semester',
  '5th Semester',
  '6th Semester',
  '7th Semester',
  '8th Semester',
  'Graduate / MS',
  'PhD Research',
] as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mryousaf065@gmail.com';
