# Phase 2 (Batch 2C) — Strictly Read-Only Pre-Change Audit Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management System (`accounts.cis-bd.org`)  
**Audit Scope:** Batch 2C — `GENERAL` Advance Management (`/general/advance`), `GENERAL` Institutional/Bank Loan Management (`/general/loan`), Multi-Workspace Staff & Payroll Engine (`/general/staff-payroll` & `/projects/[projectSlug]/staff-payroll`), and Final Retirement of Legacy Dummy Data  
**Mode:** Strictly Read-Only Inspection (Zero source, config, CSS, or Prisma schema files modified)

---

## 1. Executive Summary

- **Schema Migration Readiness:** **0 new Prisma migrations required.** All 7 Batch 2C tables (`advance_records`, `advance_adjustments`, `loan_records`, `loan_repayments`, `staff_members`, `payroll_runs`, `payroll_items`), 3 enums (`AdvanceStatus`, `LoanStatus`, `PayrollStatus`), foreign keys, and composite indexes were finalized and migrated in Batch 2A (`prisma/migrations/20261225034709_phase2_accounting_core/migration.sql`, lines 139–350).
- **Double-Entry Integration Readiness:** Starter `GENERAL` system account heads `1100` (`ADVANCE_RECEIVABLE`), `2010` (`BANK_LOAN`), and `5020` (`PAYROLL_EXPENSE` across all workspaces) already exist via `lib/accounting-defaults.ts`. One gap to handle cleanly: there is no dedicated `5030 Loan Interest & Finance Charges` seeded head yet (repayments with `interestPaid > 0` should allow picking any active `GENERAL` `EXPENSE` head, defaulting to a `5030` interest head if present or `5010 Head Office Administrative Expenses`).
- **Critical Safeguards Found During Audit:**
  1. **`voidVoucherAction` Drift Risk (`actions/voucher.actions.ts:1270-1350`):** Generic voucher voiding currently does not check reverse links to `AdvanceRecord`, `AdvanceAdjustment`, `LoanRecord`, `LoanRepayment`, or `PayrollRun`. Blocking direct voiding of module-linked vouchers from `/voucher` is mandatory to keep sub-ledgers and general ledgers 100% reconciled.
  2. **Payroll RBAC Trap (`prisma/seed.ts:244-253`):** `HR / Admin Officer` holds `payroll.manage` but intentionally lacks `staff_payroll.approve` and all `voucher.*` permissions. Payroll approval (`DRAFT -> APPROVED`) and disbursement (`APPROVED -> PAID` + `PV` posting) must strictly gate on `staff_payroll.approve` (and `accounts.voucher.approve` for disbursement), NEVER `payroll.manage`.
  3. **Global `StaffMember.employeeCode` Uniqueness (`prisma/schema.prisma:515`):** `employeeCode` is globally `@unique` across all workspaces, not scoped per project. Server Actions must check global uniqueness and encourage workspace-prefixed codes (e.g., `GEN-001`, `NPF-001`, `C14-001`).
  4. **`GENERAL` Loan/Advance Visibility on `/general` (`lib/accounting-reports.ts:1169-1210`):** `GeneralDashboardClient` currently sums `bankLoanLiability` across `nonGeneralProjects` only, while Loans & Advances live strictly in `GENERAL`. We should ensure zero double-counting while optionally surfacing `GENERAL` loan liability & advance receivable balances from live `AccountHead` (`2010`/`1100`) ledgers.
- **100% Legacy Dummy-Data Retirement Confirmed:** After Batch 2C wires the 4 remaining routes, `lib/dummy-data.ts`, `components/dashboard/ProjectModuleViews.tsx`, and `components/accounting/ModulePlaceholderShell.tsx` will have **zero remaining imports anywhere in the repository** and can be safely deleted.

---

## 2. Schema & Accounting Linkage Verification (`prisma/schema.prisma`)

All tables verified against `prisma/schema.prisma` (lines 436–566) and `prisma/migrations/20261225034709_phase2_accounting_core/migration.sql` (lines 139–350):

