# UCMS Security Specification

## 1. Data Invariants
1. Every complaint document must belong to the authenticated caller (`studentUid == request.auth.uid`) on creation, start with `status == "Pending"`, have empty initial `adminRemarks` and `assignedDepartmentId`, and carry server-enforced `createdAt == request.time` and `updatedAt == request.time`.
2. Users cannot self-assign `role == "admin"` during user profile creation or update; only the bootstrapped admin (`mryousaf065@gmail.com` with `email_verified == true`) or UIDs recorded in `/admins/{uid}` possess administrative authority.
3. Activity history logs (`/complaints/{complaintId}/updates/{updateId}`) are strictly append-only and verify parent complaint ownership or admin privileges via `get()`.
4. User profiles containing PII (`email`, `phone`, `studentId`) are readable only by the profile owner or an admin—never by other students.
5. List queries on `/complaints` and `/notifications` evaluate `resource.data` directly in rules so unauthorized cross-student queries fail with `PERMISSION_DENIED`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Privilege Escalation**: Student sends `POST /users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Profile Role Tampering**: Student updates `/users/{uid}` attempting to change `role` from `"student"` to `"admin"`. Expected: `PERMISSION_DENIED`.
3. **Cross-Student PII Read**: Student A attempts `get` on `/users/{studentB_uid}`. Expected: `PERMISSION_DENIED`.
4. **Unscoped Complaint List**: Student A runs `collection(db, "complaints")` without `where("studentUid", "==", uid)`. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing on Complaint Create**: Student A creates a complaint setting `studentUid: studentB_uid`. Expected: `PERMISSION_DENIED`.
6. **Status Shortcutting on Create**: Student A submits a new complaint with `status: "Resolved"` instead of `"Pending"`. Expected: `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Student A includes an unexpected key `isApprovedByDean: true` in a complaint payload. Expected: `PERMISSION_DENIED`.
8. **Student Mutating Admin Fields**: Student A updates `/complaints/{id}` trying to set `status: "Resolved"` or `adminRemarks: "Approved"`. Expected: `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: Caller attempts to write `/complaints/{1500-char-id}`. Expected: `PERMISSION_DENIED`.
10. **Email Spoofing Without Verification**: Unverified auth token (`email_verified: false`) matching admin email attempts admin write. Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Student submits complaint with backdated `createdAt` not equal to `request.time`. Expected: `PERMISSION_DENIED`.
12. **Audit Log Tampering**: User or admin attempts `update` or `delete` on `/complaints/{id}/updates/{updateId}`. Expected: `PERMISSION_DENIED`.
