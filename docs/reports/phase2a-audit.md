# CIS Accounts Management — Phase 2 (Batch 2A) Pre-Change Read-Only Audit

- **Audit Date:** 2026-12-25
- **Target System:** Community Initiative Society (CIS) Accounts Management (`accounts.cis-bd.org`)
- **Workspace Root:** `cis-account-mgm` (Next.js `15.5.29` App Router · React `19.2.9` · TypeScript `5.8.3` strict · Prisma `6.19.3` · MySQL 8 / TiDB Cloud · Tailwind CSS `4.1.7`)
- **Audit Mode:** **Strictly Read-Only** — zero application source, config, CSS, or Prisma schema files modified; zero database commands executed.

---

## 1. Executive Summary

The codebase is structurally clean and ready for **Phase 2 (Batch 2A)** after addressing several concrete schema, RBAC, and navigation architecture details identified in this audit:

- **Root Structure & Stack:** Verified **no `src/` directory**; all modules reside cleanly at project root (`app/`, `actions/`, `components/`, `config/`, `lib/`, `prisma/`, `types/`). All core packages (`decimal.js`, `zod`, `react-hook-form`, `@tanstack/react-table`, `bcryptjs`, `recharts`, `lucide-react`) are installed.
- **Design Freeze Readiness:** Existing design tokens (`app/globals.css`), edge-to-edge modal primitives (`components/ui/dialog.tsx`, `components/ui/alert-dialog.tsx`), responsive mobile-card `DataTable`, `GlassSpotlightCard`, `PageHeader`, and 3-state `AppSidebar` can be reused verbatim in Batch 2A with **zero CSS/theme/color edits**.
- **Top Pre-Coding Findings to Resolve Before/During Batch 2A:**
  1. **MySQL / TiDB Duplicate-`NULL` Unique Constraint Pitfall:** Making `projectId` nullable on `AccountHead` or `TreasuryAccount` allows duplicate `NULL` codes in MySQL/TiDB. Because `GENERAL` already exists as a first-class row in `projects` (`isGeneral: true`), **all Phase 2 accounting tables should use non-null `projectId String`** referencing `Project.id` (`onDelete: Restrict`).
  2. **Permission Key Namespace Alignment:** Phase 1 already defines `voucher.*`, `advance.*`, `loan.*`, `bank_mfs.*`, `staff_payroll.*` in `config/permissions.ts`, whereas Batch 2A introduces `admin.projects.manage`, `accounts.coa.manage`, `accounts.treasury.manage`, `accounts.voucher.*`, `accounts.advance.manage`, `accounts.loan.manage`, and `payroll.manage`. Both must be reconciled cleanly so navigation guards and Server Actions stay consistent.
  3. **Sidebar Footer Width Math (`264px` Expanded):** Replacing `Security` with `Administration` inside the current `grid-cols-2` (`117px` each) will clip `"Administration"`. Switching the footer row to an asymmetric flex layout (`flex items-center gap-1.5` with `flex-1` Administration + `shrink-0` Sign Out) gives `~148px` vs `~86px` and eliminates truncation with zero color changes.
  4. **Hydration-Safe Last-Workspace Persistence:** Using a lightweight non-HttpOnly `cis_last_workspace` cookie read on the server in `app/(workspace)/layout.tsx` (strictly validated against `auth.allowedWorkspaces`) removes the 3-item outer menu on `/profile` and `/admin/*` with **zero SSR hydration warnings** and **zero layout flash**.
  5. **Existing `general/layout.tsx` & Project `advance`/`loan` Routes:** `app/(workspace)/general/layout.tsx:10` currently gates all `/general/*` routes on `dashboard.view`, and `app/(workspace)/projects/[projectSlug]/advance/page.tsx` + `loan/page.tsx` currently exist inside projects and must be deprecated/redirected when `Advance` & `Loan` move exclusively to `GENERAL`.

---

## 2. Current Prisma Schema, Seed & TiDB Migration Risks

### 2.1 Existing Schema Inventory (`prisma/schema.prisma`)

- **Migrations Applied:** `20261213191607_init` (9 tables) and `20261215214647_add_notifications` (1 table).
- **Existing Enums:** None (`0`).
- **Existing Models (10):**

| Model | Table (`@@map`) | Key Columns & Types | Indexes & Uniques | Relations & `onDelete` |
| :--- | :--- | :--- | :--- | :--- |
| `User` | `users` | `id` (cuid), `name`, `email`, `username`, `passwordHash`, `phone?`, `designation?`, `isActive`, `mustChangePassword`, `failedLoginAttempts`, `lockedUntil?`, `lastLoginAt?`, `roleId` | `@unique(email)`, `@unique(username)`, `@@index([roleId])`, `@@index([isActive])` | `role` (`Restrict`), `sessions[]`, `projectAccesses[]`, `auditLogs[]`, `notifications[]` |
| `Session` | `sessions` | `id`, `tokenHash`, `userId`, `ipAddress?`, `userAgent? (@db.VarChar(512))`, `expiresAt`, `createdAt` | `@unique(tokenHash)`, `@@index([userId, expiresAt])` | `user` (`Cascade`) |
| `Role` | `roles` | `id`, `name`, `slug`, `description? (VARCHAR 191)`, `isSystem`, `hasAllProjectsAccess` | `@unique(name)`, `@unique(slug)` | `users[]`, `permissions[]` |
| `Permission` | `permissions` | `id`, `key`, `module`, `action`, `description?` | `@unique(key)`, `@@index([module])` | `roles[]` |
| `RolePermission` | `role_permissions` | `roleId`, `permissionId` | `@@id([roleId, permissionId])`, `@@index([permissionId])` | `role` (`Cascade`), `permission` (`Cascade`) |
| `Project` | `projects` | `id`, `code`, `slug`, `name`, `description? (VARCHAR 191)`, `isGeneral`, `isActive`, `createdAt`, `updatedAt` | `@unique(code)`, `@unique(slug)` | `centers[]`, `userAccesses[]`, `notifications[]` |
| `Center` | `centers` | `id`, `projectId`, `code`, `name`, `location?`, `isActive` | `@@unique([projectId, code])`, `@@index([projectId])` | `project` (**`Cascade`** — risk!) |
| `UserProjectAccess` | `user_project_access` | `userId`, `projectId`, `assignedAt` | `@@id([userId, projectId])`, `@@index([projectId])` | `user` (`Cascade`), `project` (`Cascade`) |
| `AuditLog` | `audit_logs` | `id`, `userId?`, `projectId?` (**no FK/index**), `action`, `entityType`, `entityId?`, `metadata (Json?)`, `ipAddress?`, `userAgent? (VarChar 512)`, `createdAt` | `@@index([createdAt])`, `@@index([userId, createdAt])`, `@@index([entityType, entityId])`, `@@index([action])` | `user?` (`SetNull`) |
| `Notification` | `notifications` | `id`, `userId`, `projectId?`, `title (160)`, `message (500)`, `category (32)`, `severity (16)`, `actionUrl? (255)`, `isRead`, `readAt?`, `metadata (Json?)`, `createdAt` | `@@index([userId, isRead, createdAt])`, `@@index([userId, createdAt])`, `@@index([projectId, createdAt])` | `user` (`Cascade`), `project?` (`SetNull`) |