| Model (`@@map`) | Key Columns & Constraints | Voucher FK Relation (`onDelete`) | Notes & Required Server Action Rules |
| --- | --- | --- | --- |
| `AdvanceRecord` (`advance_records`, L436–455) | `projectId` (`Restrict`), `advanceDate`, `accountTitle` (`VarChar(160)`), `purpose` (`VarChar(300)`), `amount` (`Decimal(15,2)`), `adjustedAmount` (`Decimal(15,2)` default `0`), `status` (`PENDING\|PARTIAL\|SETTLED`), `createdById` (`Restrict`) | `disbursementVoucherId String?` → `Voucher` (`SetNull`) | Strictly enforce `workspace.isGeneral === true`. `balance = amount - adjustedAmount` computed via `Decimal.js`. Auto-transition `status`: `adjusted === 0 -> PENDING`, `0 < adjusted < amount -> PARTIAL`, `adjusted === amount -> SETTLED`. Reject adjustment if `adjustmentAmount > remainingBalance`. |
| `AdvanceAdjustment` (`advance_adjustments`, L457–472) | `advanceId` (`Cascade`), `adjustmentDate`, `amount` (`Decimal(15,2)`), `remarks` (`VarChar(255)?`) | `voucherId String?` → `Voucher` (`SetNull`) | No separate `settlementMode` enum column; settlement type is deterministically derived from linked `voucher.mode` (`JV` = Expense Bill Adjustment, `RV` = Cash/Bank/MFS Refund) plus `remarks`. |
| `LoanRecord` (`loan_records`, L474–494) | `projectId` (`Restrict`), `loanDate`, `lenderTitle` (`VarChar(160)`), `loanAccountNo` (`VarChar(64)?`), `principalAmount`, `interestAmount` (`default 0`), `interestRate` (`Decimal(5,2)?`), `monthlyInstallment` (`default 0`), `totalPaid` (`default 0`), `status` (`ACTIVE\|PAID`), `createdById` (`Restrict`) | `receiptVoucherId String?` → `Voucher` (`SetNull`) | Strictly enforce `workspace.isGeneral === true`. Strictly Liability (`2010`) — NEVER posted to any `INCOME` head. Validate `principalAmount > 0`, `interestAmount >= 0`, `monthlyInstallment >= 0`. |
| `LoanRepayment` (`loan_repayments`, L496–510) | `loanId` (`Cascade`), `repaymentDate`, `principalPaid`, `interestPaid` (`default 0`), `totalPaid`, `remarks` (`VarChar(255)?`) | `voucherId String?` → `Voucher` (`SetNull`) | Always compute `totalPaid = principalPaid + interestPaid` server-side via `Decimal.js` (never trust client sum). Require `totalPaid > 0` and `principalPaid <= remainingPrincipal`. |
| `StaffMember` (`staff_members`, L512–532) | `projectId` (`Restrict`), **`employeeCode` (`@unique`, `VarChar(32)`)**, `fullName`, `designation`, `phone?`, `basicSalary`, `allowances`, `defaultDeduction`, `paymentChannel` (`PaymentChannel`), `bankOrMfsAccount?`, `joiningDate`, `isActive` | None (referenced by `PayrollItem.staffId` with `Restrict`) | Available in **both `GENERAL` and all Projects**. Restrict Zod `paymentChannel` to `"CASH" \| "BANK" \| "MFS"` (exclude `"NON_CASH"`). Cannot hard-delete staff with `PayrollItem` rows — toggle `isActive` instead. Check global uniqueness of `employeeCode` cleanly before insert/update. |
| `PayrollRun` (`payroll_runs`, L534–555) | `projectId` (`Restrict`), `payrollMonth` (`VarChar(7)`, `YYYY-MM`), **`@@unique([projectId, payrollMonth])`**, `totalGross`, `totalDeductions`, `totalNet`, `status` (`DRAFT\|APPROVED\|PAID`), `createdById` (`Restrict`), `approvedById` (`SetNull`) | `voucherId String?` → `Voucher` (`SetNull`) | One payroll run per workspace per month (`YYYY-MM`). Recompute `totalGross`, `totalDeductions`, `totalNet` strictly via `Decimal.js` whenever `DRAFT` items are created/edited/removed. Only `DRAFT` runs may be edited or deleted. |
| `PayrollItem` (`payroll_items`, L557–566) | `payrollRunId` (`Cascade`), `staffId` (`Restrict`), `basicSalary`, `allowances`, `deductions`, `netPayable`, `paymentRef?` | Indirect via `PayrollRun.voucherId` | No composite unique constraint `(payrollRunId, staffId)` in schema — Server Actions must prevent duplicate `staffId` within a run and enforce `netPayable = basicSalary + allowances - deductions >= 0`. |

