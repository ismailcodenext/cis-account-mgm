# CIS Accounts (`accounts.cis-bd.org`) — Phase 1 Read-Only Technical & Security Audit

- **Audit Date:** 2026-12-15
- **Scope:** Full Phase 1 Codebase (`prisma/`, `app/`, `actions/`, `lib/`, `config/`, `components/`, `types/`, `middleware.ts`, `next.config.ts`, `tsconfig.json`, `package.json`)
- **Audit Mode:** Strictly read-only inspection

---

## Automated Baseline Verification

- `npx tsc --noEmit`: **Exit 0** (0 errors; `"strict": true` verified in `tsconfig.json:7`)
- `npm run lint`: **Exit 0** (`No ESLint warnings or errors`)
- **Root Structure Compliance:** **NO `src/` directory** exists. `app/`, `actions/`, `components/`, `config/`, `lib/`, `prisma/`, and `types/` live cleanly at project root with `"@/*": ["./*"]` (`tsconfig.json:22-24`).
- **Sensitive Data Leakage Scan:** `passwordHash` and `tokenHash` are never serialized into Client Component props or Server Action responses; all queries in `lib/auth.ts:160-213` and admin pages use explicit Prisma `select` projections.
- **Workspace Isolation Check:** Direct URL access to `/general` (`app/(workspace)/general/layout.tsx:9-10`), `/projects/[projectSlug]/*` (`app/(workspace)/projects/[projectSlug]/layout.tsx:16`), and `/admin/*` (`app/(workspace)/admin/layout.tsx:8`) is strictly enforced on the server via `forbidden()` (HTTP 403). `External Auditor` cannot invoke any write Server Action.

---

## 1. Executive Summary & Phase 1 Readiness Score

**Phase 1 Readiness Score: `7.8 / 10`**

The core architectural foundation is strong: zero `src/` drift, strict TypeScript (`0` occurrences of `any`, `@ts-ignore`, or `@ts-nocheck`), clean database-backed SHA-256 sessions with instant deactivation revocation, true HTTP 403 server-side project/admin isolation, accurate `Decimal.js` GENERAL variance math (`৳6,32,00,000 - (৳4,79,20,000 + ৳28,45,000) = ৳1,24,35,000`), and proper separation of Bank Loans as Balance Sheet Liabilities.

However, **7 critical/high security & logic defects** were identified in authorization boundaries, brute-force lockout math, forced password-change enforcement, unvalidated Server Action inputs, a schema column-length mismatch, and production seed safety. Fixing these before Phase 2 takes ~2–3 hours and elevates the foundation to production-grade (`9.5+/10`).

---

## 2. Critical Security or Logic Vulnerabilities (Must Fix Before Phase 2)

### C1. Privilege Escalation via Partial Admin Permissions
- **Locations:**
  - `actions/user.actions.ts:95, 137-145, 214, 265-274`
  - `actions/role.actions.ts:55, 96-124, 159, 234-265`
