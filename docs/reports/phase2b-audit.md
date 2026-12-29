# CIS Accounts Management — Phase 2 (Batch 2B) Pre-Change Read-Only Audit

- **Audit Date:** 2026-12-25
- **Target System:** Community Initiative Society (CIS) Accounts Management (`accounts.cis-bd.org`)
- **Batch Scope:** Live Double-Entry Voucher Engine (`RV`/`PV`/`CV`/`JV`), Cheque Clearance & Pending Encashment Alerts, T-Format Cashbook, General Ledger, Trial Balance, and Live Consolidated `GENERAL` & Project Dashboards
- **Audit Mode:** **Strictly Read-Only** — zero application source, config, CSS, or Prisma schema files modified; zero database commands executed.

---

## 1. Executive Summary

Batch 2A's migration (`20261225034709_phase2_accounting_core`) is already generated and covers **100% of the tables, enums, relations, and composite indexes required for Batch 2B**.

- **Database Migration Required for Batch 2B?** **NO (`0` schema migrations needed).** Every model (`Voucher`, `VoucherLine`, `ChequeRecord`, `AccountHead`, `TreasuryAccount`, `Project`, `AuditLog`, `Notification`) is ready for live transactions.
- **Design Freeze Readiness:** All Batch 2B UI surfaces (Voucher Entry Modal, Cheque Clearance Dialog, T-Format Cashbook, Ledger, Trial Balance, and live Dashboards) can reuse existing frozen primitives (`DialogHeader`/`DialogBody`/`DialogFooter`, `ConfirmDialog`, `DataTable` with `renderMobileCard`, `GlassSpotlightCard`, `PageHeader`, `StatusBadge`, `ProjectComparisonChart`, `GeneralVarianceCard`) with **zero CSS, theme, color, or Login Page edits**.
- **Top 5 Technical Risks Identified Before Coding Batch 2B:**
  1. **Opening Balance Coupling (`AccountHead.openingBalance` vs. `TreasuryAccount.openingBalance`):** Both tables currently hold independent `openingBalance` columns. Without a strict single-source rule (and optional sync on Treasury save), Cashbook Opening and Ledger/Trial Balance Opening can drift or double-count.
  2. **Cheque Pending-Encashment Accounting Model:** `1040 Cash-in-Transit / Pending Cheques` is already seeded per workspace. We must confirm whether issued bank cheques post **directly to Bank** (with `ChequeRecord` tracking pending clearance separately for the Cash-in-Transit dashboard card) OR post **two-step through `1040 Cash-in-Transit`** (moving to Bank automatically upon `CLEARED`).
  3. **Permission Key Split Across Seeded Roles:** `Accounts Manager` holds `accounts.voucher.create` but **not** legacy `voucher.create`, while `Project Accountant` holds both. All Batch 2B Server Actions must authorize via a new `requireActionAnyPermission(...)` helper in `lib/rbac.ts`.
  4. **IEEE-754 Float Conversion Inside `lib/money.ts:80`:** `formatBDT()` calls `dec.abs().toNumber()` before `Intl.NumberFormat`. Upgrading `formatBDT()` to pure string-based Indian/Bangladeshi lakh/crore grouping preserves exact `Decimal(15, 2)` precision on multi-crore paisa ledgers.
  5. **Partial Dummy-Data Retention for Batch 2C:** `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx` still reads `getProjectStaffPayrollRows` and `StaffPayrollModuleView` until Batch 2C (Payroll & Advances/Loans). Batch 2B should retire dummy data for Dashboards, `/general/expenses`, Vouchers, Cashbook, Ledger, and Trial Balance while keeping `StaffPayrollModuleView` intact until Batch 2C.

---

## 2. Schema Readiness & Opening-Balance Reconciliation Findings

### 2.1 Batch 2B Schema Verification (`prisma/schema.prisma`)

