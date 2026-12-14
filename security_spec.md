# Security Specification — PTUT Class Management System

## 1. Data Invariants
1. Every domain document (`teachers`, `students`, `subjects`, `classes`, `attendance`) must bind `ownerId` to `request.auth.uid` on creation and preserve `ownerId` + `createdAt` immutably on updates.
2. Users must have `request.auth.token.email_verified == true` for all reads and writes.
3. Users cannot self-assign `role: "admin"` when creating or updating `/users/{userId}` unless they are already verified admins (`isAdmin()`).
4. PII (`email`, `phone`, `guardianPhone`, `officeRoom`) is isolated in `/users/{userId}/private/{docId}`, `/teachers/{teacherId}/private/{docId}`, and `/students/{studentId}/private/{docId}`, strictly accessible only to the record owner or `isAdmin()`.
5. A `ClassSession` cannot be created without existing `/subjects/{subjectId}` and `/teachers/{teacherId}` documents (`exists()`).
6. An `Enrollment` under `/classes/{classId}/enrollments/{studentId}` requires the parent class and referenced student to exist, and access is governed by the parent class's `ownerId` or `isAdmin()`.
7. An `AttendanceSession` cannot be created without an existing `/classes/{classId}` document, and once finalized (`status == 'finalized'`), non-admins cannot mutate it or its child records.
8. Every `allow list` query rule explicitly restricts `resource.data.ownerId == request.auth.uid` (or `isAdmin()`), never delegating filtering solely to the client.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation:** Non-admin creates `/users/{uid}` with `role: "admin"`. -> `PERMISSION_DENIED`
2. **Role Tampering on Update:** Non-admin updates own `/users/{uid}` changing `role` from `"teacher"` to `"admin"`. -> `PERMISSION_DENIED`
3. **Unverified Email Spoof:** Authenticated request with `email: "tariqmukhtarw2@gmail.com"` and `email_verified: false`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection:** Creating a student with extra ghost field `isVerified: true`. -> `PERMISSION_DENIED`
5. **Owner Spoofing:** Teacher A creates a student with `ownerId: "<teacher_B_uid>"`. -> `PERMISSION_DENIED`
6. **Cross-Owner List Scrape:** Teacher A runs `list` on `/students` without `where('ownerId', '==', uid)`. -> `PERMISSION_DENIED`
7. **PII Snooping:** Teacher A requests `get` on `/students/{teacherBStudentId}/private/contact`. -> `PERMISSION_DENIED`
8. **Orphaned Class Creation:** Creating `/classes/{id}` referencing nonexistent `subjectId: "missing-sub"`. -> `PERMISSION_DENIED`
9. **ID Poisoning (Denial of Wallet):** Creating `/subjects/aaa...1500chars` or invalid characters `sub$1`. -> `PERMISSION_DENIED`
10. **Immutable Timestamp Forgery:** Updating a student with modified `createdAt` or non-server `updatedAt`. -> `PERMISSION_DENIED`
11. **Terminal State Bypass:** Non-admin updating an `attendance` session after `status: "finalized"`. -> `PERMISSION_DENIED`
12. **Type/Value Poisoning on Update:** Updating `students/{id}` `semester` to `"fifth"` (string instead of int) or `fullName` > 100 chars. -> `PERMISSION_DENIED`