### 2.2 TiDB Cloud / MySQL 8 Compatibility & Migration Risks Table

| # | Area | Severity | Technical Finding | Recommended Adjustment for Batch 2A |
| :--- | :--- | :--- | :--- | :--- |
| **T1** | Nullable `projectId` in `@@unique` | **CRITICAL** | In MySQL 8 and TiDB, `NULL != NULL` in unique indexes. A nullable `projectId` on `@@unique([projectId, code])` (e.g., `AccountHead`, `TreasuryAccount`) allows duplicate `GENERAL` records with identical codes. | Make `projectId String` **NOT NULL** on all Phase 2 financial tables (`AccountHead`, `TreasuryAccount`, `Voucher`, `ChequeRecord`, `AdvanceRecord`, `LoanRecord`, `StaffMember`, `PayrollRun`), always binding `GENERAL` rows to the `GENERAL` `Project.id` (`isGeneral: true`). |
| **T2** | `Project` Live Row Migration | **LOW** | Extending `projects` with `donorName String? @db.VarChar(160)` and `centersCount Int @default(0)` is purely additive and safe on existing live rows in local MySQL & TiDB Cloud. | Keep `donorName` nullable and `centersCount` defaulted to `0`. Optionally widen `projects.description` and `roles.description` from `VARCHAR(191)` to `@db.VarChar(500)` in the same migration (fixes Phase 1 audit item C5). |
| **T3** | `Center` vs. `centersCount` Sync | **MEDIUM** | `Project` already has a `Center[]` relation (`centers` table with 8 seeded centers). Adding `Project.centersCount` creates two potential sources of truth. | Store `centersCount` as editable summary metadata on `Project` (seeded to `0, 3, 2, 3, ...`) and compute UI display as `Math.max(project._count.centers, project.centersCount)` unless center CRUD is introduced later. |
| **T4** | Cascade Delete Risk on Financial Data | **HIGH** | `Center.project` (`schema.prisma:108`) currently uses `onDelete: Cascade`. Any cascade path from `Project` into financial tables risks catastrophic accounting history loss. | Enforce `onDelete: Restrict` on **every** new Phase 2 FK to `Project`, `AccountHead`, `TreasuryAccount`, `Voucher`, and `StaffMember` (only `VoucherLine -> Voucher`, `PayrollItem -> PayrollRun` may restrict or cascade on draft delete). Consider changing `Center.project` to `onDelete: Restrict`. |
| **T5** | Dual Foreign Keys to Same Model | **MEDIUM** | `Voucher` links twice to `TreasuryAccount` (`treasuryAccountId` + `counterTreasuryAccountId` for `CV` contra transfers) and multiple times to `User` (`createdById`, `approvedById`, `rejectedById`/`voidedById`). Prisma requires explicit `@relation("...")` names; MySQL/TiDB requires indexes on FK columns. | Name every multi-FK relation explicitly (e.g., `@relation("VoucherPrimaryTreasury")`, `@relation("VoucherCounterTreasury")`, `@relation("VoucherCreatedBy")`, `@relation("VoucherApprovedBy")`) and declare explicit `@@index` on every FK and hot filter tuple (`[projectId, status, voucherDate]`). |
| **T6** | UTF8MB4 Index Key Width & `ENUM`s | **MEDIUM** | MySQL/TiDB `utf8mb4` caps composite index length at `3072` bytes (~768 chars total). Default Prisma `String` (`VARCHAR(191)`) in 3–4 column composite indexes can approach limits, and altering MySQL `ENUM`s later in TiDB triggers slow schema rebuilds. | Annotate all indexed codes/numbers with tight lengths (`@db.VarChar(40)` for account/voucher codes, `@db.VarChar(64)` for cheque/trx refs) and finalize all Phase 2 enum values upfront inside this single Phase 2 migration. |
| **T7** | `Decimal(15, 2)` & Precision | **LOW** | `@db.Decimal(15, 2)` is natively supported by MySQL 8 and TiDB Cloud (range up to `9,999,999,999,999.99`). | Use `@db.Decimal(15, 2)` on every monetary column (`openingBalance`, `debit`, `credit`, `amount`, `principalAmount`, `basicSalary`, `netPay`, etc.), serialize to `string` across Server/Client boundaries, and perform all math with `Decimal.js`. |
| **T8** | `prisma/seed.ts` Destructive Re-Seed Behavior | **HIGH** | `prisma/seed.ts:388-397` deletes & recreates all `rolePermission` rows for the 5 system roles, `L416` resets `isActive: true`, and `L435-444` wipes & rewrites `userProjectAccess` for demo users on every run. | Make Phase 2 seeding additive/idempotent: use `createMany({ skipDuplicates: true })` for adding new Phase 2 permissions to system roles (preserving any live admin permission edits), and upsert new starter `AccountHead` / `TreasuryAccount` rows by `@@unique([projectId, code])` without wiping user-created rows. |
| **T9** | `AuditLog.projectId` Missing Index | **MEDIUM** | `prisma/schema.prisma:137` stores `projectId String?` with no FK and no index. | Adding `@@index([projectId, createdAt])` (and optional `project` relation with `onDelete: SetNull`) in the Phase 2 migration makes project-scoped audit trails fast without impacting existing rows. |
| **T10** | `Notification` / `Project` Naming Collisions | **NONE** | Checked all 10 existing models and table names (`users`, `sessions`, `roles`, `permissions`, `role_permissions`, `projects`, `centers`, `user_project_access`, `audit_logs`, `notifications`). None collide with the 12 planned Phase 2 models (`account_heads`, `treasury_accounts`, `vouchers`, `voucher_lines`, `cheque_records`, `advance_records`, `advance_adjustments`, `loan_records`, `loan_repayments`, `staff_members`, `payroll_runs`, `payroll_items`). | Safe to introduce all 12 tables cleanly. |