**Verdict:** **Zero schema migrations needed.** Every column, index, and foreign key required for Batch 2C is already live in MySQL/TiDB.

---

## 3. Double-Entry Voucher Integration, Loan Math & Void Safety

### 3.1 DRY Shared Transactional Voucher Helper (`lib/voucher-engine.ts`)
Currently `buildVoucherPrefix` (`actions/voucher.actions.ts:154`) and `computeNextVoucherNo` (`actions/voucher.actions.ts:169`) + the TiDB-safe `P2002` retry loop (`actions/voucher.actions.ts:436-520`) reside inside `"use server"` `actions/voucher.actions.ts`. Extracting a pure server helper module **`lib/voucher-engine.ts`** (`createPostedSystemVoucher` + `buildVoucherPrefix` + `computeNextVoucherNo` + `assertBalancedLines`) ensures:
- Consistent sequential voucher numbering (`GEN-PV-2026-0001`, `GEN-RV-2026-0001`, `GEN-JV-2026-0001`, `NPF-PV-2026-0001`) with `P2002` retry up to 5 attempts.
- Strict `Decimal.js` `Sum(Dr) === Sum(Cr) > 0` verification inside the same `prisma.$transaction`.
- Full optional `ChequeRecord` (auto-created with status `PENDING_ENCASHMENT` when posted as `APPROVED` via `BANK` with `chequeNo`) and `mfsProvider` / `mfsTrxId` capture for `MFS`.
- Immediate visibility across Cashbook, General Ledger, Trial Balance, and Dashboards.

### 3.2 Exact Double-Entry Posting Matrix

| Operation | Mode | Debit Line(s) (`Dr`) | Credit Line(s) (`Cr`) | Cashbook / Dashboard Impact |
| --- | --- | --- | --- | --- |
| **Advance Issue** (`/general/advance`) | `PV` | `1100 Staff & Vendor Advance Receivable` (`ASSET`) = `amount` | Selected `GENERAL` Treasury Head (`1010`/`1020`/`1030`) = `amount` | Reduces `GENERAL` Cash/Bank/MFS; Asset shifts to Advance Receivable (`0` Income/Expense impact). |
| **Advance Adjustment — Expense Settlement** | `JV` (`NON_CASH`) | Selected `GENERAL` `EXPENSE` Head (e.g., `5010` or custom admin head) = `adjAmount` | `1100 Staff & Vendor Advance Receivable` = `adjAmount` | Recognizes real `GENERAL` Admin Expense (flows into `/general/expenses` & `General Variance`); clears Advance Receivable. |
| **Advance Adjustment — Unspent Cash/Bank/MFS Refund** | `RV` | Selected `GENERAL` Treasury Head (`1010`/`1020`/`1030`) = `refundAmount` | `1100 Staff & Vendor Advance Receivable` = `refundAmount` | Restores `GENERAL` Cash/Bank/MFS in Cashbook; clears Advance Receivable (`0` Income impact). |
| **Bank / Institutional Loan Drawdown** (`/general/loan`) | `RV` | Selected `GENERAL` Treasury Head (`1010`/`1020`/`1030`) = `principalAmount` | `2010 Bank & Institutional Loan Payable` (`LIABILITY` / `BANK_LOAN`) = `principalAmount` | Increases `GENERAL` Cash/Bank liquidity and Liability `2010`; **STRICTLY EXCLUDED from `Total Income` and `General Variance`**. |
| **Loan Installment Repayment** | `PV` | `2010 Bank & Institutional Loan Payable` = `principalPaid` *(if > 0)*<br>+ Selected `GENERAL` `EXPENSE` Head (Interest / Admin Expense) = `interestPaid` *(if > 0)* | Selected `GENERAL` Treasury Head = `principalPaid + interestPaid` (`totalPaid`) | Reduces `GENERAL` Cash/Bank/MFS; reduces Liability `2010` by `principalPaid`; posts `interestPaid` to Expense (reflected in `General Variance`). |
| **Monthly Payroll Disbursement** (`/general/staff-payroll` & `/projects/[slug]/staff-payroll`) | `PV` | Workspace `5020 Staff Salary & Allowances` (`EXPENSE` / `PAYROLL_EXPENSE`) = `totalNet` *(or if gross + deduction heads are ever split later, net salary disbursement = `totalNet`)* | Selected Workspace Treasury Head (`1010`/`1020`/`1030`) = `totalNet` | Reduces workspace Cash/Bank/MFS; increases workspace Expenditure (and `GENERAL` Admin Expenses if in `GENERAL`, or Project Expenditure if in a Project). |

