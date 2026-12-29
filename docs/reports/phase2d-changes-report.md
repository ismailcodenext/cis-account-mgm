# Phase 2D — Changes Report (`CIS Central`, Employee-Only `PF`, and `/projects` Hub)

- **Project:** Community Initiative Society (CIS) Accounts & Staff Management (`accounts.cis-bd.org`)
- **Pre-Change Audit Reference:** `docs/reports/phase2d-cis-central-pf-audit.md`
- **Status:** Implementation Complete — **STOPPED AT DATABASE MIGRATION GATE** (No Prisma migration or seed executed)

---

## 1. Executive Summary

Phase 2D implemented all approved architectural upgrades while adhering strictly to the UI/theme design freeze, root folder structure (no `src/`), TiDB Cloud/MySQL 8 additive-schema safety, and double-entry accounting invariants:

1. **TiDB-Safe Additive Provident Fund Schema:** Added `enum PfTransactionType`, `model ProvidentFundTransaction` (`pf_transactions`), and 4 defaulted columns (`StaffMember.pfEnabled`, `StaffMember.pfRate`, `PayrollItem.pfDeduction`, `PayrollRun.totalPf`) without modifying any existing enum (`AccountSubType` untouched).
2. **Multi-Line Cashbook & Treasury Flow Bug Fix:** Added `resolveTreasuryFlowAmount(...)` across `getWorkspaceCashbookData`, `getGeneralLiveDashboardData`, `getProjectLiveDashboardData`, and `getProjectsDirectoryData` so multi-credit `PV` vouchers (such as 3-line Payroll with Employee PF) deduct **only the exact Treasury GL line amount (`totalNet`)** from Cash/Bank/MFS rather than `voucher.totalAmount` (`totalNet + totalPf`).
3. **Employee-Only Provident Fund (`2020 Provident Fund Payable`) Engine:**
   - Per-staff configurable `%` of Basic Salary (`0–50%`, zero employer matching).
   - Automatic `pfDeduction` computation on `generatePayrollRunAction`, inline Draft editing on `updatePayrollItemAction`, and balanced 3-line `PV` posting on `disbursePayrollRunAction` (`Dr 5020 = totalNet + totalPf`, `Cr Treasury = totalNet`, `Cr 2020 = totalPf`) alongside atomic `CONTRIBUTION` rows in `pf_transactions`.
   - New consolidated `/general/pf` workspace displaying member balances and transaction ledger across all user-authorized workspaces, with Employee PF Settlement/Withdrawal (`recordPfWithdrawalAction`) posting a balanced `PV` (`Dr 2020`, `Cr Treasury`) inside the staff member's own workspace.
   - `voidVoucherAction` updated with `pfTransactions` reverse-link protection so PF/Payroll-linked vouchers cannot be voided from the general voucher register.
4. **`GENERAL` → `CIS Central` UI Rebranding & Flat Sidebar Update:**
   - Preserved `slug: "general"`, `code: "GENERAL"`, and `isGeneral: true` untouched in the database, URLs, and RBAC checks.
   - Presented as **`CIS Central`** across Sidebar, Workspace Switcher (`CIS` badge), Topbar (`CIS CENTRAL`), Floating Quick Actions, and all `/general/*` pages.
   - Added flat 1-click **`PF (Provident Fund)`** (`/general/pf`) directly after `Staff & Payroll` in the `CIS Central` sidebar, and prepended **`All Projects Overview`** (`/projects`) at the top of `Projects >`.
5. **Main Dashboard (`/general`) Restructure & Dedicated `/projects` Hub:**
   - Removed **100% of individual project names/codes** from `/general` (including server props, `GeneralVarianceCard`, `Pending Cheque Alerts`, `Treasury Channel Register`, and `FloatingQuickActions`).
   - Ordered `/general` cleanly with **`CIS Central` Segment (`Salary` + `PF` live spotlight cards) BEFORE the aggregate `Projects` Segment**, which clicks through to the new **`/projects` Directory Hub** hosting `ProjectComparisonChart`, `Project Breakdown Matrix`, and direct workspace quick-launch cards.

---

## 2. Additive Prisma Schema Summary (`prisma/schema.prisma`)

> **TiDB Cloud / MySQL 8 Safety Confirmed:** Zero alterations to existing enums (`AccountSubType` was NOT edited). `2020 Provident Fund Payable (Employee PF)` uses `category: LIABILITY`, `subType: OTHER`, `isSystem: true`.

- **New Enum:**
  - `PfTransactionType`: `CONTRIBUTION`, `WITHDRAWAL`, `ADJUSTMENT`
