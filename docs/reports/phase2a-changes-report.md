# CIS Accounts Management — Phase 2 (Batch 2A) Changes Report

- **Date:** 2026-12-25
- **Target System:** Community Initiative Society (CIS) Accounts Management (`accounts.cis-bd.org`)
- **Pre-Change Audit Reference:** `docs/reports/phase2a-audit.md`
- **Migration Gate Status:** **PAUSED BEFORE MIGRATION** (no `prisma migrate`, `prisma db push`, or `prisma db seed` executed automatically)

---

## 1. Prisma Schema Additions Summary (`prisma/schema.prisma`)

All Phase 2 accounting, treasury, voucher, cheque, advance, loan, and payroll structures were added in a single TiDB Cloud / MySQL 8 compatible schema update.

### 1.1 Existing Model Extensions & Hardening
- **`Project` (`projects`):** Added `donorName String? @db.VarChar(160)` and `centersCount Int @default(0)`; widened `description` to `@db.VarChar(500)`; added back-relations to `AuditLog` and all 8 workspace-scoped Phase 2 models.
- **`Role` (`roles`):** Widened `description` from `VARCHAR(191)` to `@db.VarChar(500)` (prevents `P2000` mismatch with Zod max length).
- **`Center` (`centers`):** Hardened `project` relation from `onDelete: Cascade` to `onDelete: Restrict`.
- **`AuditLog` (`audit_logs`):** Added optional `project Project? @relation(fields: [projectId], references: [id], onDelete: SetNull)` and `@@index([projectId, createdAt])`.
- **`User` (`users`):** Added explicit named back-relations for `Voucher` (`VoucherCreatedBy`, `VoucherApprovedBy`), `AdvanceRecord` (`AdvanceCreatedBy`), `LoanRecord` (`LoanCreatedBy`), and `PayrollRun` (`PayrollRunCreatedBy`, `PayrollRunApprovedBy`).