- **Impact:**
  1. In `updateUserAction`, `projectsChanged` is defined as `!newRole.hasAllProjectsAccess && ...`. If a delegated sub-admin holds `admin.users.edit` **without** `admin.users.manage`, they can change their own (or another user's) `roleId` to `Admin` (`hasAllProjectsAccess: true`). That sets `projectsChanged = false`, bypasses the `admin.users.manage` check, and grants full system Admin + all-workspace access.
  2. In `createUserAction`, anyone holding `admin.users.create` alone can provision a new `Admin` account with unrestricted access.
  3. In `createRoleAction` / `updateRoleAction`, an actor holding `admin.roles.create`/`edit` can grant permissions (`admin.*`, `period.lock`) that the actor themselves does not hold.
- **Recommended Fix:**
  - Require `admin.users.manage` whenever `roleId` changes (`targetUser.roleId !== data.roleId`) or when assigning a privileged role during `createUserAction`.
  - Block self-role changes (`targetUser.id === auth.user.id && targetUser.roleId !== data.roleId`).
  - Enforce a subset check: non-super-admin actors may only grant permissions that exist in `auth.permissions` and may only assign roles whose permission set is a subset of `auth.permissions`.

### C2. `mustChangePassword` Enforcement Bypass Across Workspace Routes & Actions
- **Locations:**
  - Checked only at `app/page.tsx:13-15` and `actions/auth.actions.ts:253-258`
  - Not enforced in `app/(workspace)/layout.tsx:11` or `lib/rbac.ts:61-67, 117-123`
- **Impact:** A user flagged `mustChangePassword = true` (e.g., after an Admin password reset) can directly navigate to `/general`, `/projects/npf`, or `/admin/users`—or invoke any Server Action—and operate indefinitely without rotating their temporary password.
- **Recommended Fix:** Enforce `if (auth.user.mustChangePassword) redirect("/profile?forcePasswordChange=1")` inside `requireAuth` (with an allowlist option for `/profile`) and throw `AuthGuardError(403, "Password change required")` inside `requireActionAuth` (except for `changeOwnPasswordAction`, `revokeOwnSessionAction`, and `logoutAction`).

### C3. Brute-Force Lockout Counter Never Resets After Expiry + Concurrency Race
- **Location:** `actions/auth.actions.ts:157-199`
- **Impact:**
  1. **Broken Post-Lockout Logic:** After 5 failures, `failedLoginAttempts = 5` and `lockedUntil = T + 15m`. Once 15 minutes pass (`lockedUntil <= now`), line `187` computes `nextAttempts = user.failedLoginAttempts + 1` (`6 >= 5`), immediately re-locking the user for another 15 minutes on their **very first** typo after expiry.
  2. **TOCTOU Race Condition:** Reading `failedLoginAttempts` (line `90`) and writing `nextAttempts` (line `196`) non-atomically lets parallel login requests bypass the 5-attempt threshold.
- **Recommended Fix:** If `user.lockedUntil && user.lockedUntil <= now`, reset the base attempt counter to `0` before incrementing; perform the increment atomically inside a transaction (`{ increment: 1 }`) and set `lockedUntil` when the returned count reaches `MAX_FAILED_ATTEMPTS`.

### C4. Missing Zod Input Validation on 4 Server Actions
- **Locations:**
  - `toggleUserStatusAction(userId, nextActive)` — `actions/user.actions.ts:447-453`
  - `forceLogoutUserAction(userId)` — `actions/user.actions.ts:535-540`
  - `deleteRoleAction(roleId)` — `actions/role.actions.ts:296-301`
  - `revokeOwnSessionAction(sessionId)` — `actions/profile.actions.ts:139-146`
- **Impact:** Next.js Server Actions are externally callable HTTP POST endpoints. Passing unvalidated runtime types (e.g., `"false"` instead of boolean `false` for `nextActive`, or malformed IDs) bypasses TypeScript checks and can invert boolean guards or raise unhandled Prisma errors.
- **Recommended Fix:** Validate all parameters at the top of each Server Action with `z.string().cuid()` and `z.boolean()` before any Prisma query.

### C5. MySQL Column Length vs. Zod Schema Mismatch (`P2000` Runtime Crash)
- **Locations:**
  - `prisma/schema.prisma:55` & `prisma/migrations/20261213191607_init/migration.sql:46` (`roles.description VARCHAR(191)`)
  - `actions/role.actions.ts:27, 35` (`z.string().trim().max(255)`)
- **Impact:** Entering a 192–255 character role description passes Zod validation and fails inside MySQL with Prisma error `P2000` (returning a generic 500 error message). Same `VARCHAR(191)` default exists on `projects.description` (`prisma/schema.prisma:94`).
- **Recommended Fix:** Change `description String? @db.VarChar(500)` (or `@db.Text`) in `prisma/schema.prisma` via migration, or tighten Zod to `.max(191)`.

### C6. Production Seed Safety & Unconditional Plaintext Credential Logging
- **Locations:** `prisma/seed.ts:388-397, 406-445, 476-481`
- **Impact:**
  1. Plaintext demo passwords (`CisAdmin@2026!`, etc.) are logged unconditionally to stdout even in production CI/CD logs.
  2. Re-running `prisma db seed` against a live database **wipes and resets** customized permissions on the 5 system roles (`L388-L397`), **reactivates** deactivated demo accounts (`isActive: true`, `L416`), and **overwrites** demo users' `user_project_access` (`L435-L444`).
  3. Line `406` runs expensive `bcrypt.hash(..., 12)` on every existing user even though `passwordHash` is omitted in the `update` clause.
- **Recommended Fix:** Gate demo user seeding & credential printing behind `process.env.SEED_DEMO_USERS === "true"` / `NODE_ENV !== "production"`; only hash passwords when creating missing users; avoid resetting `isActive`, role permissions, or `userProjectAccess` on existing production records.

### C7. Account Enumeration & Timing Side-Channel on Login
- **Location:** `actions/auth.actions.ts:121-155, 181-226`
- **Impact:** Unknown emails return instantly without running `bcrypt.compare` (`L121-L136`), deactivated accounts return a specific message (`L153`), and valid accounts reveal `"X attempt(s) remaining"` (`L225`). Attackers can enumerate valid CIS staff accounts via error wording and ~250ms timing differences.
- **Recommended Fix:** Run a constant-time dummy `bcrypt.compare` when `!user`, return uniform `"Invalid email/username or password."` for unknown/wrong-password attempts, and keep granular diagnostic reasons exclusively in `audit_logs`.

---

## 3. Architecture, TypeScript & Schema Improvements (Medium Priority)

### M1. Prisma Schema Hardening Before Phase 2 Accounting Tables
- **`AuditLog.projectId` Missing FK & Index (`prisma/schema.prisma:137`):** Add `project Project? @relation(fields: [projectId], references: [id], onDelete: SetNull)` and `@@index([projectId, createdAt])` so Phase 2 project-scoped audit filters do not full-scan `audit_logs`.
- **Unsafe `Cascade` on `Center -> Project` (`prisma/schema.prisma:108`):** Change `onDelete: Cascade` to `onDelete: Restrict` so accidental project deletion can never cascade-delete centers and Phase 2 financial postings.
- **Column Type Precision:** Tighten `Session.tokenHash` (`prisma/schema.prisma:39`) to `@db.Char(64)` and `ipAddress` (`prisma/schema.prisma:42, 142`) to `@db.VarChar(45)`.
- **Prisma Config Deprecation:** `package.json#prisma.seed` (`package.json:19-21`) prints a Prisma 6 deprecation warning; plan migration to `prisma.config.ts` when upgrading.

### M2. Transactional Audit Logging & Coverage Gaps
- **Fail-Open Non-Atomic Audit Writes (`lib/audit.ts:22-49`):** `logAuditEvent` runs outside Prisma `$transaction` and catches/swallows DB errors. For Phase 2 voucher posting, cheque voiding, and period locking, accept an optional `tx: Prisma.TransactionClient` so financial writes and audit rows commit atomically.
- **Missing Specific Audit Events:**
  - Admin password resets in `actions/user.actions.ts:384-397` only emit `USER_UPDATED` instead of an explicit `USER_PASSWORD_RESET` action.
  - Editing any field on an active brute-force-locked user silently clears `failedLoginAttempts` & `lockedUntil` (`actions/user.actions.ts:355-357`) without emitting `USER_UNLOCKED`.
- **Audit Log 500-Row Hard Cap (`app/(workspace)/admin/audit-logs/page.tsx:18`):** Fetching only the latest 500 rows and filtering client-side means older audit logs cannot be queried by date once Phase 2 traffic grows. Move filters & pagination to server-side `searchParams` backed by existing MySQL indexes.
- **Proxy IP Trust (`lib/audit.ts:9-12`):** Trusting the leftmost `x-forwarded-for` IP is safe on Vercel, but if deployed on self-hosted cPanel/Nginx for `accounts.cis-bd.org`, ensure the reverse proxy overwrites `X-Forwarded-For` / `X-Real-IP` to prevent IP spoofing in `audit_logs`.

### M3. Query Efficiency & Uncaught Error Edge Case in Session Loader
- **No N+1 Loops Found:** `AdminUsersPage`, `AdminRolesPage`, and `AdminAuditLogsPage` batch queries properly with `Promise.all` and nested `select`.
- **Redundant Query + Unhandled Exception Risk in `getCurrentSession` (`lib/auth.ts:193-210, 236-252`):**
  1. For `Admin` (`hasAllProjectsAccess: true`), lines `193-210` still join `user.projectAccesses` + `centers` count, discard the result, and run a second `prisma.project.findMany` at line `237` **outside** the `try/catch` block. Wrap lines `236-252` inside `try/catch` as well.
  2. In `app/(workspace)/admin/users/page.tsx:49-52`, replace `sessions: { where: { expiresAt: { gt: now } }, select: { id: true } }` with Prisma filtered `_count: { select: { sessions: { where: { expiresAt: { gt: now } } } } }` to avoid hydrating session IDs just to take `.length`.
- **Anti-Lockout Transaction Isolation (`actions/user.actions.ts:68-78, 288, 478`):** Move `countOtherActiveAdmins` inside `prisma.$transaction` so concurrent requests cannot demote the last active Admin simultaneously. Also review atomicity around `createSession` in `actions/profile.actions.ts:97-112`.

### M4. Financial Math Precision & Zero-Division Guards
- **Decimal-to-Number Conversion (`lib/money.ts:80`):** `dec.abs().toNumber()` converts `Decimal` back to IEEE-754 float before formatting. For Phase 2 multi-crore ledgers with paisa decimals, format `dec.abs().toFixed(2)` directly using string-based Indian/Bangladeshi comma grouping and serialize monetary fields as `string` across Server/Client boundaries.
- **Raw JS Addition in UI Summaries:** `components/dashboard/ProjectModuleViews.tsx:951` (`r.basicSalary + r.allowances`) and `components/dashboard/GeneralDashboardClient.tsx:264` (`.reduce((s, p) => s + p.bankLoanLiability, 0)`) bypass `Decimal.js` helpers.
- **Missing Divide-by-Zero Guards:** `app/(workspace)/projects/[projectSlug]/page.tsx:135, 206` and `components/dashboard/GeneralDashboardClient.tsx:138` divide by `totalIncome` / `totalExpenditure` without guarding `=== 0` (will display `NaN%` on fresh Phase 2 projects).

### M5. Type Safety Polish, Error Handling & Dead Code Cleanup
- **Type Assertions Scan:** Only 3 assertions exist across the codebase: `lib/prisma.ts:3, 17` (expected for global singleton proxy) and `actions/auth.actions.ts:34` (`error as { code?: string; message?: string } | null` — replace with `error instanceof Prisma.PrismaClientKnownRequestError` / `Prisma.PrismaClientInitializationError`).
- **Unhandled Error & Origin Check on Logout Route:** `app/api/auth/logout/route.ts:5-21` lacks `try/catch` and `Origin` header validation (currently unused by UI since `components/layout/UserNav.tsx:27` uses `logoutAction`).
- **Unused Dependencies & Files:**
  - Unused npm dependencies in `package.json:26-37`: `@radix-ui/react-avatar`, `@radix-ui/react-scroll-area`, `@radix-ui/react-separator`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip`.
  - Unused UI component: `components/ui/separator.tsx`.
  - Unused utility/helper exports: `formatDate` (`lib/utils.ts:30`), `addMoney`/`subMoney` (`lib/money.ts:14-20`), `requireActionProjectAccess` (`lib/rbac.ts:144`) — keep `money.ts` and `rbac.ts` helpers for Phase 2, prune unused Radix packages if not planned immediately.

---

## 4. UI / UX & CIS Domain Alignment Gaps (Low Priority / Polish)

1. **Global Table Search Misses Multi-Field Cell Content (`components/shared/DataTable.tsx:57-77`):**
   - TanStack's default `globalFilter` only inspects primitive values from `accessorKey` columns.
   - In `components/admin/UserManagementClient.tsx:104-137`, `email`, `username`, and `designation` are rendered inside the `name` cell rather than separate accessors — searching `"npf.accountant"` or `"@cis-bd.org"` returns **0 matches** despite the search placeholder advertising them.
   - Same defect affects `actorEmail`/`entityId` in `components/admin/AuditLogClient.tsx:122-161`, `particulars`/`reference` in `components/dashboard/GeneralExpensesClient.tsx:83-108`, and `name`/`designation`/`trxOrChequeRef`/`chequeNo` in `components/dashboard/ProjectModuleViews.tsx:107-124, 579-591, 958-970`.
   - **Fix:** Add a custom `globalFilterFn` in `DataTable.tsx` that stringifies row fields (or accepts a `getSearchText?: (row: TData) => string` prop).
2. **Stale Selection Flash After Role Creation (`components/admin/RoleManagementClient.tsx:61, 132-136`):** Setting `selectedRoleId(result.data.id)` before `router.refresh()` returns updated `roles` causes `selectedRole` to momentarily fall back to `roles[0]` (`Admin`), briefly displaying `"Configure Role: Admin"` over the new role's form inputs.
3. **Server-Returned `fieldErrors` Unused in User Form (`components/admin/UserFormModal.tsx:206-209`):** Only top-level `result.error` is rendered; `result.fieldErrors` from `createUserAction`/`updateUserAction` are ignored instead of mapped to React Hook Form `setError(...)`.
4. **Dummy Project Consistency Polish (`lib/dummy-data.ts:956-1023`):** `DANISH_TV` and `DFAT` voucher previews reuse `DBBL-449xxx` cheque prefixes and `Center 01`/`Center 02` labels instead of project-specific bank/center codes (`IBBL`/`BRAC`, `CTR-04`..`CTR-08`).
5. **Sidebar Hash Navigation & Audit Export UI:** Hash links (`/general#pending-cheques`, `/general#liquidity-summary`) in `components/layout/AppSidebar.tsx:154-156` never highlight as active, and `admin.audit.export` (`config/permissions.ts:438`) has no CSV export button yet on `/admin/audit-logs`.
6. **Timezone Standardization:** `components/admin/AuditLogClient.tsx:78-79` and `lib/utils.ts:20-27` rely on client/server local timezone; Phase 2 accounting cutoffs and date-range filters should standardize explicitly on `Asia/Dhaka` (`UTC+6`).

---

## 5. Prioritized Action Plan (Before Starting Phase 2)

| Priority | Action Item | Files Involved |
| :--- | :--- | :--- |
| **P0 (Critical)** | Close RBAC privilege escalation (require `admin.users.manage` on role change, prevent self-role escalation, enforce permission-subset check on role creation/edit) | `actions/user.actions.ts`, `actions/role.actions.ts` |
| **P0 (Critical)** | Enforce `mustChangePassword` globally in `requireAuth` / `WorkspaceLayout` and `requireActionAuth` | `lib/rbac.ts`, `app/(workspace)/layout.tsx` |
| **P0 (Critical)** | Fix post-expiry lockout reset bug, make failed-attempt increment atomic, and eliminate login user-enumeration / timing side-channel | `actions/auth.actions.ts` |
| **P0 (Critical)** | Add Zod schemas to `toggleUserStatusAction`, `forceLogoutUserAction`, `deleteRoleAction`, and `revokeOwnSessionAction` | `actions/user.actions.ts`, `actions/role.actions.ts`, `actions/profile.actions.ts` |
| **P1 (High)** | Schema hardening migration: widen `roles.description` / `projects.description` to `@db.VarChar(500)`, add `AuditLog.projectId` FK + index, change `Center.project` to `onDelete: Restrict`, tighten `tokenHash`/`ipAddress` lengths | `prisma/schema.prisma` |
| **P1 (High)** | Guard demo seeding & plaintext password logs for production; stop overwriting live role permissions/status on re-seed | `prisma/seed.ts` |
| **P1 (High)** | Fix `DataTable` global search across composite cells (email, username, TrxID, cheque no) and wrap second query in `getCurrentSession` inside `try/catch` | `components/shared/DataTable.tsx`, `lib/auth.ts` |
| **P2 (Medium)** | Support transactional `tx` in `logAuditEvent`, add `USER_PASSWORD_RESET`/`USER_UNLOCKED` audit actions, switch Audit Logs to server-side pagination/filtering, and add string-based `Decimal` formatting + zero-division guards | `lib/audit.ts`, `lib/money.ts`, `app/(workspace)/admin/audit-logs/page.tsx` |
| **P3 (Low)** | Prune unused Radix deps & `separator.tsx`, fix `RoleManagementClient` post-create title flash, wire `fieldErrors` in `UserFormModal`, harden `/api/auth/logout` | `package.json`, `components/admin/RoleManagementClient.tsx`, `components/admin/UserFormModal.tsx`, `app/api/auth/logout/route.ts` |