- **New Model:**
  - `ProvidentFundTransaction` (`@@map("pf_transactions")`): `id`, `projectId` (`onDelete: Restrict`), `staffMemberId` (`onDelete: Restrict`), `payrollRunId?` (`onDelete: SetNull`), `voucherId?` (`onDelete: SetNull`), `type`, `transactionDate` (`@db.Date`), `amount` (`@db.Decimal(15, 2)`), `narration`, `createdById` (`onDelete: Restrict`), `createdAt`, indexed on `(projectId, transactionDate)`, `(staffMemberId, transactionDate)`, `(payrollRunId)`, `(voucherId)`.
- **Additive Columns (with safe defaults for zero-downtime migration):**
  - `StaffMember.pfEnabled` (`Boolean @default(false)`)
  - `StaffMember.pfRate` (`Decimal @default(0) @db.Decimal(5, 2)`)
  - `PayrollItem.pfDeduction` (`Decimal @default(0) @db.Decimal(15, 2)`)
  - `PayrollRun.totalPf` (`Decimal @default(0) @db.Decimal(15, 2)`)
- **Reverse Relations Added:** `Project.pfTransactions`, `User.pfTransactions`, `Voucher.pfTransactions`, `StaffMember.pfTransactions`, `PayrollRun.pfTransactions`.

---

## 3. Complete File Inventory