| Model | Verified Fields & Constraints (`20261225034709_phase2_accounting_core`) | Batch 2B Verdict |
| :--- | :--- | :--- |
| `Voucher` (`vouchers`) | `id`, `voucherNo @unique @db.VarChar(48)`, non-null `projectId` (`Restrict`), `voucherDate`, `mode (RV/PV/CV/JV)`, `channel (CASH/BANK/MFS/NON_CASH)`, `treasuryAccountId?`, `counterTreasuryAccountId?`, `totalAmount Decimal(15,2)`, `payeeOrSource?`, `narration (500)`, `mfsProvider? (32)`, `mfsTrxId? (64)`, `status (DRAFT/SUBMITTED/APPROVED/REJECTED/VOID)`, `createdById`, `approvedById?`, `approvedAt?`, `rejectedReason? (300)`. Indexes on `[projectId, status, voucherDate]`, `[mode, status]`, and all FKs. | **Ready — zero changes needed.** Reuse `rejectedReason` + immutable `AuditLog` (`VOUCHER_VOIDED`) for void reason/actor/timestamp instead of adding columns. |
| `VoucherLine` (`voucher_lines`) | `id`, `voucherId` (`Cascade`), `accountHeadId` (`Restrict`), `debit Decimal(15,2)`, `credit Decimal(15,2)`, `lineMemo? (255)`. Indexed on `[voucherId]` and `[accountHeadId]`. | **Ready — zero changes needed.** |
| `ChequeRecord` (`cheque_records`) | `id`, `voucherId @unique` (`Restrict`), non-null `projectId` (`Restrict`), `treasuryAccountId` (`Restrict`), `chequeNo (64)`, `chequeDate`, `payeeName (160)`, `bankName (120)`, `amount Decimal(15,2)`, `status (ISSUED/PENDING_ENCASHMENT/CLEARED/DISHONORED/CANCELLED)`, `clearedAt?`, `remarks? (255)`. Indexed on `[projectId, status, chequeDate]`, `[treasuryAccountId]`, `[chequeNo]`. | **Ready — zero changes needed.** Direction (`PV` outbound vs `RV` inbound vs `CV` self-withdrawal) is derived from `chequeRecord.voucher.mode`. Note: when deleting a `DRAFT` voucher with a cheque, delete `ChequeRecord` first inside `$transaction` due to `onDelete: Restrict`. |
| `AccountHead` (`account_heads`) | `projectId` non-null, `@@unique([projectId, code])`, `category`, `subType`, `openingBalance Decimal(15,2)`, `openingType (DEBIT/CREDIT)`, `isSystem`, `isActive`. | **Ready — zero changes needed.** |
| `TreasuryAccount` (`treasury_accounts`) | `projectId` non-null, `accountHeadId` (`Restrict`), `@@unique([projectId, code])`, `channel`, `institution?`, `accountNumber?`, `branchName?`, `openingBalance Decimal(15,2)`, `isActive`. | **Ready — zero changes needed.** |

### 2.2 Critical Opening-Balance Reconciliation (`AccountHead` vs. `TreasuryAccount`)

**Current Coupling Discovered in `actions/accounting-setup.actions.ts`:**
- When creating a `TreasuryAccount` with `accountHeadId === "__AUTO__"` (`L476–489`), both the newly created `AccountHead` and the `TreasuryAccount` store the same `openingBalance`.
- When linking a `TreasuryAccount` to an **existing** `AccountHead` (`L490–507`) or editing a `TreasuryAccount` (`L593–604`), `TreasuryAccount.openingBalance` updates independently while `AccountHead.openingBalance` is untouched. Furthermore, multiple `TreasuryAccount`s can link to the same `AccountHead`.

**Mandatory Zero-Double-Counting Architecture for Batch 2B:**
1. **Strict Source Separation:**
   - **General Ledger & Trial Balance** read opening balances **exclusively** from `AccountHead.openingBalance` (`openingType`) + `APPROVED` `VoucherLine` entries.
   - **T-Format Cashbook & Treasury Channel Liquidity** read opening balances **exclusively** from `TreasuryAccount.openingBalance` + `APPROVED` `Voucher` movements touching `treasuryAccountId` / `counterTreasuryAccountId`.
   - **NEVER** sum `AccountHead.openingBalance + TreasuryAccount.openingBalance` together anywhere.
2. **Recommended Opening-Balance Auto-Sync (Optional Polish in Batch 2B):**
   - Whenever `createTreasuryAccountAction` or `updateTreasuryAccountAction` commits, recalculate the linked `AccountHead.openingBalance` inside the same `$transaction` as the `Decimal.js` sum of `openingBalance` across all active `TreasuryAccount`s pointing to that `accountHeadId` (with `openingType: "DEBIT"`). That guarantees Cashbook Opening (`Cash` + `Bank` + `MFS`) always reconciles 1:1 with the Ledger & Trial Balance asset heads.
3. **Unbalanced User-Entered Opening Balances in Trial Balance:**
   - Seeded workspaces start at `0.00` across all heads (`Sum Opening Dr = 0 === Sum Opening Cr = 0`).
   - Every `APPROVED` voucher enforces `Sum(Line Dr) === Sum(Line Cr)`, so **Period Activity** (`Sum Period Dr === Sum Period Cr`) is mathematically guaranteed.
   - If a user edits opening balances on Asset/Bank heads without entering the offsetting Credit opening on `3010 Accumulated Fund & Reserves`, the Trial Balance should **not** hide the discrepancy; instead, show an explicit **`Opening Balance Equity Difference`** line/banner (with exact `|Opening Dr - Opening Cr|` and a quick link to `Chart of Accounts` -> `3010 Accumulated Fund & Reserves`) while separately confirming `Period Movements Balanced (Dr = Cr)`.

