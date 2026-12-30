# Hexa Flow Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unlisted path denies all reads and writes.
2. **Strict Ownership**:
   - A player can only create/update/delete their own cloud save at `/users/{userId}/save/state` where `request.auth.uid == userId` and `email_verified == true`.
   - A player can only create/update/delete their own leaderboard slot where `entryId == request.auth.uid` and `ownerId == request.auth.uid`.
3. **Zero PII Anywhere in Firestore**:
   - No `email`, `phone`, `address`, or `photoUrl` fields are accepted in any collection.
   - Public leaderboards store only `displayTag` (`^[a-zA-Z0-9 _\-]{1,16}$`), numeric scores, theme ID, and server timestamps.
4. **Monotonic Best Scores**:
   - On update of `/leaderboards_classic/{entryId}` or `/leaderboards_daily/{dateKey}/entries/{entryId}`, `incoming().score >= existing().score`, and `ownerId` / `createdAt` (and `dateKey` for daily) are immutable.
5. **Bounded Queries & Anti-Exhaustion**:
   - Leaderboard `list` queries require `request.query.limit != null && request.query.limit <= 25` and `resource.data.score >= 0` (plus `resource.data.dateKey == dateKey` on daily).
   - Every string, ID, integer, and array has explicit type and size limits.
   - Timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
6. **Guest Play Never Blocked**:
   - All game modes work 100% locally without auth. Firebase failures fall back gracefully.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated leaderboard create**: No auth token creating `/leaderboards_classic/userA`.
2. **Identity spoofing (create for another user)**: Auth as `userA` writing `/leaderboards_classic/userB` with `ownerId: "userB"`.
3. **Unverified email write**: Auth as `userA` with `email_verified: false` writing `/users/userA/save/state`.
4. **Shadow/ghost field injection**: Valid leaderboard payload plus `isAdmin: true`.
5. **Cross-user cloud save read**: Auth as `userA` calling `get` on `/users/userB/save/state`.
6. **Cross-user cloud save write**: Auth as `userA` calling `update` on `/users/userB/save/state`.
7. **PII / invalid displayTag poisoning**: `displayTag: "user@example.com"` (contains `@` and `.`, rejected by regex).
8. **ID poisoning**: Document ID longer than 128 characters or containing spaces/slashes.
9. **Score downgrade / tampering**: Updating leaderboard slot from `score: 5000` down to `score: 10`.
10. **Immutable field tampering**: Updating `createdAt` or `ownerId` on an existing cloud save or leaderboard entry.
11. **Array overflow / allowlist bypass**: `unlockedThemes: ["nordic", "hacked_theme"]` or 9+ elements in cloud save.
12. **Client-forged timestamp**: Creating a document with `createdAt: new Date('2099-01-01')` instead of `request.time`.
