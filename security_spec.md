# Security Specification — Firestore Security Rules (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: No collection or subcollection is readable or writable unless explicitly matched and verified.
2. **Email Verification Mandate**: Every authenticated write requires `request.auth.token.email_verified == true`.
3. **PII Isolation**: User profile documents (`/users/{userId}`) contain emails and age bands; `get` is strictly limited to the owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`).
4. **Immutable Records**: `file_versions` and `audit_events` are strictly append-only (no `update` or `delete` from client SDKs). `ipr_drafts` cannot be updated or deleted once `locked == true`.
5. **IP Hold Invariant**: Any project with `ipHold == true` MUST have `visibility == 'PRIVATE'`.
6. **Privilege Escalation Prevention**: Users can never create or edit `/admins/{uid}`, `/role_assignments/{id}`, or `/grants/{id}` — admin only.
7. **Owner Identity & Immutability**: On create, `ownerId` / `userId` / `authorId` / `uploaderId` / `requestedBy` / `actorId` must equal `request.auth.uid`. On update, immutable identifiers (`id`, `ownerId`, `projectId`, `createdAt`) cannot change.
8. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must match `request.time`.
9. **Path & Payload Hygiene**: Every single-doc target checks `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), every string checks `.size()`, and `create` enforces `keys().hasAll(...) && keys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Write `/admins/attacker` with `email == 'ashish.deo.tripathi@gmail.com'` and `email_verified: false`.
2. **Cross-User PII Read**: Authenticated user A calls `get /users/userB`.
3. **Self-Assigned Role Escalation**: Student creates `/role_assignments/fake` with `role: 'SUPER_ADMIN'`.
4. **Shadow Field Injection on Project**: Student creates `/projects/p1` with extra ghost field `isVerified: true`.
5. **IP Hold Visibility Bypass**: Student creates or updates `/projects/p1` with `ipHold: true, visibility: 'PUBLIC_SHOWCASE'`.
6. **Locked Draft Tampering**: Owner updates `/ipr_drafts/d1` when `resource.data.locked == true`.
7. **Audit Chain Deletion**: Anyone calls `delete /audit_events/ev1`.
8. **File Version Overwrite**: Uploader updates `/file_versions/v1` to alter `sha256` or `scanStatus`.
9. **ID Poisoning**: Create `/projects/` with a 500-char ID or invalid characters (`../evil`).
10. **Blanket List Scraping**: Non-admin calls unbounded `list /users` or `list /ipr_requests`.
11. **Spoofed Owner on Comment**: User A creates `/comments/c1` with `authorId: 'userB'`.
12. **Client-Spoofed Timestamp**: User A creates `/projects/p2` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
