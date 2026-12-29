# Security Specification — RekapTol Firestore Rules

## 1. Data Invariants
1. **Strict Ownership (`/users/{userId}/cards/{cardId}` & `/users/{userId}/transactions/{txId}`)**: Only the authenticated, email-verified user whose `uid == userId` and `ownerId == uid` can read, list, create, update, or delete their own cards and transactions.
2. **Immutable Audit Snapshots (`/reports/{reportId}`)**: Once a PDF reimburse report is registered in `/reports/{reportId}`, its financial totals (`totalToll`, `totalParking`, `totalOther`, `totalReimburse`, `totalTopUp`, `lastBalance`), `items`, `allHash`, `ownerId`, and `createdAt` can NEVER be altered.
3. **Short-QR Public Get Without List Scraping**: Anyone possessing an exact unguessable `reportId` (scanned from a printed PDF QR) may perform a single-document `get` on `/reports/{reportId}` to audit the report (zero PII stored in `reports`). Collection `list` queries are strictly restricted to `resource.data.ownerId == request.auth.uid || isAdmin()`.
4. **Tiered Status Workflow & Terminal Lock**:
   - Owners may create reports in `'Draft'` or `'Diajukan'` and submit `'Draft' -> 'Diajukan'`.
   - Finance Admins (verified `admins/{uid}` or bootstrapped admin email with `email_verified == true`) may transition claims to `'Disetujui'`, `'Ditolak'`, or `'Dibayar'` with `approverName` and `approverNote`.
   - Once a report reaches terminal status `'Dibayar'`, non-admin updates are permanently blocked.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Card Create**: `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`.
2. **Shadow Field Injection on Card Create**: Adding ghost key `isAdmin: true` outside `hasOnly`.
3. **ID Poisoning**: Creating `/reports/invalid$$id_with_1500_chars` failing `isValidId()`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting `create` on `/reports/{id}`.
5. **Cross-User Card Read**: User B attempting `get` or `list` on `/users/userA/cards`.
6. **Unauthorized Report List Scraping**: Non-admin user running `list` on `/reports` without scoping to `ownerId == uid`.
7. **Post-Export Financial Tampering**: Owner attempting `update` on `/reports/{id}` to change `totalReimburse` after export.
8. **Self-Approval Escalation**: Non-admin owner attempting `update` on `/reports/{id}` setting `status: "Disetujui"` or `"Dibayar"`.
9. **Terminal State Mutation**: Non-admin attempting `update` on a report where `existing().status == "Dibayar"`.
10. **Client Timestamp Forgery**: Creating a report with a forged backdated `createdAt` not equal to `request.time`.
11. **Unbounded Array / Resource Exhaustion**: Creating a report with `items.size() > 100` or string exceeding `maxLength`.
12. **Ghost Key Update on Report**: Updating `/reports/{id}` with `affectedKeys` including `allHash` or `injectedField`.