---

## 3. Accounting Engine Math, Concurrency & Maker-Checker Specification

### 3.1 `Decimal.js` Precision Upgrade (`lib/money.ts`)
- **Found at `lib/money.ts:80`:** `formatBDT` currently runs `dec.abs().toNumber()` before `Intl.NumberFormat("en-IN")`.
- **Batch 2B Fix:** Replace float conversion with pure string Indian/Bangladeshi lakh/crore digit grouping on `dec.abs().toFixed(showDecimals ? 2 : 0)` so all BDT totals remain exact across `Decimal(15, 2)`. Keep all existing function signatures (`formatBDT`, `formatBDTCompact`, `toDecimal`, `addMoney`, `subMoney`, `sumMoney`, `computeGeneralVariance`) backward-compatible.
- All Server -> Client monetary payloads serialize as `string` (exact 2-decimal format via `.toFixed(2)`), converting to `number` only at the final Recharts chart-rendering boundary.

### 3.2 Double-Entry Posting Rules (`RV`, `PV`, `CV`, `JV`)

All voucher mutations execute inside `prisma.$transaction` with `Decimal.js` validation and strict `workspace.id` ownership checks on every `accountHeadId` and `treasuryAccountId`:

| Mode | Allowed Channels | Required Inputs | Auto-Generated `VoucherLine` Entries (`Sum Dr === Sum Cr`) | Cashbook Impact (`APPROVED` only) |
| :--- | :--- | :--- | :--- | :--- |
| **`RV` (Receipt +)** | `CASH`, `BANK`, `MFS` | `treasuryAccountId`, 1+ counter credit lines (`accountHeadId`, `amount`), `payeeOrSource`, `narration`; `mfsProvider` + `mfsTrxId` if `MFS`; optional cheque metadata if `BANK` | **Dr** `treasuryAccount.accountHeadId` = `totalAmount`<br>**Cr** each counter `accountHeadId` = line amount | **Left (`Receive +`)** under treasury's `Cash` / `Bank` / `MFS` column |
| **`PV` (Payment −)** | `CASH`, `BANK`, `MFS` | `treasuryAccountId`, 1+ counter debit lines (`accountHeadId`, `amount`), `payeeOrSource`, `narration`; `mfsProvider` + `mfsTrxId` if `MFS`; cheque (`chequeNo`, `chequeDate`, `payeeName`, `bankName`) if `BANK` & cheque issued | **Dr** each expense/counter `accountHeadId` = line amount<br>**Cr** `treasuryAccount.accountHeadId` *(or `1040 Cash-in-Transit` if Option 2 chosen — see §7 Decision #1)* = `totalAmount` | **Right (`Payment −`)** under treasury's `Cash` / `Bank` / `MFS` column |
| **`CV` (Contra)** | `CASH`, `BANK`, `MFS` | Source `treasuryAccountId` (From) & Destination `counterTreasuryAccountId` (To) — strictly `source !== dest`, same `projectId`, `amount > 0`, `narration`; optional cheque if Bank withdrawal; optional MFS TrxID if MFS | **Dr** `counterTreasuryAccount.accountHeadId` = `totalAmount`<br>**Cr** `treasuryAccount.accountHeadId` = `totalAmount` | **Right (`Payment −`)** on source channel AND **Left (`Receive +`)** on destination channel (net total cash change = `৳0.00`) |
| **`JV` (Journal)** | `NON_CASH` | `treasuryAccountId = null`, `counterTreasuryAccountId = null`, `>= 2` manual lines (`accountHeadId`, `debit` XOR `credit`), `narration` | Server enforces every line has strictly positive `debit` XOR `credit`, and `sum(debit).equals(sum(credit))` with `totalAmount = sum(debit) > 0` | **Excluded** from Cashbook (appears in Ledger & Trial Balance) |

### 3.3 Maker-Checker Workflow & Immutability

```text
DRAFT ──(Submit)──▶ SUBMITTED ──(Approve)──▶ APPROVED ──(Void w/ reason)──▶ VOID
  │                     │
  │ (Edit / Delete)     └──(Reject w/ reason)──▶ REJECTED ──(Edit / Resubmit / Delete)
```

- **Only `APPROVED` vouchers** affect live Cashbook, Ledger, Trial Balance, Dashboard KPIs, and General Variance.
- **`DRAFT` & `REJECTED`** vouchers can be edited or hard-deleted (deleting any linked `ChequeRecord` first in the same transaction).
- **`SUBMITTED`** vouchers are locked for editing until approved or rejected.
- **`APPROVED`** vouchers are permanently immutable; corrections must go through **`VOID`** (requiring a mandatory reason, cancelling any non-cleared `ChequeRecord`, writing `VOUCHER_VOIDED` to `AuditLog`, and triggering `safeNotify`).
- **Notifications Wired via `safeNotify`:**
  - `SUBMITTED` -> notify project users holding `accounts.voucher.approve` / `voucher.approve` (`APPROVAL`, `INFO`, voucher URL).
  - `APPROVED` / `REJECTED` -> notify `voucher.createdById` (`APPROVAL`, `SUCCESS` / `WARNING`, voucher URL).
  - `VOID` -> notify `voucher.createdById` + approvers (`APPROVAL`, `WARNING`, voucher URL).
  - `DISHONORED` cheque -> notify approvers & creator (`TREASURY`, `CRITICAL`, voucher URL).

### 3.4 Cheque Clearance & Overdue `> 3 Days` Detection
- Valid transitions on `ChequeRecord` (only after parent voucher is `APPROVED`; `DRAFT`/`SUBMITTED` cheques remain `ISSUED`):
  - `ISSUED` -> `PENDING_ENCASHMENT` | `CLEARED` (sets `clearedAt`) | `CANCELLED`
  - `PENDING_ENCASHMENT` -> `CLEARED` (sets `clearedAt`) | `DISHONORED` | `CANCELLED`
  - `CLEARED` / `DISHONORED` / `CANCELLED` -> terminal states (auditable).
- **Overdue Calculation (Asia/Dhaka):** For every `ChequeRecord` on an `APPROVED` voucher where `status IN (ISSUED, PENDING_ENCASHMENT)`, compute `daysPending = floor((todayDhaka - chequeDateDhaka) / 86400000)`. Any cheque with `daysPending > 3` is flagged `Overdue (>3d)` on both the voucher register and `GENERAL` Dashboard `Pending Cheque Alerts`.

### 3.5 Report Mathematics (Date-Range & `Asia/Dhaka` Cutoffs)
All date inputs (`fromDate`, `toDate`, `voucherDate`, `chequeDate`) normalize to `Asia/Dhaka` (`UTC+6`) day boundaries (`00:00:00.000+06:00` to `23:59:59.999+06:00`) so midnight Dhaka transactions never shift dates under UTC database storage.

1. **T-Format Cashbook (`fromDate` .. `toDate`):**
   - **Period Opening (per channel `CASH`/`BANK`/`MFS`):** `Sum(TreasuryAccount.openingBalance)` + `Sum(APPROVED receipts before fromDate)` − `Sum(APPROVED payments before fromDate)` (including Contra inflows/outflows per channel).
   - **Left (`Receive +`) rows:** `APPROVED` `RV` vouchers + destination leg of `APPROVED` `CV` vouchers within `[fromDate, toDate]`.
   - **Right (`Payment −`) rows:** `APPROVED` `PV` vouchers + source leg of `APPROVED` `CV` vouchers within `[fromDate, toDate]`.
   - **Period Closing (per channel & combined):** `Opening + Period Receipts − Period Payments`.
2. **General Ledger (`accountHeadId`, `fromDate` .. `toDate`):**
   - Normal balance direction:
     - **`ASSET` & `EXPENSE` (Debit-normal):** `signedOpening = (openingType === DEBIT ? +opening : -opening)`, `priorNet = priorDr - priorCr`, `runningBalance = prev + lineDr - lineCr`.
     - **`LIABILITY`, `INCOME`, `EQUITY` (Credit-normal):** `signedOpening = (openingType === CREDIT ? +opening : -opening)`, `priorNet = priorCr - priorDr`, `runningBalance = prev + lineCr - lineDr`.
   - Ordered deterministically by `voucher.voucherDate ASC, voucher.createdAt ASC, line.id ASC`.
3. **Trial Balance (`asOfDate` or `fromDate` .. `toDate`):**
   - For every `AccountHead` with non-zero opening or period activity:
     - `closingNetDr = openingDr + periodDr - (openingCr + periodCr)`
     - If `closingNetDr >= 0` -> `closingDebit = closingNetDr`, `closingCredit = 0`
     - Else -> `closingDebit = 0`, `closingCredit = abs(closingNetDr)`
   - Totals: `totalPeriodDebit === totalPeriodCredit` (always exact); `totalClosingDebit === totalClosingCredit` when opening balances are balanced.
4. **Live Consolidated `GENERAL` & Project Dashboards:**
   - **Project Income (per active project):** `Sum(Credit - Debit)` of `APPROVED` `VoucherLine`s on `AccountHead.category === INCOME` (strictly excludes `LIABILITY` / `BANK_LOAN`!). Split into `foreignGrant` (`subType === GRANT_INCOME`) vs `localDonorIncome` (`subType === GENERAL_INCOME | OTHER`).
   - **Project Expenditure (per active project):** `Sum(Debit - Credit)` of `APPROVED` `VoucherLine`s on `AccountHead.category === EXPENSE`.
   - **GENERAL Consolidated Income:** `Sum(All Active Projects' Income) + GENERAL's own INCOME heads` (strictly excluding `LIABILITY` / `BANK_LOAN`).
   - **General Admin Expenses:** `Sum(Debit - Credit)` of `APPROVED` `VoucherLine`s on `GENERAL` `AccountHead.category === EXPENSE` (and itemized on `/general/expenses`).
   - **General Variance Formula (Unchanged):**
     $$\text{General Variance} = \text{Total Income} - (\text{Total Project Expenditure} + \text{General Admin Expenses})$$
   - **Live Multi-Channel Treasury Liquidity (`GENERAL` Dashboard):** Computed from active `TreasuryAccount.openingBalance` + all `APPROVED` voucher inflows/outflows across active workspaces grouped by `CASH`, `BANK`, `MFS`, plus `Cash-in-Transit` from active un-cleared `ChequeRecord`s (`ISSUED` / `PENDING_ENCASHMENT`).

### 3.6 Voucher Numbering Concurrency (TiDB Cloud MySQL Safe)
- Format: `{CODE_PREFIX}-{MODE}-{YYYY}-{NNNN}` (e.g., `GEN-PV-2026-0001`, `NPF-RV-2026-0001`, `CAMP14-CV-2026-0001`), max length `<= 48` chars (matching `Voucher.voucherNo @db.VarChar(48)`).
- Sequence year `YYYY` is derived from `voucherDate` in `Asia/Dhaka`.
- **Concurrency Strategy:** Inside a retry wrapper (up to `5` attempts) around `prisma.$transaction`:
  1. Query `tx.voucher.findFirst({ where: { voucherNo: { startsWith: prefix } }, orderBy: { voucherNo: "desc" }, select: { voucherNo: true } })`.
  2. Parse the numeric suffix `+ 1 + attemptOffset` (zero-padded to 4 digits).
  3. Create the `Voucher`. If Prisma throws `PrismaClientKnownRequestError` (`code === "P2002"`), loop and retry cleanly.

---

## 4. Permission Mapping Matrix Across All 5 Seeded Roles

Verified against `config/permissions.ts` and `prisma/seed.ts`:

| Batch 2B Capability | Canonical Guard (`hasAnyPermission` / `requireActionAnyPermission`) | Admin | Accounts Manager | Project Accountant | HR / Admin Officer | External Auditor |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| View Vouchers | `["voucher.view", "accounts.voucher.create", "accounts.voucher.approve"]` | Yes | Yes | Yes | No | Yes (Read-Only) |
| Create / Edit / Submit / Delete Draft Voucher | `["accounts.voucher.create", "voucher.create"]` | Yes | Yes (`accounts.voucher.create`) | Yes (both) | No | No |
| Approve / Reject Submitted Voucher | `["accounts.voucher.approve", "voucher.approve"]` | Yes | Yes (both) | No | No | No |
| Void Approved Voucher | `["voucher.void", "accounts.voucher.approve"]` | Yes | Yes (both) | No | No | No |
| Update Cheque Status (`PENDING_ENCASHMENT`, `CLEARED`, `DISHONORED`) | `["bank_mfs.approve", "bank_mfs.edit", "accounts.treasury.manage", "accounts.voucher.approve"]` | Yes | Yes | No | No | No |
| Cancel / Void Cheque | `["cheque.void", "accounts.treasury.manage", "accounts.voucher.approve"]` | Yes | Yes | No | No | No |
| View T-Format Cashbook | `["cashbook.view"]` | Yes | Yes | Yes | No | Yes |
| View General Ledger | `["ledger.view"]` | Yes | Yes | Yes | No | Yes |
| View Trial Balance | `["trial_balance.view"]` | Yes | Yes | Yes | No | Yes |
| View GENERAL / Project Dashboard | `["dashboard.view"]` | Yes | Yes | Yes | Yes | Yes |

- **Key Guard Addition Required:** Add `requireActionAnyPermission(permissionKeys: string[])` to `lib/rbac.ts` (mirroring existing page-level `requireAnyPermission`) so `Accounts Manager` (`accounts.voucher.create`) and custom roles (`voucher.create`) both work consistently without lockouts.

---

## 5. Existing Dummy-Data & Route Replacement Inventory

All 5 files currently referencing `lib/dummy-data.ts`:

| File Path | Current Dummy Usage | Batch 2B Replacement Strategy |
| :--- | :--- | :--- |
| `app/(workspace)/general/page.tsx` | Calls `getGeneralConsolidatedMetrics()`, `getProjectSummary()`, `GENERAL_ADMIN_EXPENSES`, `LIQUIDITY_CHANNELS`, `PENDING_CHEQUE_ALERTS` | Replace entirely with live `getGeneralLiveDashboardData(auth.allowedWorkspaces)` from `lib/accounting-reports.ts`. |
| `app/(workspace)/general/expenses/page.tsx` | Passes static `GENERAL_ADMIN_EXPENSES` | Replace with live `getGeneralAdminExpenses()` (`APPROVED` `GENERAL` `EXPENSE` voucher lines). |
| `components/dashboard/GeneralDashboardClient.tsx` | Imports 4 types from `lib/dummy-data.ts`; hardcodes `"Head Office & 8 Center Vaults"` (`L120`) and `"Sonali · DBBL · BRAC · Islami"` (`L129`) | Import types from `types/index.ts`; display dynamic active channel subtitles & clean empty states when `0` expenses or `0` pending cheques exist. |
| `components/dashboard/GeneralExpensesClient.tsx` | Imports `GeneralAdminExpenseRow` from `lib/dummy-data.ts`; static 4-channel filter | Import type from `types/index.ts`; derive channel filter dynamically (`Cash`, `Bank`, `bKash`, `Nagad`, `Rocket`, `Journal`). |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | Calls `getProjectSummary(workspace.slug, ...)` | Replace with live `getProjectLiveDashboardData(workspace.id)` (real Income, Expenditure, Balance, 6-month trend, head-wise expense breakdown, live Cash/Bank/MFS balances). |
| `app/(workspace)/projects/[projectSlug]/voucher/page.tsx`, `cashbook/page.tsx`, `ledger/page.tsx`, `trial-balance/page.tsx` | Render static preview tables from `ProjectModuleViews.tsx` + `lib/dummy-data.ts` | Replace with live Batch 2B `VoucherWorkspaceClient`, `CashbookWorkspaceClient`, `LedgerWorkspaceClient`, `TrialBalanceWorkspaceClient`. |
| `app/(workspace)/general/voucher/page.tsx`, `cashbook/page.tsx`, `ledger/page.tsx`, `trial-balance/page.tsx` | Render `ModulePlaceholderShell` | Replace with the exact same live Batch 2B workspace components scoped to `GENERAL` (`workspace.id`). |
| `app/(workspace)/projects/[projectSlug]/staff-payroll/page.tsx` & `components/dashboard/ProjectModuleViews.tsx` | Uses `getProjectStaffPayrollRows` & `StaffPayrollModuleView` | **Keep untouched in Batch 2B** until Batch 2C replaces Staff & Payroll with live DB tables (`StaffMember`, `PayrollRun`, `PayrollItem`). |

---

## 6. Responsive & UX Layout Verification Plan

- **T-Format Cashbook (`components/accounting/CashbookWorkspaceClient.tsx`):**
  - `@[1160px]/main`+: True side-by-side 2-pane T-Format (`Receive (+)` left | `Payment (−)` right) with dedicated `Cash`, `Bank`, and `MFS` columns, pinned Opening Balance banner, and Closing Balance reconciliation strip (`Closing = Opening + Receipt − Payment`).
  - `md` to `< @[1160px]/main`: Clean stacked Receive (+) & Payment (−) glass cards (or quick tab switcher) so amounts never clip on `1280px–1366px` laptops with expanded sidebar.
  - `< 768px` mobile: Channel summary cards + segmented filter tabs (`All | Receive (+) | Payment (−)`) rendering zero-scroll glass transaction cards.
- **Voucher Form Modal (`components/accounting/VoucherFormModal.tsx`):**
  - Reuses frozen `DialogContent` (`sm:max-w-[740px]`), `DialogHeader` (icon tile + title), `DialogBody` (thin modal scrollbar), and `DialogFooter` (live `Dr = Cr` status badge on left + `Save Draft` / `Submit for Approval` buttons on right).
  - Compact 4-pill mode selector (`RV+`, `PV−`, `CV`, `JV`) switches fields cleanly without vertical bloat; `JV` supports dynamic Add/Remove line rows with live `Decimal.js` balance validation.
- **Cheque Clearance & Voucher Detail Drawer/Modal:**
  - Dedicated compact `Dialog` modal to view full voucher lines (`Dr`/`Cr` table), audit trail (`Created by`, `Approved by`, `Rejected/Void reason`), and perform cheque lifecycle transitions (`Mark Pending Encashment`, `Mark Cleared` with clearance date, `Mark Dishonored`, `Cancel Cheque`).
- **Ledger & Trial Balance:**
  - Reuse `DataTable` with custom `renderMobileCard` + `mobileFooter` (total Dr/Cr & balance pill) and `PageHeader` + date-range / account-head toolbar filters cleanly adapted inside `@container/main`.

---

## 7. Proposed File-by-File Execution Plan for Batch 2B

### 7.1 Files to Create (10)

| File Path | Responsibility |
| :--- | :--- |
| `lib/accounting-reports.ts` | Pure server-side `Decimal.js` engines for T-Format Cashbook, General Ledger, Trial Balance, Live `GENERAL` Consolidated Dashboard, Live `/general/expenses`, Live Project Dashboard, and Pending Cheque Alerts. |
| `actions/voucher.actions.ts` | Zod-validated Server Actions: `createVoucherAction`, `updateDraftVoucherAction`, `submitVoucherAction`, `approveVoucherAction`, `rejectVoucherAction`, `voidVoucherAction`, `deleteDraftVoucherAction`, and `updateChequeStatusAction` — with TiDB-safe `voucherNo` sequence retry, strict double-entry checks, atomic `logAuditEvent(..., tx)`, and `safeNotify`. |
| `components/accounting/VoucherFormModal.tsx` | Compact edge-to-edge `Dialog` modal supporting `RV+`, `PV−`, `CV`, and multi-line `JV`, Cash/Bank+Cheque/MFS+TrxID channel fields, and live `Decimal.js` balance verification. |
| `components/accounting/VoucherDetailModal.tsx` | Read-only voucher breakdown (`VoucherLine` Dr/Cr table, Maker/Checker metadata, Cheque status timeline & clearance action controls, Reject/Void reason input). |
| `components/accounting/VoucherWorkspaceClient.tsx` | Reusable live Voucher Register & Cheque Queue workspace for both `GENERAL` and Projects (status/mode/channel filters, KPI strip, `DataTable` + mobile cards, quick Submit/Approve/Reject/Void/Cheque actions). |
| `components/accounting/CashbookWorkspaceClient.tsx` | Reusable live T-Format Cashbook (`Receive +` vs `Payment −`, separate `Cash`/`Bank`/`MFS` opening & closing balances, date-range selector, zero-scroll mobile card view). |
| `components/accounting/LedgerWorkspaceClient.tsx` | Reusable live General Ledger (Account Head selector, date range, category-aware opening & running balance, `DataTable` + mobile cards). |
| `components/accounting/TrialBalanceWorkspaceClient.tsx` | Reusable live Trial Balance (`asOf` / date-range filter, category filter, Opening + Period + Closing Dr/Cr columns, exact `Total Dr = Total Cr` verification strip & Opening Balance Equity diagnostic if unbalanced). |
| `docs/reports/phase2b-changes-report.md` | Mandatory post-implementation change report generated at the end of Batch 2B. |

*(Plus optional `lib/dhaka-date.ts` small helper for consistent `Asia/Dhaka` fiscal-year / date-range boundaries and `daysPending` math.)*

### 7.2 Files to Modify (18)

| File Path | Planned Change |
| :--- | :--- |
| `lib/money.ts` | Replace `dec.abs().toNumber()` in `formatBDT` with exact string-based lakh/crore grouping. |
| `lib/rbac.ts` | Add `requireActionAnyPermission(permissionKeys: string[])` for unified Phase 1 / Phase 2 permission checks. |
| `types/index.ts` | Add/move dashboard DTO interfaces (`ProjectFinancialSummary`, `GeneralAdminExpenseRow`, `LiquidityChannel`, `PendingChequeAlert`) and add Batch 2B serialized types for Vouchers, VoucherLines, Cheques, Cashbook, Ledger, and Trial Balance. |
| `actions/accounting-setup.actions.ts` | *(Subject to Decision #2 below)* Sync linked `AccountHead.openingBalance` when `TreasuryAccount.openingBalance` changes so Cashbook and Ledger openings stay aligned. |
| `app/(workspace)/general/voucher/page.tsx` | Wire live `VoucherWorkspaceClient` for `GENERAL`. |
| `app/(workspace)/general/cashbook/page.tsx` | Wire live `CashbookWorkspaceClient` for `GENERAL`. |
| `app/(workspace)/general/ledger/page.tsx` | Wire live `LedgerWorkspaceClient` for `GENERAL`. |
| `app/(workspace)/general/trial-balance/page.tsx` | Wire live `TrialBalanceWorkspaceClient` for `GENERAL`. |
| `app/(workspace)/projects/[projectSlug]/voucher/page.tsx` | Wire live `VoucherWorkspaceClient` for `[projectSlug]`. |
| `app/(workspace)/projects/[projectSlug]/cashbook/page.tsx` | Wire live `CashbookWorkspaceClient` for `[projectSlug]`. |
| `app/(workspace)/projects/[projectSlug]/ledger/page.tsx` | Wire live `LedgerWorkspaceClient` for `[projectSlug]`. |
| `app/(workspace)/projects/[projectSlug]/trial-balance/page.tsx` | Wire live `TrialBalanceWorkspaceClient` for `[projectSlug]`. |
| `app/(workspace)/general/page.tsx` | Wire live `getGeneralLiveDashboardData` (retiring `lib/dummy-data.ts`). |
| `app/(workspace)/general/expenses/page.tsx` | Wire live `getGeneralAdminExpenses` (retiring `lib/dummy-data.ts`). |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | Wire live `getProjectLiveDashboardData` (retiring `lib/dummy-data.ts`). |
| `components/dashboard/GeneralDashboardClient.tsx` | Switch type imports to `@/types`; dynamic treasury channel subtitles; clean empty states when no expenses or pending cheques exist yet. |
| `components/dashboard/GeneralExpensesClient.tsx` | Switch type import to `@/types`; support live channel values (`Cash`, `Bank`, `bKash`, `Nagad`, `Rocket`, `Journal`). |
| `components/dashboard/ProjectModuleViews.tsx` | Retain `StaffPayrollModuleView` cleanly for Batch 2C (unused preview views can be pruned or kept until Batch 2C cleanup). |

### 7.3 Strictly Frozen Files (ZERO Modifications Allowed in Batch 2B)
- `prisma/schema.prisma` *(zero schema migration needed)*
- `app/globals.css`, `app/layout.tsx`
- `app/(auth)/login/**`, `components/auth/**`
- `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`
- `components/layout/AppSidebar.tsx`, `Topbar.tsx`, `TopbarClock.tsx`, `NotificationBell.tsx`, `FloatingQuickActions.tsx`, `WorkspaceFooter.tsx`, `UserNav.tsx`, `WorkspaceShell.tsx`
- `components/shared/CisBrandMark.tsx`

---

## 8. Concise Pre-Coding Decisions / Open Risks (Confirm Before Batch 2B)

Please review and confirm these **5 decisions** before giving the green light for Batch 2B:

1. **Bank Cheque Accounting Treatment (`PV` with Cheque):**
   - **Option A (Recommended — Direct Bank Posting + Cheque Register):** Approving a bank-cheque `PV` credits the linked Bank `AccountHead` immediately (matching the Cashbook Bank column right away), while `ChequeRecord` tracks `ISSUED` -> `PENDING_ENCASHMENT` -> `CLEARED` / `DISHONORED` / `CANCELLED`, and the Dashboard `Cash-in-Transit` card sums un-cleared cheques. Marking a cheque `DISHONORED` prompts/allows voiding the voucher.
   - **Option B (Two-Step `1040 Cash-in-Transit` Auto-Clearing):** Approving a bank-cheque `PV` credits `1040 Cash-in-Transit / Pending Cheques`; marking the cheque `CLEARED` auto-creates an `APPROVED` system clearing entry (`Dr 1040 Cash-in-Transit`, `Cr Bank AccountHead`).
2. **Opening Balance Auto-Sync Between `TreasuryAccount` and `AccountHead`:**
   - Confirm whether saving a `TreasuryAccount`'s `openingBalance` in `actions/accounting-setup.actions.ts` should automatically sync its linked `AccountHead.openingBalance` to the sum of active treasury accounts mapped to that head (preventing Cashbook vs. Ledger/Trial Balance opening drift).
3. **Maker-Checker Self-Approval Rule:**
   - Confirm whether **strict segregation** (`createdById !== auth.user.id`) applies to everyone, OR whether `Admin` (`role.slug === "admin"`) is permitted to self-approve/override during solo operation while non-admin checkers (`Accounts Manager`) remain strictly blocked from approving their own vouchers. *(Recommended: strict `createdById !== auth.user.id` for non-admins, allow `Admin` self-approval with an explicit `selfApproved: true` audit flag — or strict for all if you prefer testing with `Project Accountant` + `Accounts Manager`.)*
4. **Live Dashboard Behavior on Empty Database (`৳0` Clean State vs. Starter Sample Vouchers):**
   - Once Batch 2B switches `/general` and `/projects/[slug]` from `lib/dummy-data.ts` to live `APPROVED` Prisma aggregations, all KPI cards will show real **`৳0`** until vouchers are posted and approved. Confirm we should keep the DB clean (`৳0` until real vouchers are created, zero fake seed vouchers) — or whether you want an optional demo-only voucher seed. *(Recommended: clean `৳0` real DB state — no fake accounting entries!)*
5. **`GENERAL` Income Scope in General Variance:**
   - Confirm `Total Income` on the `GENERAL` Dashboard = `Sum(All Active Projects' APPROVED INCOME heads) + GENERAL's own APPROVED INCOME heads` (strictly excluding `LIABILITY` / `BANK_LOAN` heads), and `General Admin Expenses` = `Sum(GENERAL's APPROVED EXPENSE heads)`.