### 1.2 New Enums (10 — Finalized Upfront)
1. `AccountCategory`: `ASSET`, `LIABILITY`, `INCOME`, `EXPENSE`, `EQUITY`
2. `AccountSubType`: `CASH`, `BANK`, `MFS`, `CASH_IN_TRANSIT`, `ADVANCE_RECEIVABLE`, `BANK_LOAN`, `GRANT_INCOME`, `GENERAL_INCOME`, `PROJECT_EXPENSE`, `ADMIN_EXPENSE`, `PAYROLL_EXPENSE`, `EQUITY_RESERVE`, `OTHER`
3. `EntrySide`: `DEBIT`, `CREDIT`
4. `PaymentChannel`: `CASH`, `BANK`, `MFS`, `NON_CASH`
5. `VoucherMode`: `RV`, `PV`, `CV`, `JV`
6. `VoucherStatus`: `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `VOID`
7. `ChequeStatus`: `ISSUED`, `PENDING_ENCASHMENT`, `CLEARED`, `DISHONORED`, `CANCELLED`
8. `AdvanceStatus`: `PENDING`, `PARTIAL`, `SETTLED`
9. `LoanStatus`: `ACTIVE`, `PAID`
10. `PayrollStatus`: `DRAFT`, `APPROVED`, `PAID`

### 1.3 New Financial & Payroll Models (12 — Non-Null `projectId` & `onDelete: Restrict`)

| # | Model | Table (`@@map`) | Non-Null `projectId` | Unique / Key Indexes | `Decimal(15, 2)` Columns |
| :--- | :--- | :--- | :---: | :--- | :--- |
| 1 | `AccountHead` | `account_heads` | Yes (`Restrict`) | `@@unique([projectId, code])`, `@@index([projectId, category, isActive])` | `openingBalance` |
| 2 | `TreasuryAccount` | `treasury_accounts` | Yes (`Restrict`) | `@@unique([projectId, code])`, `@@index([projectId, channel, isActive])`, `@@index([accountHeadId])` | `openingBalance` |
| 3 | `Voucher` | `vouchers` | Yes (`Restrict`) | `@unique(voucherNo)`, `@@index([projectId, status, voucherDate])`, `@@index([mode, status])`, FK indexes | `totalAmount` |
| 4 | `VoucherLine` | `voucher_lines` | via `Voucher` | `@@index([voucherId])`, `@@index([accountHeadId])` (`Restrict` on `AccountHead`) | `debit`, `credit` |
| 5 | `ChequeRecord` | `cheque_records` | Yes (`Restrict`) | `@unique(voucherId)`, `@@index([projectId, status, chequeDate])`, `@@index([treasuryAccountId])`, `@@index([chequeNo])` | `amount` |
| 6 | `AdvanceRecord` | `advance_records` | Yes (`Restrict`) | `@@index([projectId, status, advanceDate])`, `@@index([disbursementVoucherId])`, `@@index([createdById])` | `amount`, `adjustedAmount` |
| 7 | `AdvanceAdjustment` | `advance_adjustments` | via `AdvanceRecord` | `@@index([advanceId])`, `@@index([voucherId])` | `amount` |
| 8 | `LoanRecord` | `loan_records` | Yes (`Restrict`) | `@@index([projectId, status, loanDate])`, `@@index([receiptVoucherId])`, `@@index([createdById])` | `principalAmount`, `interestAmount`, `monthlyInstallment`, `totalPaid` (+ `interestRate Decimal(5,2)`) |
| 9 | `LoanRepayment` | `loan_repayments` | via `LoanRecord` | `@@index([loanId])`, `@@index([voucherId])` | `principalPaid`, `interestPaid`, `totalPaid` |
| 10 | `StaffMember` | `staff_members` | Yes (`Restrict`) | `@unique(employeeCode)`, `@@index([projectId, isActive])` | `basicSalary`, `allowances`, `defaultDeduction` |
| 11 | `PayrollRun` | `payroll_runs` | Yes (`Restrict`) | `@@unique([projectId, payrollMonth])`, `@@index([projectId, status])`, FK indexes | `totalGross`, `totalDeductions`, `totalNet` |
| 12 | `PayrollItem` | `payroll_items` | via `PayrollRun` | `@@index([payrollRunId])`, `@@index([staffId])` (`Restrict` on `StaffMember`) | `basicSalary`, `allowances`, `deductions`, `netPayable` |

- **TiDB / MySQL Duplicate-`NULL` Safeguard:** All 8 workspace-level accounting/payroll tables bind `projectId` as **NOT NULL** directly to either the `GENERAL` `Project.id` (`isGeneral: true`) or a donor Project's `id`, eliminating MySQL/TiDB duplicate-`NULL` unique index collisions.

---

## 2. Complete Inventory of Created, Modified & Deprecated Files

### 2.1 Created Files (21)

| File Path | Summary |
| :--- | :--- |
| `lib/accounting-defaults.ts` | Idempotent starter Chart of Accounts & Treasury Accounts (`CASH`, `BANK`, `MFS`) seeding helper shared by `prisma/seed.ts` and `createProjectAction`. |
| `lib/accounting-queries.ts` | Reusable server data loaders (`loadWorkspaceAccountHeads`, `loadWorkspaceTreasuryData`) serializing Prisma `Decimal` balances to exact 2-decimal strings. |
| `actions/project.actions.ts` | Zod-validated Server Actions (`createProjectAction`, `updateProjectAction`, `toggleProjectStatusAction`) gated by `admin.projects.manage`, protecting `GENERAL` from archival, auto-seeding starter COA & Treasury inside `prisma.$transaction`, writing transactional `AuditLog` entries, and triggering `safeNotify`. |
| `actions/accounting-setup.actions.ts` | Zod-validated Server Actions for `AccountHead` (create/update/toggle/delete with `isSystem` & linkage protection) and `TreasuryAccount` (`CASH`/`BANK`/`MFS` with optional atomic auto-creation of a linked `ASSET` ledger head), enforcing `Decimal.js` validation and `requireActionProjectAccessById`. |
| `app/(workspace)/admin/projects/page.tsx` | Server page loading all CIS projects with center, user, COA, and treasury counts (`admin.projects.manage`). |
| `components/admin/ProjectManagementClient.tsx` | Responsive project management console using `PageHeader`, `GlassSpotlightCard`, `DataTable` (`renderMobileCard`), and `ConfirmDialog`. |
| `components/admin/ProjectFormModal.tsx` | Compact edge-to-edge `Dialog` modal for creating and editing CIS project workspaces with auto-slug generation. |
| `components/accounting/ChartOfAccountsClient.tsx` | Reusable Chart of Accounts workspace UI (category filter cards, `DataTable` + mobile cards, Add/Edit `Dialog` modal, system-head lock & delete/toggle `ConfirmDialog`). |
| `components/accounting/TreasuryAccountsClient.tsx` | Reusable Treasury Accounts workspace UI (`CASH`, `BANK`, `MFS` [bKash/Nagad/Rocket], `Decimal.js` opening liquidity totals, `DataTable` + mobile cards, Add/Edit `Dialog` modal). |
| `components/accounting/ModulePlaceholderShell.tsx` | Clean executive workspace shell (zero dev/demo wording) showing live active COA & Treasury counts for `GENERAL` modules ahead of Batch 2B/2C transaction posting. |
| `app/(workspace)/general/chart-of-accounts/page.tsx` | Live `GENERAL` Chart of Accounts page (`accounts.coa.manage` or `ledger.view`). |
| `app/(workspace)/general/treasury/page.tsx` | Live `GENERAL` Treasury Accounts page (`accounts.treasury.manage` or `bank_mfs.view`). |
| `app/(workspace)/projects/[projectSlug]/chart-of-accounts/page.tsx` | Live project-isolated Chart of Accounts page. |
| `app/(workspace)/projects/[projectSlug]/treasury/page.tsx` | Live project-isolated Treasury Accounts page. |
| `app/(workspace)/general/voucher/page.tsx` | `GENERAL` Voucher route (`200 OK`, permission-gated). |
| `app/(workspace)/general/cashbook/page.tsx` | `GENERAL` Cashbook route (`200 OK`, permission-gated). |
| `app/(workspace)/general/ledger/page.tsx` | `GENERAL` Ledger route (`200 OK`, permission-gated). |
| `app/(workspace)/general/trial-balance/page.tsx` | `GENERAL` Trial Balance route (`200 OK`, permission-gated). |
| `app/(workspace)/general/advance/page.tsx` | `GENERAL` Exclusive Advance route (`200 OK`, permission-gated). |
| `app/(workspace)/general/loan/page.tsx` | `GENERAL` Exclusive Loan (Liability) route (`200 OK`, permission-gated). |
| `app/(workspace)/general/staff-payroll/page.tsx` | `GENERAL` Staff & Payroll route (`200 OK`, permission-gated). |

### 2.2 Modified Files (27)

| File Path | Summary |
| :--- | :--- |
| `prisma/schema.prisma` | Added 10 enums, 12 models, `Project`/`Role`/`AuditLog`/`User` extensions, `Center` `onDelete: Restrict`. |
| `prisma/seed.ts` | Seeded 6 active workspaces (`GENERAL`, `NPF`, `DANISH TV`, `DFAT`, `Camp 14 Rohingya`, `Camp 15 Rohingya`), 10 centers, 8 new Phase 2 permissions via additive `skipDuplicates`, additive demo user access (keeping `NPF Accountant` strictly isolated to `NPF`), and starter COA & Treasury across all 6 workspaces. |
| `config/permissions.ts` | Registered `admin.projects.manage`, `accounts.coa.manage`, `accounts.treasury.manage`, `accounts.voucher.create`, `accounts.voucher.approve`, `accounts.advance.manage`, `accounts.loan.manage`, and `payroll.manage` with unique `module:action` matrix keys. |
| `actions/role.actions.ts` | Added `admin.projects.manage` to `ESSENTIAL_ADMIN_PERMISSIONS` anti-lockout guard. |
| `config/navigation.ts` | Rebuilt as strictly **flat 1-click navigation** (10 flat items + dynamic `Projects >` in `GENERAL`; 8 flat items in Projects), removed Context 3 outer menu, exported `buildAdminNavigation` for the pinned footer dock and `resolveEffectiveWorkspace`. |
| `components/layout/AppSidebar.tsx` | Pinned RBAC-gated `Administration` in the bottom footer dock (asymmetric flex row + upward frosted popover in expanded/mobile; centered Shield flyout in collapsed `76px` rail), added `cis_last_workspace` cookie sync, and added non-colliding `getWorkspaceShortCode` (`C14`, `C15`, etc.). |
| `app/(workspace)/layout.tsx` | Reads and RBAC-validates `cis_last_workspace` cookie server-side; passes `initialActiveWorkspaceSlug` into `WorkspaceShell`. |
| `components/layout/WorkspaceShell.tsx` | Forwards `initialActiveWorkspaceSlug` to `AppSidebar`. |
| `components/layout/Topbar.tsx` | Added route detail labels for `/admin/projects`, `/general/*` accounting modules, and `/projects/[slug]/chart-of-accounts` & `/treasury`. |
| `components/layout/FloatingQuickActions.tsx` | Updated workspace-aware quick action shortcuts for dynamic workspaces, `Chart of Accounts`, `Treasury Accounts`, `GENERAL Vouchers`, and `Manage Projects`. |
| `app/(workspace)/general/layout.tsx` | Enforces `requireProjectAccess("general")` only, delegating granular module permissions to individual pages. |
| `app/(workspace)/general/page.tsx` | Enforces `requirePermission("dashboard.view")` and dynamically loads active non-general projects from Prisma MySQL. |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | Removed `Advance` & `Loan` cards/shortcuts, added `Chart of Accounts` & `Treasury Accounts` live counts/shortcuts, handled zero-transaction projects cleanly. |
| `app/(workspace)/projects/[projectSlug]/advance/page.tsx` | Deprecated project scope: redirects authorized `GENERAL` users to `/general/advance`, otherwise HTTP `403 Forbidden`. |
| `app/(workspace)/projects/[projectSlug]/loan/page.tsx` | Deprecated project scope: redirects authorized `GENERAL` users to `/general/loan`, otherwise HTTP `403 Forbidden`. |
| `components/dashboard/GeneralDashboardClient.tsx` | Removed hardcoded 3-project subtitle/color map; renders dynamic active projects from MySQL. |
| `components/dashboard/GeneralVarianceCard.tsx` | Replaced hardcoded `"NPF · DANISH TV · DFAT"` caption with dynamic `projectLabels`. |
| `components/admin/UserFormModal.tsx` | Replaced hardcoded 4-project subtitle map with dynamic `ws.donorName` / `ws.description`. |
| `components/admin/RoleManagementClient.tsx` | Updated all-projects help copy to reflect dynamic active projects. |
| `app/(workspace)/admin/users/page.tsx` | Included `donorName` and `centersCount` in workspace query projection. |
| `actions/auth.actions.ts` | Included `donorName` and `centersCount` in login workspace projection. |
| `lib/auth.ts` | Included `donorName` and `centersCount` in `getCurrentSession` workspace projection and wrapped `hasAllProjectsAccess` query in `try/catch`. |
| `lib/rbac.ts` | Added `hasProjectAccessById` and `requireActionProjectAccessById`. |
| `lib/audit.ts` | Added optional `tx?: Prisma.TransactionClient` parameter to `logAuditEvent` for atomic audit persistence. |
| `lib/dummy-data.ts` | Fixed `getProjectSummary` fallback so new projects (`Camp 14`, `Camp 15`, custom projects) return zeroed baseline metrics rather than cloning `NPF` figures. |
| `components/shared/StatusBadge.tsx` | Extended `STATUS_STYLE_MAP` with `Archived`, `System`, `Cash`, `Bank`, `MFS`, `Rejected`, `Dishonored`, `Cancelled`, `Pending` (data-map only, zero CSS edits). |
| `types/index.ts` | Extended `WorkspaceSummary` (`donorName`, `centersCount`) and added serialized types for Projects, Account Heads, and Treasury Accounts. |

### 2.3 Deleted Files
- None (`0` files deleted; legacy `/projects/[projectSlug]/advance` and `/loan` routes now cleanly redirect authorized `GENERAL` users or return `403 Forbidden`).

---

## 3. Sidebar Architecture & Design Freeze Verification

### 3.1 Flat Sidebar & Pinned `Administration` Footer Dock Confirmation
- **`GENERAL` Top Nav (Flat, Zero Sub-Grouping):** `Dashboard`, `Voucher` (`ENTRY`), `Cashbook`, `Ledger`, `Trial Balance`, `Advance`, `Loan`, `Staff & Payroll`, `Chart of Accounts`, `Treasury Accounts`, plus dynamic `Projects >` drill-down/flyout.
- **Project Workspace Top Nav (Flat, Zero Sub-Grouping):** `Dashboard`, `Voucher` (`ENTRY`), `Cashbook`, `Ledger`, `Trial Balance`, `Staff & Payroll`, `Chart of Accounts`, `Treasury Accounts` (no `Advance`, no `Loan`, no redundant `Workspaces >`).
- **Pinned `Administration` Footer Dock (All Workspaces):**
  - **Expanded (`264px`) & Mobile Drawer (`280px`):** Asymmetric flex row (`flex items-center gap-1.5`) below `ACTIVE WORKSPACE` with `flex-1` `Administration` trigger (`~148px`, zero text clipping, upward frosted popover listing permitted `/admin/projects`, `/admin/users`, `/admin/roles`, `/admin/audit-logs`) beside `shrink-0` `Sign Out`. Non-admin users retain `Security` + `Sign Out`.
  - **Collapsed Icon Rail (`76px`):** Centered `ShieldCheck` button between Workspace Switcher and Sign Out opening a right-side floating portal flyout (`ADMINISTRATION`).
- **Outer 3-Item Menu Eliminated:** Visiting `/profile` or `/admin/*` preserves the active workspace's real flat menu via server-validated `cis_last_workspace` cookie (zero SSR hydration mismatch, zero layout flash).

### 3.2 Strict Design / Color / Theme Freeze Verification
Verified via `git status -u --short` that **ZERO** frozen visual, CSS, typography, modal, or Login Page files were modified:
- `app/globals.css` — untouched
- `app/layout.tsx` — untouched
- `app/(auth)/login/page.tsx` & `components/auth/*` — untouched
- `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx` — untouched
- `components/layout/TopbarClock.tsx`, `NotificationBell.tsx`, `WorkspaceFooter.tsx`, `UserNav.tsx` — untouched
- `components/shared/CisBrandMark.tsx` — untouched
- Root directory check: `Test-Path "src"` = `False` (no `src/` directory).

---

## 4. Verification Command Outputs

| Command | Result | Details |
| :--- | :--- | :--- |
| `npx prisma validate` | **PASS (Exit 0)** | `The schema at prisma\schema.prisma is valid 🚀` |
| `npx prisma generate` | **Types Generated; Windows DLL Lock** | Updated `node_modules/.prisma/client/index.d.ts` with all 12 new models (`AccountHead`, `TreasuryAccount`, `Voucher`, etc.); DLL rename threw `EPERM` on `query_engine-windows.dll.node` because local `npm run dev` is active. Stop `npm run dev` briefly before running migration + generate below. |
| `npx tsc --noEmit` | **PASS (Exit 0)** | `0` errors across all files (`strict: true`, `0` `any` / `@ts-ignore` / `@ts-nocheck`). |
| `npm run lint` | **PASS (Exit 0)** | `✔ No ESLint warnings or errors`. |

---

## 5. Manual Migration & Seed Commands (Approval Gate)

Run these commands manually after reviewing this report:

### 5.1 Local MySQL (Stop `npm run dev` briefly first so Windows releases `query_engine-windows.dll.node`)
```powershell
Stop-Process -Name node -Force -ErrorAction SilentlyContinue
npx prisma migrate dev --name phase2_accounting_core
npx prisma generate
npx prisma db seed
npm run dev
```

### 5.2 Production / TiDB Cloud (after committing & pushing the generated migration folder, with `DATABASE_URL` pointing to TiDB Cloud)
```powershell
npx prisma migrate deploy
npx prisma db seed
```
