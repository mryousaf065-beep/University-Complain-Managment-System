# University Complaint Management System (UCMS) — Local Python + FastAPI + MySQL Guide

This directory contains the complete Python + FastAPI + SQLAlchemy + MySQL backend implementation for the University Complaint Management System.

## 1. Prerequisites
- Python 3.11+
- MySQL Server 8.0+
- Node.js 20+ (for the React frontend)

## 2. MySQL Database Setup
1. Open your MySQL terminal:
   ```bash
   mysql -u root -p
   ```
2. Create the database user and import the schema:
   ```sql
   CREATE USER IF NOT EXISTS 'ucms_user'@'localhost' IDENTIFIED BY 'StrongPassword123!';
   CREATE DATABASE IF NOT EXISTS university_complaint_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   GRANT ALL PRIVILEGES ON university_complaint_system.* TO 'ucms_user'@'localhost';
   FLUSH PRIVILEGES;
   ```
3. Run the schema file to create all 5 tables (`users`, `departments`, `complaints`, `complaint_updates`, `notifications`) and seed the 9 university departments:
   ```bash
   mysql -u ucms_user -p university_complaint_system < backend_fastapi/database/schema.sql
   ```

## 3. FastAPI Backend Installation & Run
1. Navigate into `backend_fastapi`:
   ```bash
   cd backend_fastapi
   python3 -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and fill in your MySQL password and a random JWT secret (`openssl rand -hex 32`):
   ```bash
   cp .env.example .env
   ```
3. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
4. Open Swagger interactive API docs at `http://localhost:8000/docs`.

## 4. Creating an Initial Admin Account in MySQL
Register normally via `POST /api/auth/register` or SQL, then promote the account in MySQL:
```sql
UPDATE users SET role = 'admin' WHERE email = 'admin@university.edu';
```
