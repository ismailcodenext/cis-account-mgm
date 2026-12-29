# Phase 2 (Batch 2C — Final Phase 2 Delivery) — Implementation Changes Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management System (`accounts.cis-bd.org`)  
**Batch:** Phase 2 — Batch 2C (`GENERAL` Advance Management, `GENERAL` Institutional/Bank Loan Liability Management, Multi-Workspace Staff & Payroll Engine, and Complete Legacy Dummy-Data Retirement)  
**Audit Reference:** [phase2c-audit.md](file:///d:/Running%20Works/04.%20Clients%20Back-end%20Projects%20-%202025/MERN/CIS%20Accounting%20Software/cis-account-mgm/docs/reports/phase2c-audit.md)

---

## 1. Guardrails & Verification Summary

| Guardrail | Verification Result |
| --- | --- |
| **Schema Migrations** | **0 new migrations.** `prisma/schema.prisma` untouched (`LastWriteTime: 12/25/2026 3:56:20 AM`); all 7 tables and 3 enums were finalized in Batch 2A migration `20261225034709_phase2_accounting_core`. |
| **Frozen Design / Theme / Layout Files** | **0 Batch 2C edits** to `app/globals.css`, `app/layout.tsx`, `app/(auth)/login/**`, `components/auth/**`, `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`, `components/layout/*`, `components/shared/CisBrandMark.tsx`, `components/shared/StatusBadge.tsx`, and `components/dashboard/GeneralDashboardClient.tsx`. |
| **Root Directory Compliance** | `Test-Path "src"` = `False`. Zero `src/` folder. |
| **Legacy Retirement Verification** | **3 legacy files permanently deleted** (`lib/dummy-data.ts`, `components/dashboard/ProjectModuleViews.tsx`, `components/accounting/ModulePlaceholderShell.tsx`). Repo-wide scan across `app/`, `actions/`, `components/`, `lib/`, `config/` confirmed **0 remaining references**. |
| **TypeScript Strict Check** | `npx tsc --noEmit` → **Exit 0** (`0` errors; `0` occurrences of `any`, `@ts-ignore`, `@ts-nocheck`). |
| **ESLint Check** | `npm run lint` → **Exit 0** (`✔ No ESLint warnings or errors`). |
| **Modal & Select Anti-Overflow** | All Batch 2C modals apply `min-w-0 overflow-x-hidden`, `min-w-0 w-full` grid cells, and truncated `<SelectTrigger>` + wrapped `<SelectContent>`/`<SelectItem>` so long workspace/treasury names (e.g., `CAMP-14-ROHINGYA-*`) never trigger horizontal modal scrollbars. |

---

## 2. Verification of Locked Accounting & RBAC Controls

1. **Immediate Atomic `APPROVED` Voucher Posting (`lib/voucher-engine.ts`):**
   - `runWithVoucherNumberRetry` + `createPostedSystemVoucher` wrap module creation and voucher creation inside ONE `prisma.$transaction`, retrying up to 5 times strictly on `vouchers.voucherNo` `P2002` collisions, validating `Sum(Debit) === Sum(Credit) > 0` via `Decimal.js`, creating `ChequeRecord` (`PENDING_ENCASHMENT`) for bank cheques, and writing atomic `AuditLog` entries.
   - **GENERAL Advance:** Issue (`PV`: `Dr 1100 ADVANCE_RECEIVABLE`, `Cr Treasury`), Expense Settlement (`JV`: `Dr selected GENERAL EXPENSE head`, `Cr 1100`), Unspent Refund (`RV`: `Dr Treasury`, `Cr 1100`). Over-adjustment beyond remaining balance is blocked server-side inside the transaction.
   - **GENERAL Institutional / Bank Loan (Strictly Liability Only):** Drawdown (`RV`: `Dr Treasury`, `Cr 2010 BANK_LOAN` `LIABILITY` — strictly verified `category: "LIABILITY"`, NEVER `INCOME`), Repayment (`PV`: `Dr 2010 BANK_LOAN` for `principalPaid` + `Dr 5030 Bank Loan Interest & Finance Charges` [auto-ensured via `ensureGeneralInterestHead` or user-selected `GENERAL` `EXPENSE` head] for `interestPaid`, `Cr Treasury` for `totalPaid`). Schedule displays `Outstanding = max(0, (principalAmount + interestAmount) - totalPaid)` while the Loan Detail modal reconciles `Principal Remaining` directly against GL `2010`.
   - **Multi-Workspace Staff & Payroll:** `DRAFT` → Maker-Checker `APPROVED` → `PAID` (`PV`: `Dr 5020 PAYROLL_EXPENSE`, `Cr workspace Treasury`). Global uniqueness of `StaffMember.employeeCode` is enforced across all CIS workspaces with workspace-prefix guidance (`GEN-001`, `NPF-001`, `C14-001`).
2. **Out-of-Band Void Guard (`actions/voucher.actions.ts`):**
   - `voidVoucherAction` inspects `_count` across `advanceDisbursements`, `advanceAdjustments`, `loanReceipts`, `loanRepayments`, and `payrollRuns` and blocks voiding any voucher linked to a sub-ledger record, preventing GL vs sub-ledger drift.
3. **Strict `HR / Admin Officer` & Maker-Checker RBAC Segregation:**
   - `/general/advance`: View `["advance.view", "accounts.advance.manage"]`; Issue/Adjust strictly `["accounts.advance.manage", "advance.approve"]` + `workspace.isGeneral === true` (keeps `HR / Admin Officer` read-only).
   - `/general/loan`: View `["loan.view", "accounts.loan.manage"]`; Drawdown/Repayment strictly `["accounts.loan.manage", "loan.approve"]` + `workspace.isGeneral === true`.
   - Staff & Payroll (`/general/staff-payroll` & `/projects/[projectSlug]/staff-payroll`):
     - Staff CRUD + `DRAFT` payroll runs: `["staff_payroll.create", "staff_payroll.edit", "payroll.manage"]`.
     - Approve `DRAFT -> APPROVED`: Strictly `["staff_payroll.approve"]` (NEVER `payroll.manage`) + Maker-Checker (`createdById !== auth.user.id` for non-admin; `Admin` allowed with `selfApproved: true` logged in `AuditLog.metadata`).
     - Disburse `APPROVED -> PAID` (`PV`): Strictly `["staff_payroll.approve"]` **AND** `["accounts.voucher.approve", "voucher.approve"]`.

---

## 3. Complete File Inventory

### Created Files (12)
- `lib/voucher-engine.ts` — Shared transactional voucher numbering (`buildVoucherPrefix`, `computeNextVoucherNo`), `P2002` retry wrapper (`runWithVoucherNumberRetry`), and atomic `createPostedSystemVoucher`.
- `lib/batch2c-queries.ts` — Server-side Prisma + `Decimal.js` data loaders: `getGeneralAdvancesData`, `getGeneralLoansData`, and `getWorkspaceStaffPayrollData`.
- `actions/advance.actions.ts` — Zod-validated Server Actions: `createAdvanceAction` (`PV`), `recordAdvanceAdjustmentAction` (`JV` Expense Settlement / `RV` Cash-Bank-MFS Refund).
- `actions/loan.actions.ts` — Zod-validated Server Actions: `createLoanAction` (`RV` Liability), `recordLoanRepaymentAction` (`PV` Principal + Interest with auto-`5030` interest head resolution).
- `actions/payroll.actions.ts` — 8 Zod-validated Server Actions: `createStaffMemberAction`, `updateStaffMemberAction`, `toggleStaffMemberStatusAction`, `generatePayrollRunAction`, `updatePayrollItemAction`, `deleteDraftPayrollRunAction`, `approvePayrollRunAction`, `disbursePayrollRunAction`.
- `components/accounting/AdvanceWorkspaceClient.tsx` — `GENERAL` Advance register (`Date`, `A/C Title`, `Purpose`, `Amount`, `Adjusted`, `Balance`, `Status`, `Actions`), KPI strip, status filter, and zero-scroll mobile cards.
- `components/accounting/AdvanceModals.tsx` — `IssueAdvanceModal`, `AdjustAdvanceModal`, and `AdvanceDetailModal`.
- `components/accounting/LoanWorkspaceClient.tsx` — `GENERAL` Institutional/Bank Loan register (`Date`, `A/C Title`, `Loan Amount`, `Interest`, `Monthly Installment`, `Outstanding`, `Status`, `Actions`), Liability-Only banner/KPIs, and mobile cards.
- `components/accounting/LoanModals.tsx` — `CreateLoanModal`, `RepayLoanModal`, and `LoanDetailModal` (with GL `2010` Principal reconciliation).
- `components/accounting/StaffPayrollWorkspaceClient.tsx` — Reusable `GENERAL` & Project two-tab workspace (**Monthly Payroll Runs** + **Staff Directory**) with KPIs and zero-scroll mobile cards.
- `components/accounting/StaffFormModal.tsx` — Create / Edit Staff Member modal with live `Decimal.js` net baseline preview.
- `components/accounting/PayrollRunModal.tsx` — `GeneratePayrollRunModal` and `PayrollRunDetailModal` (inline `DRAFT` item editing, Maker-Checker approval, and `PV` disbursement panel).

### Modified Files (7)
- `types/index.ts` — Added Batch 2C serialized DTO types (`AdvanceStatusType`, `LoanStatusType`, `PayrollStatusType`, `SerializedAdvanceRow`, `SerializedAdvanceAdjustmentRow`, `SerializedLoanRow`, `SerializedLoanRepaymentRow`, `SerializedStaffMemberRow`, `SerializedPayrollRunRow`, `SerializedPayrollItemRow`).
- `actions/voucher.actions.ts` — Imported `buildVoucherPrefix` & `computeNextVoucherNo` from `lib/voucher-engine.ts` and added the 5-relation reverse-link void guard in `voidVoucherAction`.
- `lib/accounting-defaults.ts` — Added starter `5030` `"Bank Loan Interest & Finance Charges"` (`EXPENSE` / `ADMIN_EXPENSE`) for `GENERAL` and exported idempotent `ensureGeneralInterestHead`.
- `app/(workspace)/general/advance/page.tsx` — Wired to live `getGeneralAdvancesData` + `AdvanceWorkspaceClient`.
- `app/(workspace)/general/loan/page.tsx` — Wired to live `getGeneralLoansData` + `LoanWorkspaceClient`.
- `app/(workspace)/general/staff-payroll/page.tsx` — Wired to live `getWorkspaceStaffPayrollData` + `StaffPayrollWorkspaceClient`.
- `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx` — Wired to live `getWorkspaceStaffPayrollData` + `StaffPayrollWorkspaceClient`.

### Deleted Legacy Files (3)
- `lib/dummy-data.ts`
- `components/dashboard/ProjectModuleViews.tsx`
- `components/accounting/ModulePlaceholderShell.tsx`

---

## 4. Exact Verification Outputs

```text
=== SRC DIR CHECK ===
src exists: False

=== LEGACY REFERENCE CHECK ===
(0 matches across app/, actions/, components/, lib/, config/)

=== TYPECHECK ===
npx tsc --noEmit
tsc exit: 0

=== LINT ===
npm run lint
✔ No ESLint warnings or errors
lint exit: 0
```

---

## 5. End-to-End Live Smoke-Test Checklist

1. **`GENERAL` Advance Lifecycle (`/general/advance`):**
   - Sign in as `Admin` or `Accounts Manager` → Issue a `৳25,000` Cash advance (`Status: Pending`, posts `GEN-PV-YYYY-XXXX`). Confirm `/general/cashbook` reflects `−৳25,000` Cash and `/general/ledger` for `1100` shows `৳25,000 Dr`.
   - Click **Adjust** → Post `৳20,000` **Expense Bill Settlement (JV)** against `5010` (`Status: Partial`, `Balance: ৳5,000`). Confirm `/general/expenses` lists the `৳20,000` admin expense and `/general` `General Variance` deducts it.
   - Click **Adjust** → Post `৳5,000` **Unspent Cash Refund (RV)** (`Status: Settled`, `Balance: ৳0`). Confirm `1100` Ledger returns to `৳0` and Cashbook reflects `+৳5,000`.
   - Verify attempting to void any of those linked vouchers on `/general/voucher` is blocked with the sub-ledger protection message.
   - Sign in as `HR / Admin Officer` (`hr@cis-bd.org`) → Confirm `/general/advance` is strictly Read-Only (no Issue/Adjust buttons).
2. **`GENERAL` Institutional / Bank Loan Lifecycle (`/general/loan`):**
   - Record a `৳5,00,000` Bank Loan (`Interest: ৳50,000`, `EMI: ৳45,833.33`) deposited to `GENERAL` Bank Account (`GEN-RV-YYYY-XXXX`).
   - Verify `/general` Bank liquidity increases by `+৳5,00,000`, **`Total Income` remains completely unchanged**, and GL `2010` shows `৳5,00,000 Cr`.
   - Click **Repay** → Record `Principal: ৳50,000` + `Interest: ৳5,000` (`Total PV: ৳55,000`). Confirm GL `2010` decreases to `৳4,50,000 Cr`, `5030 Bank Loan Interest & Finance Charges` is auto-created with `৳5,000 Dr`, and `General Variance` reflects the `৳5,000` interest expense only.
3. **Multi-Workspace Staff & Payroll Lifecycle (`/projects/npf/staff-payroll` & `/general/staff-payroll`):**
   - Sign in as `HR / Admin Officer` (`hr@cis-bd.org`) → Open `/projects/npf/staff-payroll` → Add 2 staff members (`NPF-001`, `NPF-002`; verify duplicate code across workspaces is rejected) → Click **Generate Payroll Run** for `2026-12` → Edit an allowance on `DRAFT` sheet → Confirm **Approve** & **Disburse** controls are hidden/blocked for HR.
   - Sign in as `Accounts Manager` (`manager@cis-bd.org`) → Open the `2026-12` sheet → Click **Approve Payroll Run** (`DRAFT → APPROVED`) → Select NPF Bank Account and click **Disburse & Post PV** (`APPROVED → PAID`, posts `NPF-PV-YYYY-XXXX`).
   - Verify `/projects/npf/cashbook`, `/projects/npf/ledger` (`5020`), `/projects/npf/trial-balance` (`Dr = Cr`), and `/general` consolidated Project Expenditure all reflect the exact `Decimal.js` payroll disbursement immediately.