### 3.3 Loan Interest & Outstanding Formula Analysis
Inspecting `LoanRecord` (`principalAmount`, `interestAmount`, `interestRate`, `monthlyInstallment`, `totalPaid`, `status`) and `LoanRepayment` (`principalPaid`, `interestPaid`, `totalPaid`):
- **Balance Sheet Liability (Account Head `2010`):** Always equals `principalAmount - Sum(repayments.principalPaid)`. Future scheduled interest is NOT a balance-sheet liability until paid/incurred.
- **Loan Register Schedule (`Outstanding` Column):**
  - **Recommended Formula (Total Scheduled Payable):**
    - `totalPayable = principalAmount + interestAmount`
    - `outstanding = max(0, totalPayable - totalPaid)` (where `totalPaid = Sum(repayments.totalPaid)` synced atomically to `LoanRecord.totalPaid`)
    - `principalRemaining = max(0, principalAmount - Sum(repayments.principalPaid))` (also displayed in the Loan Detail modal so accountants can reconcile directly with Ledger `2010`).
    - Auto-transition `status`: `ACTIVE -> PAID` when `outstanding.lte(0)` (or optionally allow marking `PAID` on early principal payoff when `principalRemaining.eq(0)` with user confirmation if remaining scheduled interest is waived).
  - **Overpayment Validation:** Block `principalPaid > principalRemaining`, and if `interestAmount > 0`, warn/cap or allow actual bank interest above estimate while clamping displayed `outstanding` at `0.00` (never negative).

### 3.4 Void / Reversal Safety Analysis (`actions/voucher.actions.ts`)
- **Current Risk (`actions/voucher.actions.ts:1270-1350`):** `voidVoucherAction` sets `voucher.status = "VOID"` without inspecting the 5 Batch 2C reverse relations (`advanceDisbursements`, `advanceAdjustments`, `loanReceipts`, `loanRepayments`, `payrollRuns`). Voiding one of these vouchers from `/voucher` would leave `AdvanceRecord`, `LoanRecord`, or `PayrollRun` out of sync with the General Ledger!
- **Required Guard in `voidVoucherAction`:** Query `_count` for those 5 relations before voiding. If any count `> 0`, return a clear error blocking direct voiding from the generic Voucher screen (`"This voucher is linked to an Advance, Loan, or Payroll record and cannot be voided directly from the Voucher Register."`), keeping sub-ledgers and GL permanently reconciled. (Likewise, `deleteDraftVoucherAction` only operates on `DRAFT`/`REJECTED` vouchers, and module-generated vouchers are posted cleanly as `APPROVED` upon authorized execution.)

### 3.5 `GENERAL` Dashboard Sync (`lib/accounting-reports.ts:1070-1240`)
- Because all Batch 2C vouchers post through standard `Voucher` + `VoucherLine` rows with `status: "APPROVED"`, `/general`, `/general/expenses`, `/projects/[projectSlug]`, Cashbook, Ledger, and Trial Balance automatically reflect:
  - Payroll disbursements (`5020`) in Project Expenditure / `GENERAL` Admin Expenses
  - Advance expense adjustments (`JV`) in `GENERAL` Admin Expenses
  - Loan interest payments (`PV`) in `GENERAL` Admin Expenses
  - Loan principal receipts (`RV`) and repayments (`PV`) strictly in `Bank`/`Cash` liquidity and `2010` Liability (zero effect on `Total Income`!).