---

## 3. Complete Hardcoded Project & Workspace References Inventory

Every hardcoded reference to `NPF`, `DANISH_TV`, `DANISH TV`, `DFAT`, `GENERAL`, or fixed project lists across `app/`, `actions/`, `components/`, `config/`, `lib/`, `prisma/`, and `types/`:

| File Path | Line(s) | Hardcoded Reference / Behavior | Batch 2A Action Needed |
| :--- | :--- | :--- | :--- |
| `prisma/seed.ts` | `7–40` | `PROJECTS_SEED` contains only 4 workspaces (`GENERAL`, `NPF`, `DANISH_TV`, `DFAT`). | Add `CAMP_14_ROHINGYA` (`camp-14-rohingya`) and `CAMP_15_ROHINGYA` (`camp-15-rohingya`), plus `donorName` & `centersCount`. |
| `prisma/seed.ts` | `42–91` | `CENTERS_SEED` maps 8 centers across `NPF`, `DANISH_TV`, `DFAT`. | Keep existing 8 centers; optionally add starter field centers for Camp 14 & Camp 15 (or set `centersCount`). |
| `prisma/seed.ts` | `241, 251, 261, 271, 281` | `DEMO_USERS_SEED` assigns `projectCodes` arrays (`["GENERAL", "NPF", "DANISH_TV", "DFAT"]`). | Add `CAMP_14_ROHINGYA` & `CAMP_15_ROHINGYA` to `admin`, `manager`, and `auditor` demo scopes (`npf.accountant` stays strictly `["NPF"]`). |
| `app/(workspace)/general/page.tsx` | `8, 25` | Passes static 3-item `PROJECT_LIST` from `lib/dummy-data.ts` to `GeneralDashboardClient`. | Query active non-general `Project` rows from Prisma (merging preview metrics for seeded projects and clean zero-value summaries for new/Camp projects until Batch 2B/2C live aggregation). |
| `components/dashboard/GeneralDashboardClient.tsx` | `66–70` | `PROJECT_EMBLEM_TONE` map hardcoded to `npf`, `danish-tv`, `dfat` (already has fallback at `L311-313, 474-476`). | Keep palette fallback or deterministic hash-based color tone for dynamic projects (`camp-14-rohingya`, `camp-15-rohingya`, user-created projects). |
| `components/dashboard/GeneralDashboardClient.tsx` | `170` | Static subtitle `"Unified financial position across NPF, DANISH TV & DFAT including Head Office administration."` | Replace with dynamic project summary (e.g., `"Unified financial position across all active CIS projects including Head Office administration."`). |
| `components/dashboard/GeneralVarianceCard.tsx` | `174` | Static Tile 1 caption `"NPF · DANISH TV · DFAT"`. | Pass dynamic project codes or use `"All Active CIS Projects"`. |
| `components/layout/AppSidebar.tsx` | `101–107` | `getWorkspaceShortCode` special-cases `GENERAL` (`GEN`), `NPF`, `DANISH_TV` (`DTV`), `DFAT` (`DFT`); fallback takes first 3 alphanumeric chars (`CAMP_14_ROHINGYA` & `CAMP_15_ROHINGYA` would BOTH collapse to `"CAM"`!). | Fix `getWorkspaceShortCode` to produce distinct codes (e.g., `CAMP_14*` -> `C14`, `CAMP_15*` -> `C15`, or multi-word initials + digits) so collapsed icon rail badges never collide. |
| `components/admin/UserFormModal.tsx` | `81–86` | `WORKSPACE_SUBTITLES` map hardcoded for 4 codes (`GENERAL`, `NPF`, `DANISH_TV`, `DFAT`), falling back to `ws.name`. | Prefer `ws.donorName` or `ws.description` dynamically from DB (`WorkspaceSummary`), keeping `"Consolidated Hub"` for `ws.isGeneral`. |
| `components/admin/RoleManagementClient.tsx` | `329` | Static description `"Automatically grants GENERAL, NPF, DANISH TV & DFAT."` | Change to `"Automatically grants access to GENERAL and all active projects."` |
| `components/layout/FloatingQuickActions.tsx` | `80–217` | Already dynamically uses `workspaces` prop; however, project branch still omits `Chart of Accounts`/`Treasury` and `GENERAL` branch does not link to `/general/voucher` or `/admin/projects`. | Update quick action shortcuts to align with Batch 2A routes & permissions (`admin.projects.manage`, `GENERAL` accounting routes). |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | `58, 96–112, 232–251` | Calls `getProjectSummary(workspace.slug)` (which clones `NPF` dummy numbers for any new project!), and lists `Advance` & `Loan` in `moduleShortcuts` + KPI cards. | Remove `Advance` & `Loan` links from project `moduleShortcuts` (moving them strictly to `GENERAL`), add `Chart of Accounts` & `Treasury Accounts` shortcuts, and return zeroed baseline summary (instead of cloning `NPF` numbers!) for projects without dummy fixtures. |
| `app/(workspace)/projects/[projectSlug]/advance/page.tsx` & `loan/page.tsx` | `1–24` | Currently render project-level Advance and Loan pages. | Decide handling: redirect authorized `GENERAL` users to `/general/advance` and `/general/loan` (or `forbidden()`/`notFound()` if user lacks `GENERAL` access) so no user can manage Advance/Loan inside a Project URL. |
| `lib/dummy-data.ts` | `161–257, 379–492, 561–586` | `PROJECT_FINANCIALS` only defines `npf`, `danish-tv`, `dfat`; `getProjectSummary` (`L561-569`) silently copies `PROJECT_FINANCIALS.npf` for unknown slugs; `getProjectCashbookRows` (`L573-586`) branches on `danish-tv`/`dfat`. | Update `getProjectSummary` fallback so new projects (`camp-14-rohingya`, `camp-15-rohingya`, or newly created projects) return clean zero balances instead of fake NPF numbers. |
| `components/auth/LoginForm.tsx` | `57–60` | Quick demo login option for `NPF Accountant` (`npf.accountant@cis-bd.org`). | **Do NOT touch** (strict Login Page freeze; `NPF` remains a seeded project). |
| `lib/rbac.ts` | `98` | Comment only: `// Works for both "general" and project slugs ("npf", "danish-tv", "dfat").` | Harmless comment; runtime logic is 100% dynamic (`auth.allowedWorkspaces`). |

