# Pre-Seed Technical Audit Report — Reversible Demo Data Seeder (`seed-demo.ts` & `cleanup-demo.ts`)

- **Project:** Community Initiative Society (CIS) Accounts & Staff Management (`accounts.cis-bd.org` / `cis-mgm.vercel.app`)
- **Audit Mode:** Strictly Read-Only (zero source/schema/DB modifications)
- **Target Scope:** Reversible, double-entry-balanced FY `2026-27` (July–December 2026) demo data seeder (`prisma/seed-demo.ts`) and surgical cleanup script (`prisma/cleanup-demo.ts`) for local MySQL & TiDB Cloud.

---

## 1. Critical Findings Upfront (Must Address Before Coding `seed-demo.ts`)

### Finding 1 (CRITICAL): Zod `.cuid()` Validation Rejects `"demo_vch_001"` IDs
Across **8 Server Action files**, entity IDs are strictly validated with `z.string().trim().cuid(...)`:
- `actions/voucher.actions.ts` (`L59, L65, L97, L101, L105, L114`): `accountHeadId`, `voucherId`, `chequeId`
- `actions/advance.actions.ts` (`L40, L54, L64`): `projectId`, `treasuryAccountId`, `advanceId`
- `actions/loan.actions.ts` (`L41, L54, L64, L70`): `projectId`, `treasuryAccountId`, `loanId`
- `actions/payroll.actions.ts` (`L60, L89, L94, L99, L108, L112, L115, L455`): `projectId`, `staffId`, `itemId`, `runId`, `treasuryAccountId`
- `actions/pf.actions.ts` (`L43, L47`): `staffId`, `treasuryAccountId`
- `actions/accounting-setup.actions.ts` (`L73, L96, L120, L125, L129, L154, L155`): `projectId`, `accountHeadId`, `treasuryAccountId`
- `actions/notification.actions.ts` (`L13`): `notificationId`
- `actions/project.actions.ts` (`L67, L104`): `projectId`

Verified directly against installed `zod@3.25.76`:
- `z.string().cuid().safeParse("demo_vch_001")` → **`false`** (would break interactive approval of seeded `DRAFT`/`SUBMITTED` vouchers, clearing seeded pending cheques, adjusting seeded advances, repaying seeded loans, editing/disbursing seeded payroll runs, and recording PF withdrawals!).
- `z.string().cuid().safeParse("cdemo0000000000000vch0001")` → **`true`**!

**Locked Solution:** Use deterministic **25-character valid CUID-format IDs** with a reserved prefix **`cdemo`** (lowercase alphanumeric only, zero underscores or hyphens), e.g.:
- Helper: `demoId(kind: string, seq: number)` → `` `cdemo${kind.padEnd(4, "0")}${String(seq).padStart(16, "0")}` `` (exact length 25, e.g., `cdemovch00000000000000001`, `cdemochq00000000000000001`, `cdemostf00000000000000001`).
- Passes **100%** of `z.string().cuid()` guards across the entire codebase.
- Requires **zero `[DEMO]` prefixes** in visible UI names/narrations/remarks.
- Allows `prisma/cleanup-demo.ts` to identify and delete every demo row cleanly via `where: { id: { startsWith: "cdemo" } }` with zero risk of colliding with Prisma's auto-generated CUIDs (which encode real current timestamps like `cm...`).

---

### Finding 2 (CRITICAL): Exact `ProvidentFundTransaction` Column Names Differ from Prose Summary
Inspecting `prisma/schema.prisma` (`L587–L607`), the **actual** column names on `ProvidentFundTransaction` (`pf_transactions`) are:
- **`staffId`** (NOT `staffMemberId`)
- **`txDate DateTime`** (NOT `transactionDate`, and NOT `@db.Date` — store using `toDhakaNoon(ymd)`)
- **`remarks String? @db.VarChar(255)`** (NOT `narration`)

All date fields across all 13 Phase 2 models use `DateTime` (MySQL `DATETIME(3)`), stored via `toDhakaNoon(ymd)` (`lib/dhaka-date.ts:L43`) so UTC storage never shifts backward into the previous Bangladesh calendar day.

---

