# Phase 2 (Batch 2B) — Implementation Changes Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management System (`accounts.cis-bd.org`)  
**Batch:** Phase 2 — Batch 2B (Live Voucher Engine, Cheque Clearance, T-Format Cashbook, Ledger, Trial Balance & Live Dashboards)  
**Audit Reference:** [phase2b-audit.md](file:///d:/Running%20Works/04.%20Clients%20Back-end%20Projects%20-%202025/MERN/CIS%20Accounting%20Software/cis-account-mgm/docs/reports/phase2b-audit.md)

---

## 1. Guardrails & Verification Summary

| Guardrail | Verification Result |
| --- | --- |
| **Schema Migrations** | **0 new migrations.** `prisma/schema.prisma` untouched (`LastWriteTime` unchanged from Batch 2A); Batch 2A migration `20261225034709_phase2_accounting_core` already supplies 100% of required tables, enums, and indexes. |
| **Frozen Design / Theme / Layout Files** | **0 edits** to `app/globals.css`, `app/layout.tsx`, `app/(auth)/login/**`, `components/auth/**`, `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`, `components/layout/*`, and `components/shared/CisBrandMark.tsx`. |
| **Root Directory Compliance** | `Test-Path "src"` = `False`. Zero `src/` folder. |
| **TypeScript Strict Check** | `npx tsc --noEmit` → **Exit 0** (`0` errors; `0` occurrences of `any`, `@ts-ignore`, or `@ts-nocheck`). |
| **ESLint Check** | `npm run lint` → **Exit 0** (`✔ No ESLint warnings or errors`). |
| **Dev / Demo / Placeholder Copy** | `0` visible occurrences of `Phase 2`, `Coming soon`, `Placeholder`, `Demo`, or `Mock` across all Batch 2B routes and components. |
| **Batch 2C Preservation** | `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx` and `StaffPayrollModuleView` in `components/dashboard/ProjectModuleViews.tsx` preserved intact for Batch 2C. |

---

## 2. Locked Technical Decisions Implemented

1. **Bank Cheque Accounting — Option A (Direct Bank Posting + Cheque Register):**
   - Approving a bank-cheque `PV` immediately credits the linked Bank `AccountHead` (reflected in Bank Ledger, Trial Balance, and Cashbook Bank column).
   - Linked `ChequeRecord` transitions automatically from `ISSUED` → `PENDING_ENCASHMENT` on approval, driving `Pending Cheque Alerts` (`> 3 days` overdue in `Asia/Dhaka`) and `Cash-in-Transit` pool metrics.
   - Marking a cheque `DISHONORED` displays a direct `"Void Voucher to Reverse"` control in `VoucherDetailModal` so the bank entry can be reversed cleanly with an immutable audit note.
2. **Treasury ↔ Ledger Opening Balance Auto-Sync:**
   - Added `syncAccountHeadOpeningFromTreasury(tx, accountHeadId)` in `actions/accounting-setup.actions.ts`, executed atomically inside `prisma.$transaction` on `createTreasuryAccountAction`, `updateTreasuryAccountAction` (re-syncing both previous and new heads when re-mapped), and `toggleTreasuryAccountStatusAction`.
   - Guarantees Cashbook opening balances and Ledger / Trial Balance opening balances stay aligned without manual double entry.
3. **Maker-Checker Segregation of Duties:**
   - Non-admin roles are strictly blocked from approving their own vouchers (`createdById !== auth.user.id`), enforced both in `approveVoucherAction` and visually disabled in `VoucherDetailModal`.
   - `Admin` (`role.slug === "admin"`) is permitted to self-approve for emergency single-operator continuity, with `selfApproved: true` recorded explicitly in `AuditLog.metadata`.
4. **Clean Live Database State (`৳0`):**
   - Zero fake demo vouchers seeded. Fresh workspaces cleanly display `৳0` figures and executive empty states until real vouchers are approved.
5. **Consolidated `GENERAL` Formula & Bank Loan Exclusion:**
   - `Total Income` = `Sum(All Active Projects' APPROVED INCOME) + GENERAL's APPROVED INCOME` (strictly excluding `LIABILITY` / `BANK_LOAN`).
   - `General Admin Expenses` = `Sum(GENERAL's APPROVED EXPENSE)`.
   - `General Variance = Total Income − (Total Project Expenditure + General Admin Expenses)` computed strictly with `Decimal.js`.

---

## 3. Complete File Inventory

### Created Files (8)
- `lib/dhaka-date.ts` — Pure `Asia/Dhaka` (`+06:00`) date utilities (`isValidYmd`, `formatDhakaYmd`, `getDhakaTodayYmd`, `toDhakaDayStart`, `toDhakaDayEnd`, `toDhakaNoon`, `getDefaultFiscalRangeYmd`, `resolveDateRangeYmd`, `diffDhakaDays`, `getLastSixDhakaMonths`).
- `actions/voucher.actions.ts` — 8 Zod-validated Server Actions (`createVoucherAction`, `updateDraftVoucherAction`, `submitVoucherAction`, `approveVoucherAction`, `rejectVoucherAction`, `voidVoucherAction`, `deleteDraftVoucherAction`, `updateChequeStatusAction`) with TiDB-safe `P2002` `voucherNo` retry loop, server-side `Decimal.js` double-entry generation, Maker-Checker enforcement, atomic `logAuditEvent`, and `safeNotify`.
- `lib/accounting-reports.ts` — Live server-side Prisma + `Decimal.js` engines (`getWorkspaceVouchersData`, `getWorkspaceCashbookData`, `getWorkspaceLedgerData`, `getWorkspaceTrialBalanceData`, `getGeneralLiveDashboardData`, `getGeneralAdminExpenses`, `getProjectLiveDashboardData`).
- `components/accounting/VoucherFormModal.tsx` — 4-mode (`RV+`, `PV−`, `CV`, `JV`) voucher composer with dynamic multi-line rows, conditional Bank Cheque & MFS (`bKash`/`Nagad`/`Rocket` + `TrxID`) inputs, and live `Decimal.js` `Dr = Cr` verification pill.
- `components/accounting/VoucherDetailModal.tsx` — Double-entry line breakdown, Maker-Checker approval / return / void controls, and interactive Cheque Clearance panel (`ISSUED` → `PENDING_ENCASHMENT` → `CLEARED` / `DISHONORED` / `CANCELLED`).
- `components/accounting/VoucherWorkspaceClient.tsx` — Reusable `GENERAL` & Project Voucher Register with KPI strip, Mode/Status/Channel filters, `DataTable` + mobile card view, and `ConfirmDialog` for draft deletion.
- `components/accounting/CashbookWorkspaceClient.tsx` — Live T-Format Cashbook with side-by-side `Receive (+)` / `Payment (−)` panes on desktop (`@[1160px]/main`), zero-scroll segmented mobile card tabs (`< @[1160px]/main`), Opening/Closing reconciliation per channel (`Cash`, `Bank`, `MFS`), and URL date-range filtering.
- `components/accounting/LedgerWorkspaceClient.tsx` — Head-wise General Ledger statement with instant Account Head selector, date-range URL filtering, Opening/Dr/Cr/Closing cards, and category-aware running balance (`Dr`/`Cr`).
- `components/accounting/TrialBalanceWorkspaceClient.tsx` — Live Trial Balance schedule with `Total Dr = Total Cr` equilibrium banner, Opening Balance Equity diagnostic callout linking to `Chart of Accounts`, category filtering, and drill-through links to each head's Ledger.

### Modified Files (18)
- `lib/money.ts` — Replaced floating-point `Intl.NumberFormat` in `formatBDT` with exact pure-string Bangladeshi lakh-crore grouping (`groupBangladeshiDigits`) directly on `Decimal.toFixed(...)`.
- `lib/rbac.ts` — Added `requireActionAnyPermission(permissionKeys)` helper.
- `actions/accounting-setup.actions.ts` — Added atomic `syncAccountHeadOpeningFromTreasury` and expanded accounting route revalidation.
- `types/index.ts` — Moved dashboard DTOs out of `lib/dummy-data.ts` and added Batch 2B serialized voucher, cheque, cashbook, ledger, and trial balance interfaces.
- `lib/dummy-data.ts` — Re-exports shared DTO types from `@/types` (retaining `Staff & Payroll` helpers untouched for Batch 2C).
- `app/(workspace)/general/voucher/page.tsx` — Wired to live `getWorkspaceVouchersData` + `VoucherWorkspaceClient`.
- `app/(workspace)/projects/[projectSlug]/voucher/page.tsx` — Wired to live `getWorkspaceVouchersData` + `VoucherWorkspaceClient`.
- `app/(workspace)/general/cashbook/page.tsx` — Wired to live `getWorkspaceCashbookData` + `CashbookWorkspaceClient`.
- `app/(workspace)/projects/[projectSlug]/cashbook/page.tsx` — Wired to live `getWorkspaceCashbookData` + `CashbookWorkspaceClient`.
- `app/(workspace)/general/ledger/page.tsx` — Wired to live `getWorkspaceLedgerData` + `LedgerWorkspaceClient`.
- `app/(workspace)/projects/[projectSlug]/ledger/page.tsx` — Wired to live `getWorkspaceLedgerData` + `LedgerWorkspaceClient`.
- `app/(workspace)/general/trial-balance/page.tsx` — Wired to live `getWorkspaceTrialBalanceData` + `TrialBalanceWorkspaceClient`.
- `app/(workspace)/projects/[projectSlug]/trial-balance/page.tsx` — Wired to live `getWorkspaceTrialBalanceData` + `TrialBalanceWorkspaceClient`.
- `app/(workspace)/general/page.tsx` — Switched from `lib/dummy-data.ts` to live `getGeneralLiveDashboardData`.
- `app/(workspace)/general/expenses/page.tsx` — Switched from `lib/dummy-data.ts` to live `getGeneralAdminExpenses`.
- `app/(workspace)/projects/[projectSlug]/page.tsx` — Switched from `lib/dummy-data.ts` to live `getProjectLiveDashboardData` with dynamic balance badge tone.
- `components/dashboard/GeneralDashboardClient.tsx` — Imported DTOs from `@/types`, updated liquidity card subtitles to reflect dynamic live channel counts, and added clean empty states for empty live tables/cards.
- `components/dashboard/GeneralExpensesClient.tsx` — Imported DTOs from `@/types`, made payment-mode filter dynamic, and added live empty-state messaging.

---

## 4. Exact Verification Outputs

```text
=== SRC DIR CHECK ===
src exists: False

=== TYPECHECK ===
npx tsc --noEmit
tsc exit: 0

=== LINT ===
npm run lint
✔ No ESLint warnings or errors
lint exit: 0
```

---

## 5. Recommended Live Smoke-Test Flow

1. **Receipt (`RV+`) — Foreign Grant Deposit:**
   - Open `/projects/npf/voucher` → Click **New Voucher** → Select `RV+`, channel `BANK`, choose NPF Bank Account, credit `4010 Foreign Grant Income` for `500000.00`, click **Submit for Approval** → Approve voucher.
   - Verify `/projects/npf` shows `Fund Received = ৳5,00,000`, `Project Balance = ৳5,00,000`, and `/general` consolidated `Total Income` increases by `৳5,00,000`.
2. **Payment (`PV−`) with Bank Cheque:**
   - Create `PV−` in NPF via `BANK`, enter `Cheque No.` (e.g., `DBBL-100201`), debit a Project Expense head for `120000.00`, submit & approve.
   - Verify Bank Cashbook/Ledger immediately reflects `−৳1,20,000`, `Pending Cheque Alerts` & `Cash-in-Transit` show `৳1,20,000` (`Pending Encashment`), and clicking **Mark Cleared** in the voucher detail modal clears the alert cleanly.
3. **Contra (`CV`) — Bank to Cash / MFS:**
   - Create `CV` transferring `50000.00` from NPF Bank Account → NPF Cash Vault, submit & approve.
   - Verify `/projects/npf/cashbook` shows `−৳50,000` on Payment (Bank) and `+৳50,000` on Receive (Cash), with combined treasury closing unchanged.
4. **Journal (`JV`) & Trial Balance Equilibrium:**
   - Create `JV` with `2+` lines (confirm Submit stays disabled until `Total Dr === Total Cr`), approve, and open `/projects/npf/trial-balance`.
   - Confirm `Period Dr = Period Cr` and `Closing Debit = Closing Credit` with click-through drilldown into `/projects/npf/ledger`.
5. **GENERAL Admin Expense & Variance Formula:**
   - In `/general/voucher`, approve a `PV−` debiting a `GENERAL` Admin Expense head (e.g., `50000.00`).
   - Confirm `/general/expenses` lists the live voucher, and `/general` computes `General Variance = Total Income − (Total Project Expenditure + General Admin Expenses)` accurately.