- **No Double-Counting:** Never sum `LoanRecord` or `AdvanceRecord` on top of `AccountHead` ledger balances.
- **Note on `GENERAL` Loan Liability:** Currently `GeneralDashboardClient` shows per-project `Bank Loan` in the Project Breakdown Matrix (which excludes `GENERAL`). Since Institutional Loans are `GENERAL`-exclusive, `getGeneralLiveDashboardData` already computes `projectAgg.get(generalProject.id).bankLoanLiability` on `lib/accounting-reports.ts:1126` (unused on the `GENERAL` card right now); if desired in Batch 2C, we can pass `generalLoanLiability` cleanly into the `Consolidated Project Total` loan footer or keep `/general/loan` as the dedicated KPI home while leaving `/general` untouched.

---

## 4. Permission Matrix Across All 5 Seeded Roles

Audited from `config/permissions.ts` and `prisma/seed.ts` (lines 154–335):

| Role (`slug`) | Assigned Workspaces (`seed.ts`) | Advance (`/general/advance`) | Loan (`/general/loan`) | Staff & Payroll (`/general` & `/projects/[slug]`) |
| --- | --- | --- | --- | --- |
| **Admin** (`admin`) | All (`hasAllProjectsAccess: true`) | View, Create/Disburse, Adjust (`advance.*`, `accounts.advance.manage`) | View, Create/Drawdown, Repay (`loan.*`, `accounts.loan.manage`) | View, Manage Staff, Create/Edit `DRAFT`, Approve (`selfApproved` allowed w/ audit), Disburse `PV` |
| **Accounts Manager** (`accounts-manager`) | `GENERAL` + all 5 projects | View, Disburse, Adjust (`advance.view`, `advance.approve`, `accounts.advance.manage`) | View, Drawdown, Repay (`loan.view`, `loan.approve`, `accounts.loan.manage`) | View, Manage Staff, Create/Edit `DRAFT`, Approve (Maker-Checker enforced), Disburse `PV` |
| **Project Accountant** (`project-accountant`) | `NPF` only | **403 Forbidden** (no `GENERAL` access; `/projects/npf/advance` returns 403) | **403 Forbidden** (no `GENERAL` access; `/projects/npf/loan` returns 403) | In `NPF`: View, Manage Staff, Create/Edit `DRAFT` (`staff_payroll.view/create/edit`). **Cannot Approve or Disburse `PV`**. |
| **HR / Admin Officer** (`hr-admin-officer`) | `GENERAL`, `NPF` | Has `advance.view`, `advance.create` — **NO** `advance.approve`, `accounts.advance.manage`, or `voucher.*` | **403 Forbidden** (no `loan.*` permissions) | In `GENERAL` & `NPF`: View, Manage Staff, Create/Edit `DRAFT` (`staff_payroll.view/create/edit`, `payroll.manage`). **MUST NOT Approve or Disburse `PV`** (no `staff_payroll.approve` or `accounts.voucher.approve`). |
| **External Auditor** (`external-auditor`) | `GENERAL` + all 5 projects | Read-Only (`advance.view`) | Read-Only (`loan.view`) | Read-Only (`staff_payroll.view`) |

### Exact RBAC Guard Keys for Batch 2C Server Actions & Pages