### Finding 3 (IMPORTANT): Why Live `cis-mgm.vercel.app` Currently Shows `Projects (3)`
`prisma/seed.ts` (`L16–L74`) already defines **all 6 workspaces** (`GENERAL`, `NPF`, `DANISH_TV`, `DFAT`, `CAMP_14_ROHINGYA`, `CAMP_15_ROHINGYA`), **10 centers**, and calls `seedProjectAccountingDefaults` for all 6.
- Live TiDB Cloud shows `Projects (3)` because `prisma/seed.ts` was run during Phase 1 (before Batch 2A added `CAMP_14_ROHINGYA` and `CAMP_15_ROHINGYA`) and has not yet been re-run against TiDB Cloud.
- `prisma/seed.ts` is **100% additive & idempotent** (uses `upsert` for projects/centers/roles/permissions and `createMany({ skipDuplicates: true })` for `RolePermission` and `UserProjectAccess`, and never resets existing users' passwords or custom permissions).
- **Recommended Execution Order:**
  1. Run `npx prisma db seed` against TiDB Cloud first to provision `CAMP_14_ROHINGYA`, `CAMP_15_ROHINGYA`, their centers, `UserProjectAccess`, and starter COA/Treasury defaults across all 6 workspaces.
  2. Have `prisma/seed-demo.ts` **dynamically detect all active projects** (`prisma.project.findMany({ where: { isActive: true } })`), idempotently invoke `seedProjectAccountingDefaults`, `ensureWorkspacePfHead`, and (for `GENERAL`) `ensureGeneralInterestHead` on every active workspace before seeding financial transactions—so it works seamlessly whether 3, 5, or 7 projects exist, without duplicating or wiping any existing project/user.

---

### Finding 4 (HIGH PRIORITY): Server Wall Clock vs. July–December 2026 Dates on Vercel
Inspecting `lib/dhaka-date.ts` and `lib/accounting-reports.ts`:
- `getGeneralLiveDashboardData` (`/general`) and `getProjectsDirectoryData` (`/projects`) query **all `APPROVED` vouchers with no date filter** — July–Dec 2026 rows will always appear immediately.
- **However**, 3 live engines compare `voucherDate` / `chequeDate` against **server `new Date()`**:
  1. `getWorkspaceCashbookData`, `getWorkspaceLedgerData`, `getWorkspaceTrialBalanceData` default `fromYmd`/`toYmd` via `getDefaultFiscalRangeYmd(new Date())` and filter `voucherDate <= toDate` (`lib/dhaka-date.ts:L55–L86`).
  2. `getProjectLiveDashboardData` builds the 6-month trend chart via `getLastSixDhakaMonths(new Date())` (`lib/accounting-reports.ts:L1860`, `lib/dhaka-date.ts:L109`).
  3. `Pending Cheque Alerts` calculates `daysPending = diffDhakaDays(chq.chequeDate, new Date())` (clamped at `>= 0`; overdue badge requires `daysPending > 3`).

- **Impact:** On a server whose wall clock is **Dec 29, 2026**, `Jul–Dec 2026` dates (`2026-07-05` → `2026-12-28`, with overdue pending cheques dated `2026-12-20` & `2026-12-22`) align **100%** with `FY 2026-27`, the 6-month chart (`Jul–Dec`), default Cashbook/Ledger/Trial Balance range, and `>3d` overdue cheque alerts.
- **Edge Case Warning:** If Vercel's production server UTC clock differs from your local PC clock (e.g., if real-world UTC is earlier than July 2026), future-dated `Jul–Dec 2026` vouchers will not show in default-range Cashbook/Ledger/Trial Balance until the user selects `2026-07-01` to `2026-12-31`, and `daysPending` would clamp to `0`.
- **Recommendation:** Before running `seed-demo.ts` on TiDB Cloud, verify the date displayed on the live deployment, or support an optional CLI flag (`--anchor=YYYY-MM-DD`, defaulting to `2026-12-29` for FY 2026-27) so all dates and 6-month buckets can match either fixed `Jul–Dec 2026` or the live server date cleanly.

---

## 2. Exact Verified Schema Reference (All 13 Phase 2 Tables + Governance Tables)

Verified line-by-line from `prisma/schema.prisma`:

| # | Model (`@@map`) | Key Required Fields & Types | Unique Constraints | Foreign Keys & `onDelete` |
|---|---|---|---|---|
| 1 | `AccountHead` (`account_heads`) | `projectId`, `code` (`VarChar(40)`), `name` (`VarChar(160)`), `category` (`ASSET\|LIABILITY\|INCOME\|EXPENSE\|EQUITY`), `subType` (`AccountSubType @default(OTHER)`), `openingBalance` (`Decimal(15,2) @default(0)`), `openingType` (`DEBIT\|CREDIT @default(DEBIT)`), `isSystem` (`Bool @default(false)`), `isActive` (`Bool @default(true)`) | `(projectId, code)` | `projectId → Project` (**Restrict**) |
| 2 | `TreasuryAccount` (`treasury_accounts`) | `projectId`, `accountHeadId`, `code` (`VarChar(40)`), `name` (`VarChar(140)`), `channel` (`CASH\|BANK\|MFS\|NON_CASH`), `institution?` (`VarChar(120)`), `accountNumber?` (`VarChar(64)`), `branchName?` (`VarChar(120)`), `openingBalance` (`Decimal(15,2) @default(0)`), `isActive` (`Bool @default(true)`) | `(projectId, code)` | `projectId → Project` (**Restrict**), `accountHeadId → AccountHead` (**Restrict**) |
| 3 | `Voucher` (`vouchers`) | `voucherNo` (`VarChar(48)`), `projectId`, `voucherDate` (`DateTime`), `mode` (`RV\|PV\|CV\|JV`), `channel` (`CASH\|BANK\|MFS\|NON_CASH`), `treasuryAccountId?`, `counterTreasuryAccountId?`, `totalAmount` (`Decimal(15,2)`), `payeeOrSource?` (`VarChar(160)`), `narration` (`VarChar(500)`), `mfsProvider?` (`VarChar(32)`), `mfsTrxId?` (`VarChar(64)`), `status` (`DRAFT\|SUBMITTED\|APPROVED\|REJECTED\|VOID @default(DRAFT)`), `createdById`, `approvedById?`, `approvedAt?`, `rejectedReason?` (`VarChar(300)`) | `voucherNo` | `projectId` (**Restrict**), `treasuryAccountId` (**Restrict**), `counterTreasuryAccountId` (**Restrict**), `createdById` (**Restrict**), `approvedById` (SetNull) |
| 4 | `VoucherLine` (`voucher_lines`) | `voucherId`, `accountHeadId`, `debit` (`Decimal(15,2) @default(0)`), `credit` (`Decimal(15,2) @default(0)`), `lineMemo?` (`VarChar(255)`) | — | `voucherId → Voucher` (**Cascade**), `accountHeadId → AccountHead` (**Restrict**) |
| 5 | `ChequeRecord` (`cheque_records`) | `voucherId`, `projectId`, `treasuryAccountId`, `chequeNo` (`VarChar(64)`), `chequeDate` (`DateTime`), `payeeName` (`VarChar(160)`), `bankName` (`VarChar(120)`), `amount` (`Decimal(15,2)`), `status` (`ISSUED\|PENDING_ENCASHMENT\|CLEARED\|DISHONORED\|CANCELLED @default(ISSUED)`), `clearedAt?`, `remarks?` (`VarChar(255)`) | `voucherId` | `voucherId → Voucher` (**Restrict**), `projectId` (**Restrict**), `treasuryAccountId` (**Restrict**) |
| 6 | `AdvanceRecord` (`advance_records`) | `projectId`, `advanceDate` (`DateTime`), `accountTitle` (`VarChar(160)`), `purpose` (`VarChar(300)`), `amount` (`Decimal(15,2)`), `adjustedAmount` (`Decimal(15,2) @default(0)`), `status` (`PENDING\|PARTIAL\|SETTLED @default(PENDING)`), `disbursementVoucherId?`, `createdById` | — | `projectId` (**Restrict**), `disbursementVoucherId → Voucher` (SetNull), `createdById` (**Restrict**) |
| 7 | `AdvanceAdjustment` (`advance_adjustments`) | `advanceId`, `adjustmentDate` (`DateTime`), `amount` (`Decimal(15,2)`), `voucherId?`, `remarks?` (`VarChar(255)`) | — | `advanceId → AdvanceRecord` (**Cascade**), `voucherId → Voucher` (SetNull) |
| 8 | `LoanRecord` (`loan_records`) | `projectId`, `loanDate` (`DateTime`), `lenderTitle` (`VarChar(160)`), `loanAccountNo?` (`VarChar(64)`), `principalAmount` (`Decimal(15,2)`), `interestAmount` (`Decimal(15,2) @default(0)`), `interestRate?` (`Decimal(5,2)`), `monthlyInstallment` (`Decimal(15,2) @default(0)`), `totalPaid` (`Decimal(15,2) @default(0)`), `status` (`ACTIVE\|PAID @default(ACTIVE)`), `receiptVoucherId?`, `createdById` | — | `projectId` (**Restrict**), `receiptVoucherId → Voucher` (SetNull), `createdById` (**Restrict**) |
| 9 | `LoanRepayment` (`loan_repayments`) | `loanId`, `repaymentDate` (`DateTime`), `principalPaid` (`Decimal(15,2)`), `interestPaid` (`Decimal(15,2) @default(0)`), `totalPaid` (`Decimal(15,2)`), `voucherId?`, `remarks?` (`VarChar(255)`) | — | `loanId → LoanRecord` (**Cascade**), `voucherId → Voucher` (SetNull) |
| 10 | `StaffMember` (`staff_members`) | `projectId`, `employeeCode` (`VarChar(32)`), `fullName` (`VarChar(140)`), `designation` (`VarChar(120)`), `phone?` (`VarChar(32)`), `basicSalary` (`Decimal(15,2)`), `allowances` (`Decimal(15,2) @default(0)`), `defaultDeduction` (`Decimal(15,2) @default(0)`), `pfEnabled` (`Bool @default(false)`), `pfRate` (`Decimal(5,2) @default(0)`), `paymentChannel` (`PaymentChannel @default(BANK)`), `bankOrMfsAccount?` (`VarChar(80)`), `joiningDate` (`DateTime`), `isActive` (`Bool @default(true)`) | **`employeeCode` (GLOBAL)** | `projectId → Project` (**Restrict**) |
| 11 | `PayrollRun` (`payroll_runs`) | `projectId`, `payrollMonth` (`VarChar(7)` `"YYYY-MM"`), `totalGross`, `totalDeductions`, `totalPf` (`@default(0)`), `totalNet`, `status` (`DRAFT\|APPROVED\|PAID @default(DRAFT)`), `voucherId?`, `createdById`, `approvedById?` | **`(projectId, payrollMonth)`** | `projectId` (**Restrict**), `voucherId → Voucher` (SetNull), `createdById` (**Restrict**), `approvedById` (SetNull) |
| 12 | `PayrollItem` (`payroll_items`) | `payrollRunId`, `staffId`, `basicSalary`, `allowances`, `deductions`, `pfDeduction` (`@default(0)`), `netPayable`, `paymentRef?` (`VarChar(80)`) | — | `payrollRunId → PayrollRun` (**Cascade**), `staffId → StaffMember` (**Restrict**) |
| 13 | `ProvidentFundTransaction` (`pf_transactions`) | `projectId`, **`staffId`**, `payrollRunId?`, `voucherId?`, **`txDate`** (`DateTime`), `type` (`CONTRIBUTION\|WITHDRAWAL\|ADJUSTMENT`), `amount` (`Decimal(15,2)`), **`remarks?`** (`VarChar(255)`), `createdById` | — | `projectId` (**Restrict**), `staffId → StaffMember` (**Restrict**), `payrollRunId → PayrollRun` (SetNull), `voucherId → Voucher` (SetNull), `createdById` (**Restrict**) |
| 14 | `AuditLog` (`audit_logs`) | `userId?`, `projectId?`, `action`, `entityType`, `entityId?`, `metadata` (`Json?`), `ipAddress?`, `userAgent?` (`VarChar(512)`) | — | `userId` (SetNull), `projectId` (SetNull) |
| 15 | `Notification` (`notifications`) | `userId`, `projectId?`, `title` (`VarChar(160)`), `message` (`VarChar(500)`), `category` (`VarChar(32)`), `severity` (`VarChar(16) @default("INFO")`), `actionUrl?` (`VarChar(255)`), `isRead` (`Bool @default(false)`), `readAt?`, `metadata` (`Json?`) | — | `userId` (Cascade), `projectId` (SetNull) |

---

## 3. Exact Starter `AccountHead` & `TreasuryAccount` Codes (`lib/accounting-defaults.ts`)

### A. System `AccountHead` Codes Provisioned per Workspace

| Code | Name (`CIS Central` / Project) | Category | `subType` | `openingType` | Scope |
|---|---|---|---|---|---|
| `1010` | `{Scope} Cash in Hand` | `ASSET` | `CASH` | `DEBIT` | All Workspaces |
| `1020` | `{Scope} Main Bank Account` | `ASSET` | `BANK` | `DEBIT` | All Workspaces |
| `1030` | `{Scope} bKash Corporate Wallet` | `ASSET` | `MFS` | `DEBIT` | All Workspaces |
| `1040` | `Cash-in-Transit / Pending Cheques` | `ASSET` | `CASH_IN_TRANSIT` | `DEBIT` | All Workspaces |
| `1100` | `Staff & Vendor Advance Receivable` | `ASSET` | `ADVANCE_RECEIVABLE` | `DEBIT` | `CIS Central` (`GENERAL`) only |
| `2010` | `Bank & Institutional Loan Payable` | `LIABILITY` | `BANK_LOAN` | `CREDIT` | `CIS Central` (`GENERAL`) only |
| `2020` | `Provident Fund Payable (Employee PF)` | `LIABILITY` | `OTHER` | `CREDIT` | All Workspaces (`ensureWorkspacePfHead`) |
| `3010` | `Accumulated Fund & Reserves` | `EQUITY` | `EQUITY_RESERVE` | `CREDIT` | All Workspaces |
| `4010` | `General & Unrestricted Income` / `Donor Grant Income` | `INCOME` | `GENERAL_INCOME` / `GRANT_INCOME` | `CREDIT` | All Workspaces |
| `5010` | `Head Office Administrative Expenses` / `Project Operational Expenses` | `EXPENSE` | `ADMIN_EXPENSE` / `PROJECT_EXPENSE` | `DEBIT` | All Workspaces |
| `5020` | `Staff Salary & Allowances` | `EXPENSE` | `PAYROLL_EXPENSE` | `DEBIT` | All Workspaces |
| `5030` | `Bank Loan Interest & Finance Charges` | `EXPENSE` | `ADMIN_EXPENSE` | `DEBIT` | `CIS Central` (`GENERAL`) only (`ensureGeneralInterestHead`) |

*(Optional demo-only custom sub-heads like `4020 Local Donor Contributions`, `5040 Office Rent & Utilities`, `5050 Medical & Field Supplies`, `5060 Training & Community Outreach` can be created with `cdemo...` IDs and `isSystem: false` so dashboard expense pie/breakdown charts display realistic multi-category distributions and `cleanup-demo.ts` can delete them cleanly after removing demo `VoucherLine`s.)*

### B. System `TreasuryAccount` Codes Provisioned per Workspace

Formula in `buildDefaultTreasuryAccounts`:
`cleanCode = projectCode.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 18)`

| Workspace (`slug`) | Cash (`1010`) | Bank (`1020`) | MFS (`1030`) |
|---|---|---|---|
| `CIS Central` (`general`) | `GENERAL-CASH-01` | `GENERAL-BANK-01` (Sonali Bank PLC) | `GENERAL-MFS-01` (bKash) |
| `NPF` (`npf`) | `NPF-CASH-01` | `NPF-BANK-01` (Dutch-Bangla Bank PLC) | `NPF-MFS-01` (bKash) |
| `DANISH TV` (`danish-tv`) | `DANISH-TV-CASH-01` | `DANISH-TV-BANK-01` (Dutch-Bangla Bank PLC) | `DANISH-TV-MFS-01` (bKash) |
| `DFAT` (`dfat`) | `DFAT-CASH-01` | `DFAT-BANK-01` (Dutch-Bangla Bank PLC) | `DFAT-MFS-01` (bKash) |
| `Camp 14 Rohingya` (`camp-14-rohingya`) | `CAMP-14-ROHINGYA-CASH-01` | `CAMP-14-ROHINGYA-BANK-01` | `CAMP-14-ROHINGYA-MFS-01` |
| `Camp 15 Rohingya` (`camp-15-rohingya`) | `CAMP-15-ROHINGYA-CASH-01` | `CAMP-15-ROHINGYA-BANK-01` | `CAMP-15-ROHINGYA-MFS-01` |

*(Note: `CAMP_14_ROHINGYA` → `CAMP-14-ROHINGYA` is 16 chars, safely within `.slice(0, 18)` and `VarChar(40)`.)*

### C. Opening Balance Synchronization Rule (`syncAccountHeadOpeningFromTreasury`)
Verified in `actions/accounting-setup.actions.ts:L213–L236` and `lib/accounting-reports.ts:L845–L890`:
- `Cashbook` reads `openingBalance` from `TreasuryAccount` (`CASH`, `BANK`, `MFS`).
- `Ledger` & `Trial Balance` read `openingBalance` + `openingType` from `AccountHead`.
- Therefore, for every workspace where demo opening balances are seeded:
  1. Set `TreasuryAccount.openingBalance` on `*-CASH-01`, `*-BANK-01`, `*-MFS-01` (plus optional realistic `accountNumber`).
  2. Synchronize `AccountHead.openingBalance` (`openingType: "DEBIT"`) on `1010`, `1020`, `1030` to the exact `Decimal.js` sum of active Treasury accounts linked to each head.
  3. Set `AccountHead (3010 Accumulated Fund & Reserves)` `openingBalance = Opening(1010) + Opening(1020) + Opening(1030)` with `openingType: "CREDIT"`.
  - **Guaranteed Result:** Trial Balance `totalOpeningDebit === totalOpeningCredit` (`isOpeningBalanced === true`, `openingBalanceDiff === "0.00"`), and Cashbook Opening Total === Ledger Opening Sum of `1010 + 1020 + 1030`.
  - **Clean Reversal Rule:** Store exact demo opening deltas in an idempotent `AuditLog` marker (`id: "cdemoaudit000000000000001"`, `action: "DEMO_DATA_SEEDED"`, `metadata: { openingDeltasByWorkspace: ... }`) so `cleanup-demo.ts` subtracts **only** the exact seeded opening amounts (never wiping any real opening balances entered by users).

---

## 4. Proposed Balanced FY `2026-27` Demo Dataset & Reconciliation Matrix

### A. Opening Balances (Jul 1, 2026 — Balanced against `3010 Accumulated Fund & Reserves`)

| Workspace | `1010` Cash (Dr) | `1020` Bank (Dr) | `1030` MFS (Dr) | `3010` Reserves (Cr) | Opening `Dr - Cr` |
|---|---:|---:|---:|---:|---:|
| `CIS Central` (`general`) | ৳1,50,000 | ৳18,50,000 | ৳2,00,000 | ৳22,00,000 | `0.00` |
| `NPF` (`npf`) | ৳1,20,000 | ৳24,00,000 | ৳1,80,000 | ৳27,00,000 | `0.00` |
| `DANISH TV` (`danish-tv`) | ৳80,000 | ৳14,20,000 | ৳1,00,000 | ৳16,00,000 | `0.00` |
| `DFAT` (`dfat`) | ৳1,00,000 | ৳21,00,000 | ৳1,50,000 | ৳23,50,000 | `0.00` |
| `Camp 14 Rohingya` | ৳75,000 | ৳12,00,000 | ৳1,25,000 | ৳14,00,000 | `0.00` |
| `Camp 15 Rohingya` | ৳65,000 | ৳10,50,000 | ৳85,000 | ৳12,00,000 | `0.00` |

### B. Module-by-Module Transaction Coverage (Jul–Dec 2026)

1. **Vouchers (`RV+`, `PV−`, `CV`, `JV`) & Cheques Across Every Active Workspace:**
   - **6-Month Cadence (Jul, Aug, Sep, Oct, Nov, Dec 2026):** Every active project receives 2–3 `APPROVED` `RV` donor grant tranches (`Dr 1020`, `Cr 4010` + `4020`), monthly `APPROVED` `PV` expenses across `Cash`, `Bank` (with `ChequeRecord`), and `MFS` (`bKash`/`Nagad` with realistic `TrxID`s), 1–2 `APPROVED` `CV` contra transfers (`Bank → Cash` petty cash replenishment & `Bank → MFS`), and 1 `APPROVED` `JV` expense reclassification/accrual.
   - **Maker-Checker Queue:** 1 `DRAFT` + 1 `SUBMITTED` voucher per major workspace created by `npf.accountant` / `accounts.manager` (so logging in as `admin` or `accounts.manager` allows immediate 1-click Maker-Checker approval testing!).
   - **Cheque Clearance & Overdue Alerts:**
     - Historical Jul–Nov bank cheques marked `CLEARED` (with `clearedAt` set 2 days after `chequeDate`).
     - 3 recent Dec cheques (`1` in `CIS Central`, `2` in Projects) marked `PENDING_ENCASHMENT` with `chequeDate` set **6–9 days prior** to Dec 29, 2026 (`2026-12-20`, `2026-12-21`, `2026-12-23`) so `Pending Cheque Alerts` displays both `Overdue (>3d)` and `Pending Encashment`, and `Cash-in-Transit` is non-zero.
2. **`CIS Central` Advances (`/general/advance`, `GL 1100`):**
   - **Adv 1 (`PENDING`):** ৳45,000 disbursed via `PV` (`Dr 1100`, `Cr 1010`), `adjustedAmount = 0.00`.
   - **Adv 2 (`PARTIAL`):** ৳1,20,000 disbursed via `PV` (`Dr 1100`, `Cr 1020`); 1 `JV` expense adjustment of ৳75,000 (`Dr 5010`, `Cr 1100`), remaining balance ৳45,000.
   - **Adv 3 (`SETTLED` via `JV` + `RV` Refund):** ৳80,000 disbursed via `PV` (`Dr 1100`, `Cr 1020`); ৳68,000 `JV` bill adjustment (`Dr 5010`, `Cr 1100`) + ৳12,000 `RV` cash refund (`Dr 1010`, `Cr 1100`), `adjustedAmount = 80,000.00`, balance `0.00`.
   - **Adv 4 (`SETTLED` via full `JV`):** ৳60,000 disbursed via `PV` (`Dr 1100`, `Cr 1030 MFS`); full ৳60,000 `JV` bill adjustment (`Dr 5040`, `Cr 1100`), balance `0.00`.
3. **`CIS Central` Institutional / Bank Loans (`/general/loan`, `GL 2010` + `GL 5030`):**
   - **Loan 1 (`ACTIVE` — Sonali Bank Institutional Working Capital Facility):** Principal ৳12,00,000 (`RV` drawdown: `Dr 1020`, `Cr 2010` — **strictly Liability, NOT Income**), scheduled interest ৳1,08,000 (`9.00%`), monthly installment ৳1,09,000. Seed **3 monthly `PV` repayments** (Oct, Nov, Dec), each `Dr 2010 = 1,00,000`, `Dr 5030 = 9,000`, `Cr 1020 = 1,09,000` → `totalPaid = 3,27,000`, `principalRemaining = 9,00,000`, `GL 2010 Balance = 9,00,000`.
   - **Loan 2 (`PAID` — Short-Term Bridge Loan, BRAC Bank):** Principal ৳4,00,000 (`RV`: `Dr 1020`, `Cr 2010`), interest ৳16,000, repaid in 2 `PV` installments totaling `Dr 2010 = 4,00,000` + `Dr 5030 = 16,000` → `status: "PAID"`, `outstanding = 0.00`.
   - **Verification Invariant:** `GL 2010` closing credit balance equals `9,00,000.00` (matches Loan 1 `principalRemaining`), `Total Income` contains **৳0** from loans, and `GL 5030` interest (৳43,000) flows cleanly into `General Admin Expenses` and `General Variance`.
4. **Staff, Payroll & Employee-Only PF (`/general/staff-payroll`, `/projects/[slug]/staff-payroll`, `/general/pf`):**
   - **Staff Roster:** 6 staff in `CIS Central` (`GEN-001`..`GEN-006`) + 3 staff in `NPF` (`NPF-001`..`NPF-003`) + 2 staff each in `DANISH TV`, `DFAT`, `Camp 14`, `Camp 15` (17 total staff across 6 workspaces) with mixed PF rates (`0%`, `5%`, `8%`, `10%` of Basic Salary).
   - **Monthly Payroll Runs (`PAID`):** 3 paid months (`2026-09`, `2026-10`, `2026-11`) in `CIS Central` and 2 paid months (`2026-10`, `2026-11`) in each active project. Every `PAID` run with `totalPf > 0` posts an exact **3-line `APPROVED` `PV`**:
     - `Dr 5020 Staff Salary & Allowances = totalNet + totalPf`
     - `Cr 1020 Bank = totalNet`
     - `Cr 2020 Provident Fund Payable = totalPf`
     - Plus one `ProvidentFundTransaction` (`type: "CONTRIBUTION"`, `payrollRunId`, `voucherId`) per enrolled staff member whose sum equals `run.totalPf` to the paisa.
   - **Open Payroll Runs (for UI workflow testing):**
     - `CIS Central` `2026-12`: `APPROVED` (ready to test 1-click **Disburse & Post 3-Line PV**).
     - `NPF` `2026-12`: `DRAFT` (created by `hr.officer`, ready to test inline PF/allowance editing and Maker-Checker approval).
   - **Employee PF Withdrawal (`WITHDRAWAL`):** 1 partial/final PF settlement in `CIS Central` (`2026-12-18`, e.g., ৳10,000 for an enrolled staff member whose cumulative contributions exceed ৳10,000): `PV` (`Dr 2020 = 10,000`, `Cr 1020 = 10,000`) + `ProvidentFundTransaction` (`type: "WITHDRAWAL"`, `amount: 10000.00`).

### C. Reconciliation Assertions `seed-demo.ts` Should Self-Verify Before Exiting
1. **Per-Voucher Balance:** Every seeded `Voucher` satisfies `Sum(lines.debit) === Sum(lines.credit) === voucher.totalAmount`.
2. **Per-Workspace Trial Balance:** `totalOpeningDebit === totalOpeningCredit`, `totalPeriodDebit === totalPeriodCredit`, `totalClosingDebit === totalClosingCredit`.
3. **Cashbook vs. Ledger Parity:** For every workspace, Cashbook Closing (`CASH`, `BANK`, `MFS`) equals Ledger Closing of `1010`, `1020`, `1030` (specifically confirming 3-line Payroll `PV`s deduct `totalNet`, not `totalNet + totalPf`).
4. **PF Sub-Ledger vs. GL 2020 Parity:** For every workspace, `Sum(CONTRIBUTION) - Sum(WITHDRAWAL)` in `pf_transactions` equals the Credit closing balance of `2020 Provident Fund Payable`.
5. **Loan Sub-Ledger vs. GL 2010 Parity:** `CIS Central` active loans' remaining principal equals `2010` Credit closing balance; `Total Income` excludes all loan drawdowns.

---

## 5. Safe FK Creation Order (`seed-demo.ts`) & Reverse Deletion Order (`cleanup-demo.ts`)

### A. Creation Order (`prisma/seed-demo.ts` — Idempotent & Re-Runnable)
1. Ensure active workspaces & starter COA/Treasury defaults (`seedProjectAccountingDefaults`, `ensureWorkspacePfHead`, `ensureGeneralInterestHead`).
2. Create optional demo-only secondary `AccountHead`s (`4020`, `5040`, `5050`, `5060`) with `cdemo...` IDs (`isSystem: false`).
3. Apply balanced Opening Balances (`TreasuryAccount` → synced `1010`/`1020`/`1030` DEBIT → matching `3010` CREDIT), recording exact deltas once in `AuditLog` (`id: "cdemoaudit000000000000001"`).
4. Create `StaffMember` rows (`cdemo...` IDs).
5. Create core `Voucher` + `VoucherLine` rows (`RV`, `PV`, `CV`, `JV` across Jul–Dec 2026) with `cdemo...` IDs.
6. Create `ChequeRecord` rows (`CLEARED` & `PENDING_ENCASHMENT`) linked to bank `PV` vouchers.
7. Create `AdvanceRecord` + disbursement `PV` + `AdvanceAdjustment` + settlement `JV`/`RV` rows.
8. Create `LoanRecord` + drawdown `RV` + `LoanRepayment` + installment `PV` (`Dr 2010 + Dr 5030 / Cr 1020`) rows.
9. Create `PayrollRun` + `PayrollItem` + 3-line salary `PV` + `ProvidentFundTransaction` (`CONTRIBUTION`) rows.
10. Create PF `WITHDRAWAL` `PV` (`Dr 2020 / Cr 1020`) + `ProvidentFundTransaction` (`WITHDRAWAL`) row.
11. Create optional demo `AuditLog` & `Notification` records with `cdemo...` IDs.

### B. Exact Reverse Deletion Order (`prisma/cleanup-demo.ts` — Respects Every `onDelete: Restrict`)

Because `ChequeRecord.voucherId`, `PayrollItem.staffId`, `ProvidentFundTransaction.staffId`, `VoucherLine.accountHeadId`, and `Voucher.treasuryAccountId` use **`onDelete: Restrict`**, `cleanup-demo.ts` MUST delete strictly in this reverse dependency order inside a transaction:

1. `providentFundTransaction.deleteMany({ where: { id: { startsWith: "cdemo" } } })` *(releases FK locks on `StaffMember`, `PayrollRun`, `Voucher`)*
2. `payrollItem.deleteMany({ where: { id: { startsWith: "cdemo" } } })` *(releases `Restrict` FK on `StaffMember`)*
3. `payrollRun.deleteMany({ where: { id: { startsWith: "cdemo" } } })` *(releases `voucherId`)*
4. `advanceAdjustment.deleteMany({ where: { id: { startsWith: "cdemo" } } })`
5. `advanceRecord.deleteMany({ where: { id: { startsWith: "cdemo" } } })`
6. `loanRepayment.deleteMany({ where: { id: { startsWith: "cdemo" } } })`
7. `loanRecord.deleteMany({ where: { id: { startsWith: "cdemo" } } })`
8. `chequeRecord.deleteMany({ where: { id: { startsWith: "cdemo" } } })` *(MUST run before `Voucher` due to `Restrict`)*
9. `voucherLine.deleteMany({ where: { voucherId: { startsWith: "cdemo" } } })` *(explicit safety before `Voucher` delete)*
10. `voucher.deleteMany({ where: { id: { startsWith: "cdemo" } } })`
11. `staffMember.deleteMany({ where: { id: { startsWith: "cdemo" } } })` *(safe once `PayrollItem` & `ProvidentFundTransaction` deleted)*
12. `accountHead.deleteMany({ where: { id: { startsWith: "cdemo" }, isSystem: false } })` *(only removes demo-created custom heads; skips any head referenced by non-demo lines)*
13. Revert exact demo opening balance deltas recorded in `AuditLog (id: "cdemoaudit000000000000001")` on `TreasuryAccount` + `1010`/`1020`/`1030`/`3010`, then delete `notification` and `auditLog` rows where `id: { startsWith: "cdemo" }`.

---

## 6. Runner Setup & Collision Safeguards

### Runner Check (`package.json`)
- **`tsx` version:** `tsx@^4.19.4` is installed in `devDependencies`.
- **Existing Prisma seed config:** `"prisma": { "seed": "tsx prisma/seed.ts" }` and `"db:seed": "tsx prisma/seed.ts"`.
- **Exact Future PowerShell Commands (after Step 2 implementation):**
  - Sync missing `Camp 14` & `Camp 15` projects safely: `npx prisma db seed`
  - Seed balanced demo dataset: `npx tsx prisma/seed-demo.ts`
  - Cleanly remove demo dataset: `npx tsx prisma/cleanup-demo.ts`

### Collision Prevention Checklist
1. **Voucher Numbers (`vouchers.voucherNo` `@unique`):** `computeNextVoucherNo` (`lib/voucher-engine.ts:L29`) uses `orderBy: { voucherNo: "desc" }` and increments the 4-digit suffix. Demo vouchers should use standard prefixes (`GEN-RV-2026-0001`, `NPF-PV-2026-0001`, etc.) AND check for existing live voucher numbers first (starting after any existing max sequence if live rows already exist), so live user vouchers created later seamlessly continue at the next sequence number.
2. **Employee Codes (`staff_members.employeeCode` globally `@unique`):** Use clean workspace-prefixed codes (`GEN-001..006`, `NPF-001..003`, `DTV-001..002`, `DFT-001..003`, `C14-001..002`, `C15-001..002`) and check existing DB codes before inserting to prevent `P2002` collisions.
3. **Payroll Month (`@@unique([projectId, payrollMonth])`):** Before creating each `(projectId, payrollMonth)` demo run, check whether a non-demo run already occupies that slot and skip cleanly if occupied.
4. **Idempotency Guard:** If `cdemoaudit000000000000001` already exists, `seed-demo.ts` should exit cleanly with a friendly message (or require `--force` to run `cleanup-demo` first), preventing duplicate opening balance deltas or duplicate transactions if accidentally run twice.
5. **Maker-Checker Users:** Resolve existing seeded users (`admin@cis-bd.org`, `manager@cis-bd.org`, `npf.accountant@cis-bd.org`, `hr@cis-bd.org`) dynamically by email with fallback to any active Admin user, ensuring `createdById !== approvedById` on every approved demo voucher and payroll run.
6. **Non-Demo FK Safety in `cleanup-demo.ts`:** If a live user approves/adjusts/disburses one of the demo `DRAFT` items (creating a live non-`cdemo` child row pointing to a `cdemo` parent, e.g., a live voucher adjusting a demo advance or a live payroll item referencing a demo staff member), `cleanup-demo.ts` should also catch/unlink or warn cleanly before deleting `cdemo` parents so cleanup never crashes mid-transaction on `P2003` foreign key restriction!