---

## 4. Sidebar Footer Dock & Outer-Menu Removal Analysis

### 4.1 Exact Cause of the Extra 3-Item Outer Menu (`/profile` & `/admin/*`)

In `config/navigation.ts`:
- **Line `144–148`:** `buildSidebarNavigation(pathname, workspaces, permissions)` inspects `pathname`:
  - `/general*` -> Context 1 (`L150–215`)
  - `/projects/[slug]*` -> Context 2 (`L218–325`)
  - Anything else (`/admin/*` or `/profile`) -> falls through to **Context 3 (`L327–358`)**, which renders ONLY 3 items: `Workspaces >`, `Administration >`, and `Profile & Security`.
- Additionally:
  - Context 1 (`L199–205`) and Context 2 (`L313–319`) both append `{ id: "administration", ... }` into the top scrollable `<nav>` list.
  - Context 2 (`L304–310`) appends a redundant `Workspaces >` group into the top `<nav>` list (duplicating the bottom `ACTIVE WORKSPACE` switcher).
  - Context 2 (`L267–288`) includes `Advance & Loan >` inside Project workspaces, whereas under Batch 2A rules `Advance` & `Loan` belong **strictly inside `GENERAL`**.

### 4.2 Exact Footer Dock Structure & Pixel Layout Math (`components/layout/AppSidebar.tsx`)

#### Current Structure
- **Expanded Desktop (`264px` fixed, `L964–970`) & Mobile Drawer (`280px max-w-[85vw]`, `L987`):**
  - Footer container (`L603`): `mt-auto shrink-0 border-t border-white/15 p-3 space-y-2` -> **inner usable width = `264 - 24 = 240px`** on desktop (`256px` on mobile).
  - Row 1 (`L604–717`): Full-width `ACTIVE WORKSPACE` button (`rounded-2xl border border-white/20 bg-white/[0.12] px-3 py-2.5`) with upward frosted popover (`L635–689`: `absolute bottom-full left-0 right-0 z-50 mb-2 rounded-2xl border border-white/25 bg-gradient-to-b from-[#0E4CC4] to-[#08338A] p-2 ...`).
  - Row 2 (`L720–753`): `grid grid-cols-2 gap-1.5` (`117px` per cell on desktop) holding `Security` (`/profile`) and `Sign Out`.
- **Collapsed Desktop Icon Rail (`76px` fixed, `L878–958`):**
  - Vertical dock (`py-3 gap-2`): Workspace short-code button (`h-11 w-11`, opens `WORKSPACE_FLYOUT_ID` portal flyout at `left-[84px]`) + Sign Out button (`h-10 w-10`).

#### Layout Math Verification for Pinned `Administration` + `Sign Out`
- Why `grid-cols-2` (`117px` each) **fails** for `Administration`:
  - `px-2.5` (`20px`) + `ShieldCheck` (`14px`) + `gap-1.5` (`6px`) + `"Administration"` (`~82px` at `12px`) + chevron (`12px`) + `gap-1` (`4px`) = **`138px` required** > `117px` -> guaranteed ellipsis/clipping.
- **Verified Fit with Asymmetric Flex Row (`flex items-center gap-1.5`):**
  - Total inner width: `240px` (`- 6px` gap = `234px` net).
  - **`Administration` button (`flex-1 min-w-0 justify-between px-2.5 py-2 rounded-xl`):** receives **`~148px`** (`138px` needed) -> full `"Administration"` label + Shield icon + ChevronUp with **zero truncation**.
  - **`Sign Out` button (`shrink-0 px-2.5 py-2 rounded-xl`):** `px-2.5` (`20px`) + `LogOut` (`14px`) + `gap-1.5` (`6px`) + `"Sign Out"` (`~46px`) = **`~86px`**.
  - `148px + 6px + 86px = 240px` — exact fit on `264px` desktop and `280px` mobile drawer, preserving the exact frosted-glass button classes (`bg-white/[0.08] hover:bg-white/[0.16]`, active `/admin/*` state `bg-white font-semibold text-[#0B46B8] shadow-xs`, `Sign Out` `hover:bg-rose-500/25`).
  - **Upward Popover Placement:** Anchor `relative` on the footer dock wrapper (or the `Administration` container with full dock width via parent `relative`) so the upward popover spans the full `240px` footer width cleanly (`absolute bottom-full left-0 right-0 z-50 mb-2`), identical to the Workspace Switcher popover, with mutual exclusion (`opening Administration closes Workspace Switcher` and vice versa).
  - **Non-Admin Users (zero `admin.*` permissions):** Keep `Security` (`/profile`) + `Sign Out` in the existing `grid-cols-2 gap-1.5` row so there is no empty slot or dead button.
- **Collapsed Icon Rail (`76px`) Layout Math:**
  - Stack inside collapsed footer (`gap-2 py-3`):
    1. Workspace Switcher (`h-11 w-11`)
    2. `Administration` Shield icon (`h-10 w-10`, only when `canAccessAdmin`, highlighted white when `pathname.startsWith("/admin")`, opens right-side portal flyout `ADMIN_FLYOUT_ID` at `left-[84px]` using the exact `bg-flyout-brand` portal pattern at `L1101–1171`)
    3. `Sign Out` (`h-10 w-10`)
  - Total collapsed footer height: `24 + 44 + 8 + 40 + 8 + 40 = 164px` (leaves `> 540px` for icon nav on `768px`-tall laptops).

### 4.3 Recommended Hydration-Safe Persistence for Last Active Workspace

