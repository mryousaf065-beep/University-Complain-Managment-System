/**
 * Phase 0 Adversarial Security Spec Verification Reference
 * Documents the 12 Dirty Dozen assertions against firestore.rules.
 */
export const dirtyDozenAssertions = [
  { id: 1, name: 'Self-Privilege Escalation on user create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Profile Role Tampering on user update', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-Student PII Read on /users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Unscoped Complaint List query by student', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity Spoofing on complaint create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Status Shortcutting on complaint create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Shadow Field Injection on complaint create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Student Mutating Admin Fields on complaint update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized Document ID Poisoning', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unverified Admin Email Spoofing', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Client Timestamp Forgery on create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Audit Log Update/Delete Tampering', expected: 'PERMISSION_DENIED' },
] as const;
