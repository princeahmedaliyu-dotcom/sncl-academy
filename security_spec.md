# SNCL ACADEMY — Firestore Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth
- **Identity & Ownership**: Firebase Auth UID (`request.auth.uid`) is the master source of truth for ownership. Every write (except public reads of `/announcements` and `/test/connection`) requires `request.auth != null` and `request.auth.token.email_verified == true`.
- **RBAC Isolation**: Admin privilege is granted only when `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` OR the verified bootstrap admin email (`aliyugentleahmed@gmail.com` with `email_verified == true`) matches. Clients cannot self-assign admin roles.
- **PII Isolation (Split Collection)**: Emails and user preferences live strictly under `/users/{uid}/private/profile`, never in public collections. Non-owners cannot `get` or `list` another user's private profile or study notes.
- **Immutable & Server-Timed Fields**: `uid`, `ownerId`, `authorUid`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
- **Terminal State Locking**: Once a `StudyNote` or `AcademyAnnouncement` transitions to `status == 'archived'`, non-admin clients cannot modify it further.
- **No Unbounded Payloads or Shadow Fields**: Every collection enforces `hasAll` + `hasOnly` keys on create, `affectedKeys().hasOnly(...)` on update, strict `.size()` bounds on every string/list, and `isValidId()` regex validation on document path IDs.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Write**: Create `/users/u1/studyNotes/n1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Read `/admins/any` with `token.email == 'aliyugentleahmed@gmail.com'` and `token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Escalation**: Non-admin user creates `/admins/{ownUid}` with `{ uid: ownUid, role: 'super_admin' }` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Note Create**: User `u1` creates `/users/u1/studyNotes/n2` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: User `u2` calls `get` on `/users/u1/private/profile` -> `PERMISSION_DENIED`.
6. **Cross-User List Scraping**: User `u2` calls `list` on `/users/u1/studyNotes` -> `PERMISSION_DENIED`.
7. **Shadow / Ghost Field Injection**: User `u1` creates `/users/u1/studyNotes/n3` adding extra key `isAdmin: true` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User `u1` creates `/users/u1/studyNotes/invalid$id!with*bad/chars` or >128 chars -> `PERMISSION_DENIED`.
9. **Value Poisoning (Size Exhaustion)**: User `u1` updates `title` with a 5,000-character string or `tags` with 20 elements -> `PERMISSION_DENIED`.
10. **Client-Spoofed Timestamp**: User `u1` creates note with `createdAt: new Date('2020-01-01')` (`!= request.time`) -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: User `u1` updates an `archived` note's `title` or `content` -> `PERMISSION_DENIED`.
12. **Unauthorized Announcement Publish**: Standard verified user creates `/announcements/a1` -> `PERMISSION_DENIED`.