- **Problem:** When visiting `/admin/*` or `/profile`, the URL has no workspace slug. Reading `localStorage` inside `useEffect` causes an initial SSR/client frame showing `GENERAL` followed by a visible jump to the previous project (or a hydration warning if read during render).
- **Recommended Solution (Zero-Flash, Zero-Hydration-Warning, RBAC-Safe):**
  1. Introduce a lightweight helper/cookie `cis_last_workspace` (`Path=/; SameSite=Lax; Max-Age=2592000`, non-HttpOnly so client route visits can sync it cleanly without an extra Server Action roundtrip).
  2. Whenever the user is on `/general*` or `/projects/[slug]*`, `AppSidebar` updates `document.cookie = "cis_last_workspace=<slug>; path=/; max-age=2592000; samesite=lax"` inside `useEffect`.
  3. On the **server** in `app/(workspace)/layout.tsx`, read `cookies().get("cis_last_workspace")?.value` and validate it against `auth.allowedWorkspaces`:
     - Match found -> pass that slug as `initialActiveWorkspaceSlug`.
     - Missing, archived, or unauthorized -> fall back deterministically to `GENERAL` (if in `auth.allowedWorkspaces`), else `auth.allowedWorkspaces[0]?.slug ?? null`.
  4. Pass `initialActiveWorkspaceSlug` into `WorkspaceShell` -> `AppSidebar`. `AppSidebar` derives `effectiveWorkspaceSlug`:
     - `/general*` -> `"general"`
     - `/projects/[slug]*` -> `[slug]`
     - `/admin/*` or `/profile` -> `lastWorkspaceSlug` (initialized synchronously from `initialActiveWorkspaceSlug`).
  5. Pass `effectiveWorkspaceSlug` into `buildSidebarNavigation(pathname, workspaces, permissions, effectiveWorkspaceSlug)` so `/admin/*` and `/profile` always render that workspace's real menu, with zero outer 3-item fallback and zero flash!
- **Topbar Behavior (`components/layout/Topbar.tsx:29–63`):** Keep `Topbar` showing `ADMIN / Projects` (add `if (pathname.startsWith("/admin/projects")) return "Projects"`), `ADMIN / User Management`, `ACCOUNT / Security & Sessions`, plus labels for new `/general/*` and `/projects/[slug]/chart-of-accounts` & `/treasury` routes.

---

## 5. RBAC, Guards & Route Coverage Audit

### 5.1 Guard Primitives Inventory (`lib/auth.ts`, `lib/rbac.ts`, `middleware.ts`)

| Guard / Module | Exact Symbol & Location | Behavior |
| :--- | :--- | :--- |
| Edge Cookie Gate | `middleware` (`middleware.ts:8–38`) | Redirects unauthenticated requests (missing `cis_session` cookie) to `/login?next=<path>`. Skips `/_next`, `/api/auth`, static files. |
| Request-Cached Session | `getCurrentSession` (`lib/auth.ts:144–310`) | SHA-256 cookie hash lookup in `sessions`; enforces `expiresAt > now` and `user.isActive`; dynamically resolves `allowedWorkspaces` from `projects` table (`hasAllProjectsAccess ? all active projects : user.projectAccesses`). |
| Page/Layout Guards | `requireAuth`, `requirePermission`, `requireAnyPermission`, `requireProjectAccess` (`lib/rbac.ts:61–111`) | Redirects to `/login` when unauthenticated; throws Next.js `forbidden()` (HTTP 403) when lacking permission or workspace access. |
| Server Action Guards | `requireActionAuth`, `requireActionPermission`, `requireActionProjectAccess` (`lib/rbac.ts:117–157`) | Throws `AuthGuardError(401 | 403)` for structured `ActionResult<T>` JSON returns. *(Note: actual helper is `requireActionProjectAccess`, not `assertProjectAccess` — Batch 2A should use `requireActionProjectAccess` or add an `assertProjectAccessById(auth, projectId)` helper for ID-based accounting mutations.)* |

### 5.2 Existing Routes vs. Batch 2A Target Route Map

| Route | Status | Current Server Guard | Batch 2A Action |
| :--- | :--- | :--- | :--- |
| `/` | Existing | `getCurrentSession()` -> redirects to `/login`, `/profile?forcePasswordChange=1`, or first workspace | Keep unchanged. |
| `/login` | Existing | Public (`app/(auth)/login/page.tsx`) | **Frozen — do not touch.** |
| `/general` | Existing | `general/layout.tsx`: `requireProjectAccess("general")` + `requirePermission("dashboard.view")` | Wire dynamic active projects from Prisma; move `requirePermission("dashboard.view")` from layout to `page.tsx` so sub-modules check granular permissions independently. |
| `/general/expenses` | Existing | `requireProjectAccess("general")` | Keep working cleanly. |
| `/general/chart-of-accounts` | **New (2A)** | `requireProjectAccess("general")` + COA view/manage guard | Full CRUD page (`AccountHead`). |
| `/general/treasury` | **New (2A)** | `requireProjectAccess("general")` + Treasury view/manage guard | Full CRUD page (`TreasuryAccount`: Cash, Bank, MFS). |
| `/general/voucher`, `/cashbook`, `/ledger`, `/trial-balance`, `/advance`, `/loan`, `/staff-payroll` | **New (2A)** | `requireProjectAccess("general")` + module-specific `requirePermission(...)` | Clean route shells resolving `200 OK` ahead of Batch 2B & 2C. |
| `/projects/[projectSlug]` | Existing | `layout.tsx`: `requireProjectAccess(slug)` (redirects `isGeneral` -> `/general`); `page.tsx`: `dashboard.view` | Remove `Advance`/`Loan` shortcuts; add `Chart of Accounts`/`Treasury`; fix zero fallback for new projects. |
| `/projects/[projectSlug]/voucher`, `/cashbook`, `/ledger`, `/trial-balance`, `/staff-payroll` | Existing | `requireProjectAccess(slug)` + respective `*.view` | Keep working (`200 OK`). |
| `/projects/[projectSlug]/chart-of-accounts`, `/treasury` | **New (2A)** | `requireProjectAccess(slug)` + COA / Treasury guard | Full CRUD pages scoped strictly to `workspace.id`. |
| `/projects/[projectSlug]/advance`, `/loan` | Existing (**Conflict**) | `requireProjectAccess(slug)` + `advance.view`/`loan.view` | Deprecate project scope: redirect to `/general/advance` & `/general/loan` (if user has `GENERAL` access) or `forbidden()` so Advance & Loan stay strictly in `GENERAL`. |
| `/admin/projects` | **New (2A)** | `admin/layout.tsx` (`ADMIN_PERMISSION_KEYS`) + `requirePermission("admin.projects.manage")` | Full Dynamic Project CRUD + starter COA/Treasury seeding on create. |
| `/admin/users`, `/admin/roles`, `/admin/audit-logs` | Existing | `admin/layout.tsx` + `admin.users.view` / `admin.roles.view` / `admin.audit.view` | Update `UserFormModal` & `RoleManagementClient` for dynamic projects and new permissions. |
| `/profile` | Existing | `requireAuth()` | Keep unchanged (sidebar now retains last active workspace menu). |

