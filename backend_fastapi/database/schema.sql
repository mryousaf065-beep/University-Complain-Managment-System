-- ============================================================================
-- University Complaint Management System (UCMS)
-- MySQL 8.0+ Relational Database Schema
-- ============================================================================

CREATE DATABASE IF NOT EXISTS university_complaint_system
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE university_complaint_system;

-- 1. Users Table (Students & Administrators)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  student_id VARCHAR(40) NULL UNIQUE,
  program VARCHAR(120) NULL,
  department VARCHAR(120) NULL,
  phone VARCHAR(30) NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_student_id (student_id),
  INDEX idx_users_email_verified (email_verified)
) ENGINE=InnoDB;

-- 1b. Email OTP Verification Sessions (Hashed OTPs, never plaintext)
CREATE TABLE IF NOT EXISTS email_otps (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  email VARCHAR(160) NOT NULL,
  otp_hash VARCHAR(160) NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 5,
  last_sent_at DATETIME NOT NULL,
  invalidated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_email_otps_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_email_otps_email (email),
  INDEX idx_email_otps_user (user_id, invalidated)
) ENGINE=InnoDB;

-- 2. Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL UNIQUE,
  contact_office VARCHAR(160) NOT NULL,
  sla_hours INT UNSIGNED NOT NULL DEFAULT 48,
  description VARCHAR(400) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tracking_id VARCHAR(32) NOT NULL UNIQUE,
  student_id BIGINT UNSIGNED NOT NULL,
  department_id BIGINT UNSIGNED NULL,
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
  status ENUM('Pending', 'Under Review', 'Resolved', 'Rejected') NOT NULL DEFAULT 'Pending',
  admin_remarks TEXT NULL,
  attachment_path VARCHAR(500) NULL,
  attachment_name VARCHAR(200) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_student
    FOREIGN KEY (student_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_complaints_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_complaints_student (student_id),
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_category (category),
  INDEX idx_complaints_created (created_at DESC)
) ENGINE=InnoDB;

-- 4. Complaint Updates (Audit History)
CREATE TABLE IF NOT EXISTS complaint_updates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id BIGINT UNSIGNED NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  old_status VARCHAR(40) NOT NULL,
  new_status ENUM('Pending', 'Under Review', 'Resolved', 'Rejected') NOT NULL,
  department_name VARCHAR(120) NULL,
  remarks TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_updates_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_updates_actor
    FOREIGN KEY (updated_by) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_updates_complaint (complaint_id, created_at)
) ENGINE=InnoDB;

-- 5. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  complaint_id BIGINT UNSIGNED NOT NULL,
  tracking_id VARCHAR(32) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  new_status ENUM('Pending', 'Under Review', 'Resolved', 'Rejected') NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_notifications_user_unread (user_id, is_read, created_at DESC)
) ENGINE=InnoDB;

-- Seed Core University Departments
INSERT IGNORE INTO departments (code, name, contact_office, sla_hours, description) VALUES
  ('academic', 'Office of Academic Affairs', 'Administration Block, Room 104', 48, 'Course registration, curriculum conflicts, and credit transfers.'),
  ('faculty', 'Faculty & Deans Council', 'Academic Wing, Suite 210', 72, 'Faculty conduct, class scheduling, and instructional grievances.'),
  ('examinations', 'Controller of Examinations', 'Exam Cell Building, Ground Floor', 24, 'Grade re-evaluations, exam timetables, and transcript holds.'),
  ('finance', 'Student Accounts & Finance', 'Bursar Hall, Counter 1-4', 48, 'Tuition invoices, scholarship disbursements, and fee refunds.'),
  ('hostel', 'Residential & Hostel Services', 'Student Village Warden Office', 24, 'Dormitory maintenance, utilities, and dining hall standards.'),
  ('transport', 'Campus Transport Authority', 'North Gate Fleet Office', 36, 'Shuttle routes, bus passes, and transit schedules.'),
  ('library', 'Central Library Administration', 'Main Library, Mezzanine Desk', 48, 'Digital journal access, book lending, and study hall facilities.'),
  ('it_support', 'Information Technology Services', 'Tech Center, Helpdesk Lab 2', 12, 'Campus Wi-Fi, LMS access, student email, and lab hardware.'),
  ('student_affairs', 'Office of Student Affairs', 'Student Union Building, Room 12', 48, 'General campus welfare, clubs, and interdisciplinary matters.');