| Capability | Required Permission Check (`requireAnyPermission` / `requireActionAnyPermission`) | Allowed Seeded Roles |
| --- | --- | --- |
| View `/general/advance` | `["advance.view", "accounts.advance.manage"]` + `requireProjectAccess("general")` | Admin, Accounts Mgr, HR/Admin Officer, External Auditor |
| Issue / Adjust Advance (posts `PV`/`JV`/`RV`) | `["accounts.advance.manage", "advance.approve"]` + `workspace.isGeneral` | Admin, Accounts Manager *(blocks HR/Admin Officer from posting treasury vouchers without checker rights)* |
| View `/general/loan` | `["loan.view", "accounts.loan.manage"]` + `requireProjectAccess("general")` | Admin, Accounts Mgr, External Auditor |
| Record Loan Drawdown / Repayment (posts `RV`/`PV`) | `["accounts.loan.manage", "loan.approve"]` + `workspace.isGeneral` | Admin, Accounts Manager |
| View Staff & Payroll (`GENERAL` or Project) | `["staff_payroll.view", "payroll.manage"]` + `requireProjectAccess(slug)` | All 5 roles (within assigned workspaces) |
| Staff CRUD + Generate/Edit/Delete `DRAFT` Payroll Run | `["staff_payroll.create", "staff_payroll.edit", "payroll.manage"]` + workspace check | Admin, Accounts Mgr, Project Accountant (assigned), HR/Admin Officer (assigned) |
| Approve `DRAFT -> APPROVED` Payroll Run | Strictly `["staff_payroll.approve"]` + Maker-Checker (`createdById !== auth.user.id` unless `admin`) | Admin, Accounts Manager |
| Disburse `APPROVED -> PAID` Payroll Run (posts `PV`) | Strictly `["staff_payroll.approve"]` **AND** `hasAnyPermission(auth, ["accounts.voucher.approve", "voucher.approve"])` | Admin, Accounts Manager |

---

## 5. Remaining Dummy-Data & Legacy Component Sweep

Exhaustive repo-wide scan (`*.ts`, `*.tsx` excluding `node_modules`, `.next`, `docs/reports`):

| Legacy File | Current Importers | Batch 2C Disposition |
| --- | --- | --- |
| `lib/dummy-data.ts` | 1. `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx:2`<br>2. `components/dashboard/ProjectModuleViews.tsx:34` | **SAFE TO DELETE** once `/projects/[projectSlug]/staff-payroll` moves to live Prisma data. Zero other references exist anywhere. |
| `components/dashboard/ProjectModuleViews.tsx` | 1. `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx:3` (`StaffPayrollModuleView`) | **SAFE TO DELETE** once `/projects/[projectSlug]/staff-payroll` uses `StaffPayrollWorkspaceClient`. |
| `components/accounting/ModulePlaceholderShell.tsx` | 1. `app/(workspace)/general/advance/page.tsx:4`<br>2. `app/(workspace)/general/loan/page.tsx:4`<br>3. `app/(workspace)/general/staff-payroll/page.tsx:4` | **SAFE TO DELETE** once all 3 `GENERAL` routes are wired to live Batch 2C workspaces. |

*Note on `projects/[projectSlug]/advance/page.tsx` and `projects/[projectSlug]/loan/page.tsx`:* Both already enforce `GENERAL`-exclusive governance (redirecting authorized `GENERAL` users to `/general/advance` or `/general/loan`, and returning HTTP `403 Forbidden` for project-only users) — keep both unchanged!

---

## 6. Responsive UI & Overflow-Prevention Contract

- **Frozen Files (ZERO edits allowed):** `app/globals.css`, `app/layout.tsx`, `prisma/schema.prisma`, `app/(auth)/login/**`, `components/auth/**`, `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`, `components/layout/*`, `components/shared/CisBrandMark.tsx`, `components/shared/StatusBadge.tsx` (already includes `Pending`, `Partial`, `Settled`, `Active`, `Paid`, `Draft`, `Approved`, `Cash`, `Bank`, `MFS`, `Liability Only`).
- **Select & Modal Anti-Overflow Rule (learned from `Camp 14 Rohingya` fix):**
  - Every modal form wrapper and `DialogBody` uses `min-w-0 overflow-x-hidden`.
  - Every CSS Grid/Flex cell uses `min-w-0 w-full`.
  - Every `<SelectTrigger>` applies `w-full min-w-0 max-w-full gap-2 overflow-hidden [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0`, paired with `<SelectContent className="max-w-[min(calc(100vw-2rem),36rem)]">` and `<SelectItem className="whitespace-normal break-words leading-snug">`.
- **Mobile Zero-Scroll Standard (`375px`):** All 3 modules (`Advance`, `Loan`, `Staff & Payroll`) use `DataTable` with custom glassmorphic `renderMobileCard` and `mobileFooter` summaries.

---

## 7. Proposed File-by-File Execution Plan for Batch 2C