### 5.3 Permission Key Alignment & Open Phase 1 Security Gaps

1. **Permission Key Reconciliation (Important Before Coding Batch 2A):**
   - `config/permissions.ts` currently holds **48 canonical keys** using `<module>.<action>` (`voucher.view`, `voucher.create`, `voucher.approve`, `advance.view`, `loan.view`, `bank_mfs.view`, `bank_mfs.manage`, `staff_payroll.view`, `admin.users.*`, `admin.roles.*`, `admin.audit.*`).
   - Batch 2A introduces **8 new keys**: `admin.projects.manage`, `accounts.coa.manage`, `accounts.treasury.manage`, `accounts.voucher.create`, `accounts.voucher.approve`, `accounts.advance.manage`, `accounts.loan.manage`, `payroll.manage`.
   - `hasAdminPermission()` (`config/permissions.ts:462–467`) checks `key.startsWith("admin.")`, so adding `admin.projects.manage` to `PERMISSIONS` automatically includes it in `ADMIN_PERMISSION_KEYS` and `AdminLayout`.
   - **Recommended alignment:** Add all 8 keys to `config/permissions.ts` (`PERMISSION_MODULES` + `PERMISSIONS`) and `prisma/seed.ts` (`ROLES_SEED`), add `admin.projects.manage` to `ESSENTIAL_ADMIN_PERMISSIONS` in `actions/role.actions.ts:15–23`, and ensure read-only roles (`External Auditor`, `Accounts Manager`, `Project Accountant`) can **view** `/chart-of-accounts` and `/treasury` via `hasAnyPermission(auth, ["accounts.coa.manage", "ledger.view"])` and `hasAnyPermission(auth, ["accounts.treasury.manage", "bank_mfs.view"])` while **mutations** strictly require `accounts.coa.manage` / `accounts.treasury.manage`.
2. **Open Phase 1 Security Findings Relevant to Phase 2 (from `docs/PHASE1_TECHNICAL_AUDIT_REPORT.md`):**
   - **C1 (High — RBAC Escalation):** `updateUserAction` (`actions/user.actions.ts:265–274`) allows a user with `admin.users.edit` (without `admin.users.manage`) to change a role to `Admin`; `createRoleAction`/`updateRoleAction` lacks permission-subset check.
   - **C2 (High — `mustChangePassword` Bypass):** Enforced only on `/` and login redirect, not in `app/(workspace)/layout.tsx` or `requireActionAuth`.
   - **C3/C4/C7 (Medium/High — Auth & Action Validation):** Post-lockout counter reset in `actions/auth.actions.ts:187`, missing Zod validation on `toggleUserStatusAction`/`forceLogoutUserAction`/`deleteRoleAction`/`revokeOwnSessionAction`.
   - **M2/M3/M4 (Medium — Phase 2 Foundation):**
     - `lib/audit.ts:22–49` (`logAuditEvent`) does not yet accept an optional `tx?: Prisma.TransactionClient` — adding optional `tx` in Batch 2A lets project/COA/treasury mutations commit audit logs atomically!
     - `lib/auth.ts:236–252` runs the `hasAllProjectsAccess` project query outside the `try/catch` block.
     - `lib/money.ts:80` uses `dec.abs().toNumber()` before `Intl.NumberFormat`; keeping `Decimal.js` throughout Batch 2A and migrating `formatBDT` to string-based formatting protects multi-crore paisa precision.

---

## 6. Reusable UI Primitives Audit (Strict Design Freeze Compliance)

All Batch 2A pages and modals will reuse the exact existing UI components without modifying `app/globals.css` or any design token:

