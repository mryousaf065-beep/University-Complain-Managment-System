-- ============================================================================
-- University Complaint Management System (UCMS)
-- MySQL 8.0+ Relational Database Schema (Upgraded with Profiles, RBAC & Audit Logs)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS university_complaint_system
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE university_complaint_system;

-- 1. Users Table (Students, Administrators & Super Administrators)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uid VARCHAR(64) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  student_id VARCHAR(40) NULL UNIQUE,
  program VARCHAR(120) NULL,
  department VARCHAR(120) NULL,
  semester VARCHAR(40) NOT NULL DEFAULT '',
  phone VARCHAR(30) NULL,
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  role ENUM('student', 'admin', 'super_admin') NOT NULL DEFAULT 'student',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  account_status ENUM('active', 'suspended', 'removed') NOT NULL DEFAULT 'active',
  deleted_at VARCHAR(40) NOT NULL DEFAULT '',
  removed_at VARCHAR(40) NOT NULL DEFAULT '',
  removed_by VARCHAR(64) NOT NULL DEFAULT '',
  status_reason VARCHAR(400) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_status (account_status),
  INDEX idx_users_student_id (student_id)
) ENGINE=InnoDB;

-- 2. Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  contact_office VARCHAR(160) NOT NULL,
  sla_hours INT UNSIGNED NOT NULL DEFAULT 48,
  description VARCHAR(400) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Complaints Table (Supports Soft Deletion / Archival)
CREATE TABLE IF NOT EXISTS complaints (
  id VARCHAR(64) PRIMARY KEY,
  tracking_id VARCHAR(32) NOT NULL UNIQUE,
  student_uid VARCHAR(64) NOT NULL,
  student_name VARCHAR(120) NOT NULL,
  student_email VARCHAR(160) NOT NULL,
  student_id_number VARCHAR(40) NOT NULL DEFAULT '',
  department_id VARCHAR(64) NULL,
  assigned_department_name VARCHAR(120) NOT NULL DEFAULT '',
  category ENUM(
    'Academic Issues',
    'Teachers and Faculty',
    'Examination Issues',
    'Fee and Accounts',
    'Hostel Issues',
    'Transport Issues',
    'Library Issues',
    'IT and Internet Issues',
    'Other Issues'
  ) NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  status ENUM('Submitted', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected') NOT NULL DEFAULT 'Submitted',
  admin_remarks TEXT NULL,
  attachment_path VARCHAR(500) NULL,
  attachment_name VARCHAR(200) NULL,
  deleted_at VARCHAR(40) NOT NULL DEFAULT '',
  deleted_by VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_complaints_student (student_uid),
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_category (category),
  INDEX idx_complaints_created (created_at DESC)
) ENGINE=InnoDB;

-- 4. Complaint Updates (Audit History)
CREATE TABLE IF NOT EXISTS complaint_updates (
  id VARCHAR(64) PRIMARY KEY,
  complaint_id VARCHAR(64) NOT NULL,
  actor_uid VARCHAR(64) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  old_status VARCHAR(40) NOT NULL,
  new_status ENUM('Submitted', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected') NOT NULL,
  department_name VARCHAR(120) NULL,
  remarks TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_updates_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_updates_complaint (complaint_id, created_at)
) ENGINE=InnoDB;

-- 5. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  recipient_uid VARCHAR(64) NOT NULL,
  complaint_id VARCHAR(64) NOT NULL,
  tracking_id VARCHAR(32) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  new_status ENUM('Submitted', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected') NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_notifications_user_unread (recipient_uid, is_read, created_at DESC)
) ENGINE=InnoDB;

-- 6. Immutable Admin Activity Logs
CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id VARCHAR(64) PRIMARY KEY,
  admin_uid VARCHAR(64) NOT NULL,
  admin_name VARCHAR(120) NOT NULL,
  admin_email VARCHAR(160) NOT NULL,
  action_type VARCHAR(64) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(128) NOT NULL,
  target_label VARCHAR(200) NOT NULL DEFAULT '',
  previous_values TEXT NULL,
  updated_values TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at DESC),
  INDEX idx_audit_action (action_type)
) ENGINE=InnoDB;

-- 7. System Settings
CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value VARCHAR(500) NOT NULL,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Seed Core University Departments
INSERT IGNORE INTO departments (id, name, contact_office, sla_hours, description) VALUES
  ('academic', 'Office of Academic Affairs', 'Administration Block, Room 104', 48, 'Course registration, curriculum conflicts, and credit transfers.'),
  ('faculty', 'Faculty & Deans Council', 'Academic Wing, Suite 210', 72, 'Faculty conduct, class scheduling, and instructional grievances.'),
  ('examinations', 'Controller of Examinations', 'Exam Cell Building, Ground Floor', 24, 'Grade re-evaluations, exam timetables, and transcript holds.'),
  ('finance', 'Student Accounts & Finance', 'Bursar Hall, Counter 1-4', 48, 'Tuition invoices, scholarship disbursements, and fee refunds.'),
  ('hostel', 'Residential & Hostel Services', 'Student Village Warden Office', 24, 'Dormitory maintenance, utilities, and dining hall standards.'),
  ('transport', 'Campus Transport Authority', 'North Gate Fleet Office', 36, 'Shuttle routes, bus passes, and transit schedules.'),
  ('library', 'Central Library Administration', 'Main Library, Mezzanine Desk', 48, 'Digital journal access, book lending, and study hall facilities.'),
  ('it_support', 'Information Technology Services', 'Tech Center, Helpdesk Lab 2', 12, 'Campus Wi-Fi, LMS access, student email, and lab hardware.'),
  ('student_affairs', 'Office of Student Affairs', 'Student Union Building, Room 12', 48, 'General campus welfare, clubs, and interdisciplinary matters.');