### Created Files (6)
1. `actions/pf.actions.ts` — `recordPfWithdrawalAction` (RBAC-gated by `staff_payroll.approve` + `accounts.voucher.approve`/`voucher.approve` + workspace access to `staff.projectId`; posts `APPROVED` `PV` in staff member's workspace + `WITHDRAWAL` PF row + `AuditLog` + `safeNotify`).
2. `app/(workspace)/general/pf/page.tsx` — Live `/general/pf` Server Component gated by `requireProjectAccess("general")` + `requireAnyPermission(["staff_payroll.view", "payroll.manage"])`.
3. `app/(workspace)/projects/page.tsx` — Live `/projects` Directory Hub Server Component gated by `requireAuth()` + `requirePermission("dashboard.view")`, RBAC-scoped to `auth.allowedWorkspaces`.
4. `components/accounting/PfWithdrawalModal.tsx` — Anti-overflow PF Settlement/Withdrawal modal scoping Treasury accounts strictly to the selected member's workspace (`member.projectId`).
5. `components/accounting/PfWorkspaceClient.tsx` — Consolidated PF ledger UI with workspace filter, 4-KPI summary strip, Member PF Balances tab, PF Transaction Ledger tab, and mobile card views.
6. `components/dashboard/ProjectsDirectoryClient.tsx` — Dedicated Projects Directory UI hosting portfolio KPIs, `ProjectComparisonChart`, `Project Breakdown Matrix`, and direct workspace quick-launch cards.

### Modified Files (30)
- **Schema, Defaults, Queries, Actions, Types:**
  1. `prisma/schema.prisma`
  2. `lib/accounting-defaults.ts` (added `2020 Provident Fund Payable (Employee PF)` to `buildDefaultAccountHeads` + idempotent `ensureWorkspacePfHead`)
  3. `lib/accounting-reports.ts` (`resolveTreasuryFlowAmount` multi-line `PV`/`RV` fix, `cisCentralSummary`, `cisCentralLiquidityChannels`, `getProjectsDirectoryData`)
  4. `lib/batch2c-queries.ts` (PF fields in `getWorkspaceStaffPayrollData` + new `getConsolidatedPfData`)
  5. `actions/voucher.actions.ts` (`pfTransactions` guard in `voidVoucherAction`)
  6. `actions/payroll.actions.ts` (Employee-Only PF profile fields, Draft PF calc/edit, 3-line `PV` disbursement + `CONTRIBUTION` PF log + `/general/pf` & `/projects` revalidation)
  7. `types/index.ts` (PF & `CisCentralDashboardSummary` types)
- **Staff & Payroll UI (PF Upgrade):**
  8. `components/accounting/StaffFormModal.tsx`
  9. `components/accounting/PayrollRunModal.tsx`
  10. `components/accounting/StaffPayrollWorkspaceClient.tsx`
- **Dashboard Restructure & Navigation/Rebranding:**
  11. `app/(workspace)/general/page.tsx`
  12. `components/dashboard/GeneralVarianceCard.tsx`
  13. `components/dashboard/GeneralDashboardClient.tsx`
  14. `components/dashboard/GeneralExpensesClient.tsx`
  15. `config/navigation.ts`
  16. `components/layout/AppSidebar.tsx`
  17. `components/layout/Topbar.tsx`
  18. `components/layout/FloatingQuickActions.tsx`
- **Consistent `CIS Central` UI Copy Alignment:**
  19. `components/accounting/AdvanceWorkspaceClient.tsx`
  20. `components/accounting/LoanWorkspaceClient.tsx`
  21. `components/accounting/VoucherWorkspaceClient.tsx`
  22. `components/accounting/VoucherFormModal.tsx`
  23. `components/accounting/CashbookWorkspaceClient.tsx`
  24. `components/accounting/LedgerWorkspaceClient.tsx`
  25. `components/accounting/TrialBalanceWorkspaceClient.tsx`
  26. `components/accounting/ChartOfAccountsClient.tsx`
  27. `components/accounting/TreasuryAccountsClient.tsx`
  28. `app/(workspace)/general/advance/page.tsx`
  29. `app/(workspace)/general/cashbook/page.tsx`
  30. `app/(workspace)/general/chart-of-accounts/page.tsx`
  31. `app/(workspace)/general/ledger/page.tsx`
  32. `app/(workspace)/general/loan/page.tsx`
  33. `app/(workspace)/general/staff-payroll/page.tsx`
  34. `app/(workspace)/general/treasury/page.tsx`
  35. `app/(workspace)/general/trial-balance/page.tsx`
  36. `app/(workspace)/general/voucher/page.tsx`

*(Total: 6 created, 36 modified across Phase 2D.)*

---

## 4. Accounting & Security Verification Checklist

| Check | Status | Details |
| --- | --- | --- |
| Multi-line `PV` Cashbook & Treasury Liquidity Fix | **Verified** | `resolveTreasuryFlowAmount` sums exact credit/debit lines matching `treasuryAccount.accountHeadId` across Cashbook, `CIS Central` dashboard, Project dashboard, and `/projects` directory. |
| Balanced 3-Line Payroll `PV` (Employee-Only PF) | **Verified** | When `totalPf > 0`: `Dr 5020 = totalNet + totalPf`, `Cr Treasury = totalNet`, `Cr 2020 = totalPf`. Exact `Dr = Cr` enforced with `Decimal.js`. Zero employer matching. |
| PF Withdrawal Workspace Isolation | **Verified** | `recordPfWithdrawalAction` validates `staff_payroll.approve` + `accounts.voucher.approve`/`voucher.approve`, verifies `requireActionProjectAccessById(auth, staff.projectId)`, validates `amount <= currentBalance`, and posts `PV` inside `staff.projectId` against its own `2020` head & Treasury account. |
| `HR / Admin Officer` Segregation | **Verified** | Can configure staff `pfEnabled`/`pfRate` and edit Draft `pfDeduction`, but CANNOT approve/disburse payroll or record PF withdrawals (strictly server-gated). |
| `voidVoucherAction` Reverse-Link Protection | **Verified** | Blocks direct voiding of any voucher linked to `pfTransactions` (alongside Advances, Loans, and Payroll Runs). |
| Zero Project-Name Leaks on `/general` | **Verified** | Regex audit (`NPF\|DANISH\|DFAT\|Camp 14\|Camp 15\|Rohingya\|chq.projectCode\|projectLabels`) returned **0 hits** across `app/(workspace)/general/page.tsx`, `GeneralDashboardClient.tsx`, and `GeneralVarianceCard.tsx`. `Pending Cheque Alerts` displays generic `CIS Central` / `Project` scope; `CIS Central Treasury Register` renders only `cisCentralLiquidityChannels`. |
| Frozen Files & No `src/` Directory | **Verified** | `Test-Path "src"` = `False`. Zero frozen theme/login/modal/layout files modified. |

---

## 5. Build & Static Validation Results

- **`npx prisma validate`:** Exit `0` (`The schema at prisma\schema.prisma is valid 🚀`)
- **`npx prisma generate`:** Updated `node_modules/.prisma/client/index.d.ts` cleanly with `ProvidentFundTransaction` and `pfDeduction`. The final Windows `.dll.node` rename hit `EPERM` because the local `npm run dev` process locks `query_engine-windows.dll.node` — running `npx prisma generate` after stopping `npm run dev` below completes cleanly.
- **`npx tsc --noEmit`:** Exit `0` (0 errors)
- **`npm run lint`:** Exit `0` (`✔ No ESLint warnings or errors`)

---

## 6. Database Migration Gate — Exact PowerShell Commands

> **STOPPED BEFORE MIGRATION:** Run these commands after stopping your running `npm run dev` terminal (`Ctrl + C`) so Windows releases the Prisma query engine DLL lock.

### A. Local MySQL Development (`localhost:3306`)

```powershell
# 1. Stop any running `npm run dev` server first (Ctrl + C), then run:
npx prisma migrate dev --name phase2d_provident_fund

# 2. Regenerate Prisma Client cleanly (with dev server stopped):
npx prisma generate

# 3. Restart the dev server:
npm run dev
```

*(Note: No `prisma db seed` re-run is strictly required — `ensureWorkspacePfHead` automatically provisions `2020 Provident Fund Payable (Employee PF)` inside every existing workspace on first Payroll/PF disbursement, and new projects receive it automatically via `buildDefaultAccountHeads`.)*

### B. Production / TiDB Cloud Deployment

Once `prisma/migrations/<timestamp>_phase2d_provident_fund/migration.sql` is generated locally and committed:

```powershell
# Point DATABASE_URL to your TiDB Cloud production database, then deploy:
npx prisma migrate deploy
```