### Create (12 Files)
1. `lib/voucher-engine.ts` — Shared transactional voucher generator (`buildVoucherPrefix`, `computeNextVoucherNo`, `createPostedSystemVoucher` with `P2002` retry, `Decimal.js` balance validation, optional `ChequeRecord` & MFS refs, and atomic `logAuditEvent`).
2. `lib/batch2c-queries.ts` — Server-side Prisma + `Decimal.js` loaders: `getGeneralAdvancesData`, `getGeneralLoansData`, `getWorkspaceStaffPayrollData`.
3. `actions/advance.actions.ts` — Zod-validated Server Actions: `createAdvanceAction` (creates `AdvanceRecord` + atomic `APPROVED` `PV` voucher), `recordAdvanceAdjustmentAction` (creates `AdvanceAdjustment` + atomic `APPROVED` `JV` or `RV` voucher + recalculates `adjustedAmount` & `status`).
4. `actions/loan.actions.ts` — Zod-validated Server Actions: `createLoanAction` (creates `LoanRecord` + atomic `APPROVED` `RV` voucher crediting `2010 BANK_LOAN`), `recordLoanRepaymentAction` (creates `LoanRepayment` + atomic `APPROVED` `PV` voucher debiting `2010` + Interest Expense head + updates `totalPaid` & `status`).
5. `actions/payroll.actions.ts` — Zod-validated Server Actions: `createStaffMemberAction`, `updateStaffMemberAction`, `toggleStaffMemberStatusAction`, `generatePayrollRunAction`, `updatePayrollItemAction`, `deleteDraftPayrollRunAction`, `approvePayrollRunAction` (Maker-Checker), `disbursePayrollRunAction` (posts `APPROVED` `PV` voucher debiting `5020 PAYROLL_EXPENSE` and marks run `PAID`).
6. `components/accounting/AdvanceWorkspaceClient.tsx` — `GENERAL` Advance register (`Date`, `A/C Title`, `Purpose`, `Amount`, `Adjusted`, `Balance`, `Status`), KPI strip, status filter, mobile cards.
7. `components/accounting/AdvanceModals.tsx` — Issue Advance modal (`PV` channel/treasury/cheque/MFS) + Adjust Advance modal (`JV` Expense Settlement vs `RV` Cash/Bank/MFS Refund) + Advance History Detail modal.
8. `components/accounting/LoanWorkspaceClient.tsx` — `GENERAL` Bank/Institutional Loan register (`Date`, `A/C Title`, `Loan Amount`, `Interest`, `Monthly Installment`, `Outstanding`, `Status`), Liability-Only badge/KPI strip, mobile cards.
9. `components/accounting/LoanModals.tsx` — Record Institutional Loan Drawdown modal (`RV`) + Record Installment Repayment modal (`PV` Principal + Interest split) + Repayment Schedule/History Detail modal.
10. `components/accounting/StaffPayrollWorkspaceClient.tsx` — Reusable `GENERAL` & Project two-tab workspace (**Staff Directory** + **Monthly Payroll Runs**) with KPI strip, active/inactive filters, and zero-scroll mobile cards.
11. `components/accounting/StaffFormModal.tsx` — Create / Edit Staff Member modal (`employeeCode`, `fullName`, `designation`, `phone`, `basicSalary`, `allowances`, `defaultDeduction`, `paymentChannel`, `bankOrMfsAccount`, `joiningDate`, `isActive`).
12. `components/accounting/PayrollRunModal.tsx` — Generate Monthly Run (`YYYY-MM`) + Detail/Edit `DRAFT` Items (live `Decimal.js` `netPayable` & run totals) + Maker-Checker Approve + Disburse (`PV` channel/treasury/cheque/MFS) modal.

