# Firestore Security Specification — views rec.

## Data Invariants
1. **Default Deny**: All unmatched paths deny both `read` and `write`.
2. **Admin Authorization**: Only a verified Firebase user matching the bootstrapped admin email (`yuttasas.54@gmail.com` with `email_verified == true`) or present in `/admins/{request.auth.uid}` can `list`, `create`, `update`, or `delete` `/branches/{slug}` documents.
3. **Single-Doc Branch Lookup Only**: Branch clients opening `?branch=<slug>` may perform `get` on `/branches/{slug}` (only when `isValidId(slug)` passes), enabling real-time `onSnapshot` expiry enforcement across phones without exposing collection enumeration (`list`).
4. **No Plaintext Credentials or PII**: Branch documents store only salted SHA-256 `passwordHash` and `passwordSalt`; no email, phone, or physical address is stored.
5. **Immutable Ownership & Timestamps**: `slug`, `ownerUid`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Schema Keys & Sizes**: Create enforces `hasAll` and `hasOnly`; update enforces `isValidBranch(incoming())` plus action-based `affectedKeys().hasOnly(...)`.

## Dirty Dozen Attack Payloads (must return PERMISSION_DENIED)
1. Unauthenticated `list` on `/branches`.
2. Non-admin authenticated user `list` on `/branches`.
3. Non-admin `create` on `/branches/evil-branch`.
4. Spoofed admin email with `email_verified == false` writing `/branches/spoof`.
5. Admin `create` with shadow ghost field (`isVerified: true`).
6. Admin `create` with oversized `name` (81+ chars) or `note` (201+ chars).
7. Admin `create` with mismatched `slug` vs document ID.
8. Admin `create` with forged `ownerUid != request.auth.uid`.
9. Admin `create` with client-supplied fake `createdAt` (`!= request.time`).
10. Admin `update` changing immutable `createdAt`, `slug`, or `ownerUid`.
11. Non-admin `update` flipping `forcedExpired: false` or extending `expiresAtMs`.
12. Non-admin `create` on `/admins/{uid}` (self-assigned admin privilege escalation).