| Component | Exact Exported API / Props | Usage Rule in Batch 2A |
| :--- | :--- | :--- |
| `components/ui/dialog.tsx` | `Dialog`, `DialogContent` (`className`, `accentClassName`), `DialogHeader` (`icon`, `iconClassName`, `hideClose`), `DialogBody`, `DialogFooter`, `DialogTitle`, `DialogDescription` | Use for `ProjectFormModal`, `AccountHeadFormModal`, `TreasuryAccountFormModal`. Never add outer padding to `DialogContent` (`p-0` + 3px top `bg-brand-gradient` bar is built in). |
| `components/shared/ConfirmDialog.tsx` | `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `destructive`, `loading`, `onConfirm` | Use for archiving/activating projects and deactivating/deleting non-system COA heads & treasury accounts. |
| `components/shared/DataTable.tsx` | `columns`, `data`, `searchPlaceholder`, `pageSize`, `toolbarExtra`, `emptyMessage`, `onRowClick`, `renderMobileCard`, `mobileFooter` | Provide custom `renderMobileCard` on `/admin/projects`, `Chart of Accounts`, and `Treasury Accounts` for zero-horizontal-scroll mobile cards. *(Note: include searchable fields in column `accessorFn` so TanStack `globalFilter` matches codes, names, bank names, and account numbers reliably.)* |
| `components/dashboard/GlassSpotlightCard.tsx` | `children`, `className`, `id`, `hoverLift` (default `true`) | Use for summary KPI strips and filter/section containers on Batch 2A pages. |
| `components/shared/PageHeader.tsx` | `title`, `description`, `badge`, `badgeVariant`, `actions` | Use as the top header strip inside `@container/main` on every Batch 2A page. |
| `components/shared/StatusBadge.tsx` | `status: string` (`STATUS_STYLE_MAP`) | Reuse for `Active`, `Inactive`, `Balanced`, etc. (in Batch 2A we may extend `STATUS_STYLE_MAP` with `Archived: "secondary"`, `System: "blue"`, `Cash: "secondary"`, `Bank: "emerald"`, `MFS: "indigo"` if helpful — purely data-map, zero CSS change). |
| `components/ui/button.tsx` | `variant`: `default` (`btn-brand-gradient`), `destructive`, `outline`, `secondary`, `ghost`, `link`, `emerald`; `size`: `default` (`h-9`), `sm`, `lg`, `icon` | **Never** combine `bg-*` classes onto `variant="default"` buttons (use default `btn-brand-gradient` directly). |

---

## 7. Proposed File-by-File Execution Plan for Batch 2A

### 7.1 Files to Create

| File Path | Responsibility |
| :--- | :--- |
| `lib/accounting-defaults.ts` | Canonical starter `AccountHead` & `TreasuryAccount` blueprints + transactional helper `seedProjectAccountingDefaults(tx, projectId, projectCode, isGeneral)` reused by BOTH `prisma/seed.ts` and `createProjectAction`. |
| `actions/project.actions.ts` | Zod-validated Server Actions (`createProjectAction`, `updateProjectAction`, `toggleProjectStatusAction`) gated by `requireActionPermission("admin.projects.manage")`, slug/code collision checks, `isGeneral` archive/delete protection, atomic starter COA/Treasury seeding, `logAuditEvent`, and `safeNotify`. |
| `actions/accounting-setup.actions.ts` | Zod-validated Server Actions for `AccountHead` (`createAccountHeadAction`, `updateAccountHeadAction`, `toggleAccountHeadStatusAction`, `deleteAccountHeadAction`) and `TreasuryAccount` (`createTreasuryAccountAction`, `updateTreasuryAccountAction`, `toggleTreasuryAccountStatusAction`), enforcing `requireActionProjectAccess` / project-ID ownership, `isSystem` protection, and `Decimal.js` opening balance validation. |
| `app/(workspace)/admin/projects/page.tsx` | Server Component listing all projects (with `_count.centers`, `_count.userAccesses`, `_count.accountHeads`, `_count.treasuryAccounts`), gated by `admin.projects.manage`. |
| `components/admin/ProjectManagementClient.tsx` | Interactive project directory using `PageHeader`, `GlassSpotlightCard`, `DataTable` (`renderMobileCard`), and `ConfirmDialog`. |
| `components/admin/ProjectFormModal.tsx` | Compact edge-to-edge `Dialog` modal (`Create Project` / `Edit Project`: code, auto-slug, name, donorName, centersCount, description, isActive). |
| `components/accounting/ChartOfAccountsClient.tsx` | Reusable Chart of Accounts workspace UI (works for both `GENERAL` and any Project): account type filter tabs (`All`, `ASSET`, `LIABILITY`, `INCOME`, `EXPENSE`, `EQUITY`), `DataTable` + mobile cards, Add/Edit `Dialog` modal, system-head lock indicator. |
| `components/accounting/TreasuryAccountsClient.tsx` | Reusable Treasury Accounts workspace UI (`CASH`, `BANK`, `MFS` [bKash/Nagad/Rocket]): channel summary strip, `DataTable` + mobile cards, Add/Edit `Dialog` modal linking each treasury account to a matching `AccountHead` (`CASH`/`BANK`/`MFS` subType). |
| `components/accounting/ModulePlaceholderShell.tsx` | Clean, executive light-glass workspace shell component for upcoming Batch 2B/2C `GENERAL` modules (zero dev/demo jargon, consistent `PageHeader` + `GlassSpotlightCard` layout). |
| `app/(workspace)/general/chart-of-accounts/page.tsx` | Server page loading `GENERAL` `AccountHead` rows -> `ChartOfAccountsClient`. |
| `app/(workspace)/general/treasury/page.tsx` | Server page loading `GENERAL` `TreasuryAccount` + eligible `AccountHead` rows -> `TreasuryAccountsClient`. |
| `app/(workspace)/projects/[projectSlug]/chart-of-accounts/page.tsx` | Server page loading `[projectSlug]` `AccountHead` rows -> `ChartOfAccountsClient`. |
| `app/(workspace)/projects/[projectSlug]/treasury/page.tsx` | Server page loading `[projectSlug]` `TreasuryAccount` + eligible `AccountHead` rows -> `TreasuryAccountsClient`. |
| `app/(workspace)/general/voucher/page.tsx` | Clean `GENERAL` Voucher route shell (`200 OK`, gated by `voucher.view`). |
| `app/(workspace)/general/cashbook/page.tsx` | Clean `GENERAL` Cashbook route shell (`200 OK`, gated by `cashbook.view`). |
| `app/(workspace)/general/ledger/page.tsx` | Clean `GENERAL` Ledger route shell (`200 OK`, gated by `ledger.view`). |
| `app/(workspace)/general/trial-balance/page.tsx` | Clean `GENERAL` Trial Balance route shell (`200 OK`, gated by `trial_balance.view`). |
| `app/(workspace)/general/advance/page.tsx` | Clean `GENERAL` Advance route shell (`200 OK`, gated by `advance.view`, reusing `AdvanceModuleView` or clean shell). |
| `app/(workspace)/general/loan/page.tsx` | Clean `GENERAL` Loan (Liability) route shell (`200 OK`, gated by `loan.view`, reusing `LoanModuleView` or clean shell). |
| `app/(workspace)/general/staff-payroll/page.tsx` | Clean `GENERAL` Staff & Payroll route shell (`200 OK`, gated by `staff_payroll.view`). |
| `docs/reports/phase2a-changes-report.md` | Mandatory post-implementation change report generated at the end of Batch 2A. |

### 7.2 Files to Modify

| File Path | Planned Change |
| :--- | :--- |
| `prisma/schema.prisma` | Extend `Project` (`donorName`, `centersCount`, widen `description`), add all 12 Phase 2 models & enums with non-null `projectId`, `Decimal(15, 2)`, explicit multi-FK relation names, and composite indexes; add `AuditLog` project index. |
| `prisma/seed.ts` | Seed 6 workspaces (`GENERAL`, `NPF`, `DANISH_TV`, `DFAT`, `CAMP_14_ROHINGYA`, `CAMP_15_ROHINGYA`), seed 8 new Phase 2 permissions additively across roles, and idempotently seed starter `AccountHead` & `TreasuryAccount` rows for all 6 workspaces. |
| `config/permissions.ts` | Register new Phase 2 permission modules/keys (`admin.projects.manage`, `accounts.coa.manage`, `accounts.treasury.manage`, `accounts.voucher.create`, `accounts.voucher.approve`, `accounts.advance.manage`, `accounts.loan.manage`, `payroll.manage`). |
| `config/navigation.ts` | Remove `Administration` from top nav lists; remove Context 3 outer 3-item menu; export `buildAdminNavigation(permissions)` for the pinned footer dock (including `/admin/projects`); enforce `GENERAL` vs. Project module menus (`Advance & Loan` strictly in `GENERAL`, `Chart & Treasury` in both, dynamic `Projects >` in `GENERAL`, no `Workspaces >` in Project top nav). |
| `components/layout/AppSidebar.tsx` | Pin RBAC-gated `Administration` in bottom footer dock (asymmetric flex row in expanded/mobile + Shield flyout button in collapsed rail) with upward frosted popover; sync `cis_last_workspace` cookie; fix `getWorkspaceShortCode` for `Camp 14`/`Camp 15`/dynamic projects; keep existing colors/gradients untouched. |
| `app/(workspace)/layout.tsx` | Read & RBAC-validate `cis_last_workspace` cookie server-side; pass `initialActiveWorkspaceSlug` to `WorkspaceShell`. |
| `components/layout/WorkspaceShell.tsx` | Forward `initialActiveWorkspaceSlug` to `AppSidebar`. |
| `components/layout/Topbar.tsx` | Add route detail labels for `/admin/projects`, `/general/chart-of-accounts`, `/general/treasury`, `/general/voucher`, `/general/cashbook`, `/general/ledger`, `/general/trial-balance`, `/general/advance`, `/general/loan`, `/general/staff-payroll`, and `/projects/[slug]/chart-of-accounts` & `/treasury`. |
| `components/layout/FloatingQuickActions.tsx` | Align quick action links with new Batch 2A routes (`/general/voucher`, `/projects/[slug]/treasury`, `/admin/projects`) using dynamic `workspaces`. |
| `app/(workspace)/general/layout.tsx` & `page.tsx` | Move `requirePermission("dashboard.view")` from `general/layout.tsx` into `general/page.tsx`; load dynamic active projects from Prisma on `general/page.tsx`. |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | Remove `Advance`/`Loan` shortcuts; add `Chart of Accounts` & `Treasury Accounts`; handle projects without dummy fixtures cleanly. |
| `app/(workspace)/projects/[projectSlug]/advance/page.tsx` & `loan/page.tsx` | Enforce `Advance` & `Loan` strictly inside `GENERAL` (redirect to `/general/advance` & `/general/loan` if `GENERAL` is authorized, else `forbidden()`). |
| `components/dashboard/GeneralDashboardClient.tsx` & `GeneralVarianceCard.tsx` | Replace hardcoded `"NPF, DANISH TV & DFAT"` copy with dynamic project list copy; handle dynamic project emblem tones cleanly. |
| `components/admin/UserFormModal.tsx` & `RoleManagementClient.tsx` | Remove hardcoded 4-project subtitle/help text; use dynamic `donorName`/`description` from `WorkspaceSummary`. |
| `lib/auth.ts`, `lib/rbac.ts`, `lib/audit.ts`, `lib/dummy-data.ts`, `types/index.ts` | Add `donorName` & `centersCount` to `WorkspaceSummary` + `getCurrentSession` select; add `requireActionProjectAccessById(projectId)` in `lib/rbac.ts`; support optional `tx` in `logAuditEvent`; fix `getProjectSummary` fallback; add serialized types for Project, AccountHead, and TreasuryAccount. |
| `actions/role.actions.ts` | Add `admin.projects.manage` to `ESSENTIAL_ADMIN_PERMISSIONS`. |

### 7.3 Strictly Frozen Files (ZERO Modifications Allowed in Batch 2A)

- `app/globals.css` (all color tokens, CodeNext gradients, custom scrollbars, animations)
- `app/layout.tsx` (fonts `Bricolage Grotesque`, `Inter`, `JetBrains Mono`)
- `app/(auth)/login/page.tsx`, `components/auth/LoginShell.tsx`, `components/auth/LoginForm.tsx`, `components/auth/BangladeshVideoBackdrop.tsx`
- `components/ui/dialog.tsx`, `components/ui/alert-dialog.tsx`, `components/ui/button.tsx`, `components/ui/select.tsx`, `components/ui/dropdown-menu.tsx`
- `components/layout/TopbarClock.tsx`, `components/layout/NotificationBell.tsx`, `components/layout/WorkspaceFooter.tsx`, `components/layout/UserNav.tsx`
- `components/shared/CisBrandMark.tsx`

---

## 8. Open Risks & Recommended Adjustments Before Starting Batch 2A

Please review and confirm these **6 concise decisions** before giving the green light for Batch 2A implementation:

1. **Non-Null `projectId` Bound to `GENERAL` Project Row (Strongly Recommended):** Confirm we will make `projectId String` **NOT NULL** across `AccountHead`, `TreasuryAccount`, `Voucher`, `ChequeRecord`, `AdvanceRecord`, `LoanRecord`, `StaffMember`, and `PayrollRun` (with `GENERAL` rows referencing the `GENERAL` `Project.id`) to eliminate MySQL/TiDB's duplicate-`NULL` unique constraint pitfall.
2. **Permission Key Coexistence Strategy:** Confirm whether Batch 2A should add the 8 requested keys (`admin.projects.manage`, `accounts.coa.manage`, `accounts.treasury.manage`, `accounts.voucher.create`, `accounts.voucher.approve`, `accounts.advance.manage`, `accounts.loan.manage`, `payroll.manage`) cleanly into `config/permissions.ts` & `ROLES_SEED` while keeping existing `*.view` keys for read-only views (e.g., `External Auditor` viewing COA/Treasury via `ledger.view` / `bank_mfs.view`, and writes strictly requiring `accounts.*.manage`).
3. **Handling Legacy `/projects/[slug]/advance` & `/projects/[slug]/loan` URLs:** Confirm whether direct visits to those URLs should redirect to `/general/advance` & `/general/loan` (when the user has `GENERAL` access, else HTTP `403 Forbidden`) rather than deleting the route files into a raw `404`.
4. **Role Assignments for Camp 14 & Camp 15 in `prisma/seed.ts`:** Confirm `Admin` (via `hasAllProjectsAccess`), `Accounts Manager`, and `External Auditor` should receive `Camp 14 Rohingya` and `Camp 15 Rohingya` in starter seed access, while `NPF Accountant` remains strictly isolated to `NPF` only.
5. **Additive vs. Overwrite Seeding for `role_permissions`:** Confirm `prisma/seed.ts` should switch from `deleteMany + createMany` to additive `createMany({ skipDuplicates: true })` on system roles so re-seeding TiDB Cloud never wipes live permission customizations.
6. **Non-Admin Sidebar Footer Slot:** Confirm that for non-admin roles (e.g., `Project Accountant`, `HR / Admin`, `External Auditor`) who hold zero `admin.*` permissions, the left footer slot beside `Sign Out` should remain `Security` (`/profile`) rather than leaving an empty half-row.