### Modify (7 Files)
1. `types/index.ts` — Add serialized DTO types for Advances, Adjustments, Loans, Repayments, Staff Members, Payroll Runs, and Payroll Items.
2. `actions/voucher.actions.ts` — Reuse `buildVoucherPrefix` & `computeNextVoucherNo` from `lib/voucher-engine.ts`, and add linked-module protection in `voidVoucherAction` so Advance/Loan/Payroll vouchers cannot be voided out-of-band.
3. `lib/accounting-defaults.ts` — (Optional/Idempotent) Add starter head `5030` `"Bank Loan Interest & Finance Charges"` (`EXPENSE` / `ADMIN_EXPENSE`) for `GENERAL`, OR resolve dynamically without requiring re-seed (see Decision #2 below).
4. `app/(workspace)/general/advance/page.tsx` — Wire to live `getGeneralAdvancesData` + `AdvanceWorkspaceClient`.
5. `app/(workspace)/general/loan/page.tsx` — Wire to live `getGeneralLoansData` + `LoanWorkspaceClient`.
6. `app/(workspace)/general/staff-payroll/page.tsx` — Wire to live `getWorkspaceStaffPayrollData` + `StaffPayrollWorkspaceClient`.
7. `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx` — Wire to live `getWorkspaceStaffPayrollData` + `StaffPayrollWorkspaceClient` (replacing last dummy-data usage).

### Delete (3 Legacy Files)
1. `lib/dummy-data.ts`
2. `components/dashboard/ProjectModuleViews.tsx`
3. `components/accounting/ModulePlaceholderShell.tsx`

---

## 8. Concise Pre-Coding Decisions for Approval

Please confirm these **5 decisions** before Batch 2C implementation begins:

1. **Auto-Linked Voucher Status (Recommended: Immediate `APPROVED` Posting):**
   - Should Advance Disbursement (`PV`), Advance Adjustment (`JV`/`RV`), Loan Drawdown (`RV`), Loan Repayment (`PV`), and Payroll Disbursement (`PV` after Maker-Checker Payroll Approval) post their linked vouchers directly as `APPROVED` inside the same transaction so sub-ledgers and GL/Cashbook/Trial Balance are always 100% synchronized?
2. **Loan `Outstanding` Formula & Interest Expense Head (Recommended: Schedule Payable + Optional `5030` Auto-Head):**
   - Confirm **`Outstanding = max(0, (principalAmount + interestAmount) - totalPaid)`** on the `/general/loan` table (while also displaying exact `Principal Remaining` matching GL `2010` inside the Loan Detail modal), and auto-resolving/upserting `5030 Bank Loan Interest & Finance Charges` (`EXPENSE`/`ADMIN_EXPENSE`) in `GENERAL` on first interest repayment (while allowing user override to any active `GENERAL` `EXPENSE` head).
3. **Direct Voucher Void Protection (Recommended: Block Out-of-Band Voiding):**
   - Confirm blocking direct voiding of Advance/Loan/Payroll-linked vouchers inside `voidVoucherAction` so sub-ledger balances (`AdvanceRecord.adjustedAmount`, `LoanRecord.totalPaid`, `PayrollRun.status`) can never drift from the General Ledger.
4. **Payroll & Advance RBAC Split for `HR / Admin Officer` (Recommended: Strict Segregation):**
   - Confirm that `HR / Admin Officer` can manage Staff Directory and create/edit `DRAFT` Payroll Runs in assigned workspaces (`GENERAL`, `NPF`), while ONLY roles with `staff_payroll.approve` (`Admin`, `Accounts Manager`) can **Approve** and **Disburse (`PV`)** payroll runs (with Maker-Checker: non-admin cannot approve their own run).
   - Confirm that on `/general/advance`, only roles with `accounts.advance.manage` or `advance.approve` (`Admin`, `Accounts Manager`) can disburse cash/bank advances and post adjustments (keeping `HR / Admin Officer` read-only on `/general/advance` since HR has no voucher posting permissions).
5. **Final Legacy Cleanup & `GENERAL` Dashboard Loan Display:**
   - Confirm safely deleting `lib/dummy-data.ts`, `components/dashboard/ProjectModuleViews.tsx`, and `components/accounting/ModulePlaceholderShell.tsx` once all 4 routes are wired live.
   - Confirm whether `/general` dashboard layout should stay untouched (Loans & Advances visible on `/general/loan` and `/general/advance`, with Cashbook/Expenses/Variance already updating live) OR whether `GENERAL`'s `2010` Loan Liability should also be included in the consolidated loan total row on `/general`.
