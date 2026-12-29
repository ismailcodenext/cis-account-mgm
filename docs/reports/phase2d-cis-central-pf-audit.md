# Phase 2D (`CIS Central`, Employee-Only `PF`, and `/projects` Directory) — Strictly Read-Only Pre-Change Audit Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management System (`accounts.cis-bd.org`)  
**Audit Scope:** Phase 2D — `GENERAL → CIS Central` UI Rebranding, Employee-Only Provident Fund (`PF`) deducted from Basic Salary, Main Dashboard (`/general`) Restructure (`CIS Central` segment before `Projects` segment, zero individual project names), and New `/projects` Directory Hub  
**Mode:** Strictly Read-Only Inspection (Zero source, config, CSS, or Prisma schema files modified)

---

## 1. Executive Summary

- **Schema Migration Required (1 Minimal, TiDB-Safe Additive Migration):**
  - Unlike Batch 2B/2C, Phase 2D requires **1 additive-only Prisma migration** (`phase2d_provident_fund`) adding 4 nullable/defaulted columns across `staff_members`, `payroll_items`, and `payroll_runs`, plus 1 new table (`pf_transactions`) and 1 brand-new enum (`PfTransactionType`).
  - **Zero `ALTER TABLE ... MODIFY COLUMN ENUM` risk on existing tables:** Rather than altering the existing `AccountSubType` MySQL/TiDB enum, Account Head `2020` (`Provident Fund Payable (Employee PF)`) cleanly reuses `category: LIABILITY` + `subType: OTHER` + fixed canonical `code: "2020"` (exact same TiDB-safe pattern already proven by `5030 Bank Loan Interest & Finance Charges`).
- **Two Critical Technical Findings Caught Before Coding:**
  1. **Cashbook & Treasury Liquidity Over-Deduction Bug on 3-Line Payroll `PV` (`lib/accounting-reports.ts:401, 1072, 1510`):** Currently `getWorkspaceCashbookData`, `getGeneralLiveDashboardData`, and `getProjectLiveDashboardData` deduct `voucher.totalAmount` (`Sum(Debit)`) from the linked Treasury Account on `PV` vouchers. With Employee PF (`Dr 5020 = 100,000`, `Cr Bank = 95,000`, `Cr 2020 PF = 5,000`), `voucher.totalAmount` is `100,000` while actual Bank outflow is `95,000`. Updating those 3 calculations to sum the voucher line(s) posted to `treasuryAccount.accountHeadId` guarantees **100% reconciliation** between Cashbook, Dashboard Bank Balance, Bank Ledger (`1020`), and Trial Balance.
  2. **Hidden Project-Name Leaks on `/general` (`components/dashboard/GeneralDashboardClient.tsx:649, 895, 957`):** Beyond the Header project pills, `GeneralVarianceCard`, `ProjectComparisonChart`, and `Project Breakdown Matrix`, individual project names/codes ALSO appear inside `Pending Cheque Alerts` (`chq.projectCode`) and `Treasury Channel Register` (`ch.accountName` like `"NPF Primary Operating Bank"` + `ch.projectScope`). Scrubbing/scoping these ensures **strictly zero individual project names** leak onto the main `/general` screen.
- **Design Freeze Compliance:** Zero edits needed to `app/globals.css`, `app/layout.tsx`, Login Page, `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`, `CisBrandMark.tsx`, `StatusBadge.tsx`, or the sidebar footer dock layout. Only targeted text/icon/nav-item additions touch `config/navigation.ts`, `AppSidebar.tsx`, `Topbar.tsx`, and `FloatingQuickActions.tsx`.

---

## 2. Proposed TiDB-Safe Additive Prisma Schema Changes

Inspected against `prisma/schema.prisma` (lines 19–33, 358–404, 512–566) and `lib/accounting-defaults.ts`:

### 2.1 Exact Additive Changes (`prisma/schema.prisma`)
1. **New Enum (brand-new table only — zero existing-table rebuild):**
   ```prisma
   enum PfTransactionType {
     CONTRIBUTION
     WITHDRAWAL
     ADJUSTMENT
   }
   ```
2. **Additive Columns with Safe Defaults on Existing Tables (100% backward-compatible with pre-2D rows):**
   - `StaffMember` (`staff_members`, L512–532):
     - `pfEnabled Boolean @default(false)`
     - `pfRate Decimal @default(0) @db.Decimal(5, 2)`
     - `pfTransactions ProvidentFundTransaction[]`
   - `PayrollItem` (`payroll_items`, L557–566):
     - `pfDeduction Decimal @default(0) @db.Decimal(15, 2)`
   - `PayrollRun` (`payroll_runs`, L534–555):
     - `totalPf Decimal @default(0) @db.Decimal(15, 2)`
     - `pfTransactions ProvidentFundTransaction[]`
   - `Project` (`L165–191`), `User` (`L79–106`), `Voucher` (`L358–404`):
     - Add reverse relation arrays `pfTransactions ProvidentFundTransaction[]` (with named relations `"PfTransactionVoucher"` and `"PfTransactionCreatedBy"`).
3. **New Table `ProvidentFundTransaction` (`@@map("pf_transactions")`):**
   ```prisma
   model ProvidentFundTransaction {
     id           String            @id @default(cuid())
     projectId    String
     project      Project           @relation(fields: [projectId], references: [id], onDelete: Restrict)
     staffId      String
     staff        StaffMember       @relation(fields: [staffId], references: [id], onDelete: Restrict)
     payrollRunId String?
     payrollRun   PayrollRun?       @relation(fields: [payrollRunId], references: [id], onDelete: SetNull)
     voucherId    String?
     voucher      Voucher?          @relation("PfTransactionVoucher", fields: [voucherId], references: [id], onDelete: SetNull)
     txDate       DateTime
     type         PfTransactionType
     amount       Decimal           @db.Decimal(15, 2)
     remarks      String?           @db.VarChar(255)
     createdById  String
     createdBy    User              @relation("PfTransactionCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
     createdAt    DateTime          @default(now())

     @@index([projectId, txDate])
     @@index([staffId, txDate])
     @@index([payrollRunId])
     @@index([voucherId])
     @@index([createdById])
     @@map("pf_transactions")
   }
   ```

### 2.2 Account Head `2020` & Enum Risk Check
- **Enum Decision:** Do **NOT** modify `enum AccountSubType` (`prisma/schema.prisma:19-33`). Reusing `category: "LIABILITY"`, `subType: "OTHER"`, and canonical `code: "2020"` (`name: "Provident Fund Payable (Employee PF)"`, `openingType: "CREDIT"`, `isSystem: true`):
  - Completely avoids MySQL/TiDB `ALTER TABLE account_heads MODIFY COLUMN subType ENUM(...)` table locks/rebuilds.
  - Guarantees `2020` is **never** picked up by `subType: "BANK_LOAN"` queries in `lib/accounting-reports.ts:980, 1117, 1445` or `INCOME` aggregations.
- **Zero-Seed Resilience (`lib/accounting-defaults.ts`):**
  - Add `2020` to `buildDefaultAccountHeads(...)` for **all** workspaces (`CIS Central` and Projects) so newly created projects receive it automatically.
  - Export an idempotent transactional helper `ensureWorkspacePfHead(tx, projectId)` (mirroring `ensureGeneralInterestHead` at `lib/accounting-defaults.ts:265`) called inside `disbursePayrollRunAction` and `recordPfWithdrawalAction` so existing live databases work seamlessly without re-seeding.

---

## 3. Employee-Only PF Double-Entry Math & Multi-Workspace Reconciliation

### 3.1 Per-Staff & Payroll Run Formulas (Exact `Decimal.js`, No Employer Matching)
- **On Staff Profile (`StaffFormModal` & `createStaffMemberAction`/`updateStaffMemberAction`):**
  - Validate `pfRate` in `[0, 50]` (max 2 decimal places); if `!pfEnabled`, normalize `pfRate = "0.00"`.
  - Baseline monthly Employee PF: `pfDeduction = pfEnabled ? basicSalary.mul(pfRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : 0`.
  - Baseline monthly Net: `netSalary = basicSalary + allowances - defaultDeduction - pfDeduction` (strictly validate `>= 0`).
- **On Payroll Run Generation (`generatePayrollRunAction`) & Draft Item Edit (`updatePayrollItemAction`):**
  - Snapshot each active staff's `pfDeduction = round2(basicSalary * pfRate / 100)` into `PayrollItem.pfDeduction` (editable in `DRAFT` runs alongside `allowances` and `deductions`).
  - `PayrollItem.netPayable = basicSalary + allowances - deductions - pfDeduction` (strictly `>= 0`).
  - `PayrollRun.totalGross = sum(basicSalary + allowances)`
  - `PayrollRun.totalDeductions = sum(deductions)` *(non-PF deductions)*
  - `PayrollRun.totalPf = sum(pfDeduction)`
  - `PayrollRun.totalNet = sum(netPayable)`
  - Accounting identity verified on every write: **`totalGross - totalDeductions === totalNet + totalPf`**.
- **Backward Compatibility:** Existing pre-2D payroll runs/items automatically have `pfDeduction = 0.00` and `totalPf = 0.00`, preserving 100% of existing numbers without migration scripts.

### 3.2 Double-Entry Posting Matrix

| Operation | Mode | Debit Lines (`Dr`) | Credit Lines (`Cr`) | Cashbook & Trial Balance Impact |
| --- | --- | --- | --- | --- |
| **Payroll Disbursement (`totalPf === 0`)** | `PV` | `5020 Staff Salary & Allowances` = `totalNet` | Workspace Treasury (`Cash`/`Bank`/`MFS`) = `totalNet` | Unchanged from Batch 2C. |
| **Payroll Disbursement (`totalPf > 0`)** | `PV` | `5020 Staff Salary & Allowances` = `totalNet + totalPf` | Workspace Treasury (`Cash`/`Bank`/`MFS`) = `totalNet`<br>+ Workspace `2020 Provident Fund Payable` (`LIABILITY`) = `totalPf` | True salary cost (`totalNet + totalPf`) hits `5020`; exact cash outflow (`totalNet`) hits Treasury/Cashbook; withheld PF (`totalPf`) credits Liability `2020`. Simultaneously inserts 1 `ProvidentFundTransaction` (`CONTRIBUTION`) per staff with `pfDeduction > 0`. |
| **PF Withdrawal / Final Settlement** | `PV` | Staff Workspace `2020 Provident Fund Payable` = `withdrawalAmount` | Staff Workspace Treasury (`Cash`/`Bank`/`MFS`) = `withdrawalAmount` | Reduces staff's PF balance (`<= availablePfBalance`), reduces workspace `2020` Liability, and records exact Cash/Bank/MFS outflow. Inserts 1 `ProvidentFundTransaction` (`WITHDRAWAL`) linked to the `PV` voucher. |

### 3.3 Critical Fix Required in Cashbook & Treasury Liquidity Engine (`lib/accounting-reports.ts`)
- **Affected lines audited:**
  - `lib/accounting-reports.ts:401-433` (`getWorkspaceCashbookData` — `PV` branch uses `amt = d(v.totalAmount)`)
  - `lib/accounting-reports.ts:1066-1075` (`getGeneralLiveDashboardData` — `approvedCashVouchers` uses `amt = d(v.totalAmount)`)
  - `lib/accounting-reports.ts:1505-1514` (`getProjectLiveDashboardData` — `approvedCashVouchers` uses `amt = d(v.totalAmount)`)
- **Why this MUST be updated alongside 3-line Payroll `PV`:** In `lib/voucher-engine.ts:163`, `voucher.totalAmount` equals `totalDebit` (`totalNet + totalPf`). For Cashbook and Treasury balance calculations on `RV`/`PV`, the real cash movement is the sum of `voucher.lines` posted to `treasuryAccount.accountHeadId` (`credit` for `PV`, `debit` for `RV`), falling back to `voucher.totalAmount` only if missing. Updating those 3 loops ensures **zero drift** between Cashbook, Dashboard Liquidity, Bank Ledger (`1020`), and Trial Balance.

### 3.4 Multi-Workspace PF Consolidation & Out-of-Band Void Guard
- **Per-Workspace Accounting Integrity + Unified `/general/pf` Hub:**
  - Every `ProvidentFundTransaction` carries the staff member's non-null `projectId` (`CIS Central` or Project).
  - `/general/pf` (`CIS Central → PF`) queries all `StaffMember`s and `ProvidentFundTransaction`s across `CIS Central` + all active projects authorized for the user, with a Workspace filter (`All Workspaces | CIS Central | NPF | ...`), per-staff PF balance ledger (`Total Contributed − Total Withdrawn ± Adjustments`), and a **Record PF Settlement / Withdrawal (`PV`)** modal that automatically scopes the paying Treasury Account selector to the **selected staff member's workspace** (debiting that workspace's `2020` head so every workspace's Trial Balance remains strictly `Dr = Cr`!).
- **Void Guard Update (`actions/voucher.actions.ts:1229-1275`):**
  - Add `pfTransactions: true` to `voidVoucherAction`'s `_count.select` check so PF-linked vouchers cannot be voided out-of-band from `/voucher`.

---

## 4. Complete Inventory of Project-Name Occurrences on `/general` (Moving to `/projects`)

Every single place where individual project names/codes currently appear on `/general`:

| File & Line(s) | Current Behavior on `/general` | Phase 2D Resolution |
| --- | --- | --- |
| `components/dashboard/GeneralDashboardClient.tsx:195-205` | Header quick-link pills iterating `authorizedProjects.map(p => p.name)` (`NPF`, `DANISH TV`, `DFAT`, `Camp 14`, `Camp 15`) | **Remove** individual project links from `/general` header; replace with clean **`Projects`** button (`/projects`) + **`Admin Expenses`** (`/general/expenses`). |
| `components/dashboard/GeneralDashboardClient.tsx:221` & `GeneralVarianceCard.tsx:35-40, 157` | `projectLabels={projects.map(p => p.name)}` prints `"NPF · DANISH TV · DFAT +2"` under `Total Project Income` | Replace with `activeProjectsCount={projects.length}` displaying `"Across N Active Projects + CIS Central"` (zero project names). |
| `components/dashboard/GeneralDashboardClient.tsx:274-291` | `ProjectComparisonChart` displaying per-project income/expense bars | **Move to `/projects`** (`ProjectsDirectoryClient.tsx`). |
| `components/dashboard/GeneralDashboardClient.tsx:294-535` | `Project Breakdown Matrix` (mobile cards + desktop table listing every project name, donor, centers, and metrics) | **Move to `/projects`** (`ProjectsDirectoryClient.tsx`). |
| `components/dashboard/GeneralDashboardClient.tsx:649-654` | `Pending Cheque Alerts` renders `<Badge>{chq.projectCode}</Badge>` | **Important Decision:** Either scope Pending Cheque Alerts on `/general` to `CIS Central` cheques only (showing project cheques on `/projects`), OR keep all pending cheques while displaying generic `"CIS Central"` vs `"Project"` scope label so zero project names appear on `/general`. |
| `components/dashboard/GeneralDashboardClient.tsx:857-971` | `Treasury Channel Register` displays all project treasury rows (`"NPF Primary Operating Bank"`, `"Camp 14 Rohingya..."`) and `<Badge>{ch.projectScope}</Badge>` | Scope the `Treasury Channel Register` table on `/general` to **`CIS Central` treasury accounts** (while top 4 liquidity pool cards continue showing consolidated organization-wide totals across all channels). |

### New Main Dashboard (`/general`) Vertical Flow
1. **Header:** `CIS Central Overview` + `CIS Central` badge + `Projects` (`/projects`) & `Admin Expenses` (`/general/expenses`) actions.
2. **Hero Bento:** `GeneralVarianceCard` (consolidated `Total Income − Combined Outflow = General Variance`, zero individual project names).
3. **Segment 1 — `CIS Central` (Placed BEFORE `Projects`):**
   - Highlighted **`Salary (Staff & Payroll)`** glass card (live `CIS Central` active staff count, monthly baseline net, total paid payroll, direct CTA to `/general/staff-payroll`).
   - Highlighted **`PF (Provident Fund)`** glass card (live consolidated PF balance across `CIS Central` + all active projects, PF-enrolled staff count, `CIS Central` vs Projects split, direct CTA to `/general/pf`).
   - Compact `CIS Central` quick-links bar (`Voucher`, `Cashbook`, `Advance`, `Loan`, `Admin Expenses`).
4. **Segment 2 — `Projects` (Placed AFTER `CIS Central`):**
   - Clean clickable aggregate hub card (`N Active Projects · M Field Centers`, Consolidated Project Income, Consolidated Project Expenditure, Combined Project Variance, Utilization bar, and prominent **`Open Projects Directory →`** CTA linking to `/projects` — **ZERO individual project names**).
5. **Consolidated Performance KPIs + Multi-Channel Liquidity Pool + `CIS Central` Admin Expenses & Treasury Register.**

---

## 5. Sidebar (`CIS Central` Flat Menu), Topbar & `/projects` Directory Architecture

### 5.1 Sidebar (`config/navigation.ts` & `components/layout/AppSidebar.tsx`)
- **UI Rebranding (`GENERAL → CIS Central`):**
  - Keep `Project.slug = "general"`, `Project.code = "GENERAL"`, and `Project.isGeneral = true` untouched in DB, routes, and RBAC.
  - `config/navigation.ts:57`: `formatWorkspaceLabel` returns `"CIS Central"` when `workspace.isGeneral`.
  - `config/navigation.ts:297-298`: `workspaceSubtitle: "CIS Central"`, `workspaceBadge: "CIS Central"`.
  - `components/layout/AppSidebar.tsx:106, 137`: `getWorkspaceShortCode` returns `"CIS"` for `isGeneral`; `getWorkspaceLabel` returns `"CIS Central"` for `isGeneral`.
- **Flat Sidebar Items in `CIS Central` (Zero Menu Grouping):**
  1. `Dashboard` (`/general`)
  2. `Voucher` (`/general/voucher`, badge `ENTRY`)
  3. `Cashbook` (`/general/cashbook`)
  4. `Ledger` (`/general/ledger`)
  5. `Trial Balance` (`/general/trial-balance`)
  6. `Advance` (`/general/advance`)
  7. `Loan` (`/general/loan`)
  8. `Staff & Payroll` (`/general/staff-payroll`)
  9. **`PF (Provident Fund)`** (`/general/pf`, icon `PiggyBank`, `permissionsAny: ["staff_payroll.view", "payroll.manage"]`) — **NEW flat 1-click item**
  10. `Chart of Accounts` (`/general/chart-of-accounts`)
  11. `Treasury Accounts` (`/general/treasury`)
  12. `Projects >` (existing drill-down & collapsed flyout): prepend **`All Projects Overview`** (`/projects`, icon `Layers`) above the dynamic list of authorized projects so users can jump either to `/projects` or directly to any specific project!
- **Project Workspace Sidebar:** Stays clean with its existing 8 flat items (including project `Staff & Payroll`, which now supports per-staff Employee PF deductions automatically!).

### 5.2 Topbar & Floating Quick Actions (`Topbar.tsx`, `FloatingQuickActions.tsx`)
- `Topbar.tsx`:
  - `/general*` badge: `"CIS CENTRAL"`; `/general/pf` breadcrumb: `"Provident Fund (PF)"`.
  - `/projects` (exact directory route) badge: `"PROJECTS"`, breadcrumb: `"Projects Directory"`.
- `FloatingQuickActions.tsx`:
  - Replace `"GENERAL Overview"` labels (`L209, L225`) with `"CIS Central"`.
  - On `/general`, replace `Open ${firstProject.name}` (`L137`, which would expose a project name on `/general`) with `"Projects Directory"` → `/projects` and include `"Provident Fund (PF)"` → `/general/pf`.
- **Route Resolution Safety (`config/navigation.ts:177`):** When visiting `/projects` (exact match, no trailing slug), `pathname.startsWith("/projects/")` is `false`, so `resolveEffectiveWorkspace` preserves the user's `lastWorkspaceSlug` (`CIS Central` or primary project) without flashing or collapsing the sidebar menu.

### 5.3 New `/projects` Directory Route (`app/(workspace)/projects/page.tsx`)
- **Access Guard:** `const auth = await requireAuth(); await requirePermission("dashboard.view");` — accessible by BOTH `CIS Central` users and project-scoped users (`Project Accountant` sees ONLY their authorized projects, e.g., `NPF`; `Admin` / `Accounts Manager` / `External Auditor` see all authorized active projects).
- **Content:** Consolidated authorized-projects KPI bar, `ProjectComparisonChart`, `Project Breakdown Matrix` (clickable rows/cards + direct quick-links to each project's `Overview`, `Voucher`, `Cashbook`, and `Staff & Payroll`), and `Manage Projects` shortcut for `admin.projects.manage`.

---

## 6. RBAC Matrix for `Salary` & `PF` Across All 5 Seeded Roles

Audited against `config/permissions.ts` and `prisma/seed.ts:154-335` (**0 new permission keys needed**):

| Role (`slug`) | Workspaces | `/general` & `/projects` | Staff `pfEnabled`/`pfRate` & `DRAFT` Payroll | Approve & Disburse Payroll (`PV` + PF Contribution) | `/general/pf` View | Post PF Withdrawal (`PV`) |
| --- | --- | --- | --- | --- | --- | --- |
| **Admin** (`admin`) | All | Full access (`CIS Central` + all projects) | Yes (all workspaces) | Yes (`selfApproved` logged) | Yes (all workspaces) | Yes (all workspaces) |
| **Accounts Manager** (`accounts-manager`) | `CIS Central` + all 5 projects | Full access | Yes (all workspaces) | Yes (Maker-Checker enforced) | Yes (all workspaces) | Yes (all workspaces) |
| **Project Accountant** (`project-accountant`) | `NPF` only | `/general`: **403**; `/projects`: sees `NPF` only | Yes (`NPF` only) | **Blocked** (no `staff_payroll.approve` / `voucher.approve`) | **403 Forbidden** (no `general` access) | **Blocked** |
| **HR / Admin Officer** (`hr-admin-officer`) | `CIS Central`, `NPF` | `/general` + `/projects` (`NPF` only) | Yes (`CIS Central` & `NPF`) | **Blocked** (lacks `staff_payroll.approve` & `voucher.approve`) | **Read-Only** (`CIS Central` + `NPF`) | **Blocked** (lacks `staff_payroll.approve` & `voucher.approve`) |
| **External Auditor** (`external-auditor`) | `CIS Central` + all 5 projects | Read-Only | Read-Only | **Blocked** | **Read-Only** (all workspaces) | **Blocked** |

---

## 7. Proposed File-by-File Change Plan for Phase 2D

### Create (6 Files + 1 Prisma Migration)
1. `prisma/migrations/<timestamp>_phase2d_provident_fund/migration.sql` — Generated after user approval via `prisma migrate dev --name phase2d_provident_fund`.
2. `actions/pf.actions.ts` — Zod-validated Server Actions: `recordPfWithdrawalAction` (`PV`: Dr staff's workspace `2020`, Cr workspace Treasury + `ProvidentFundTransaction` `WITHDRAWAL`, gated strictly by `staff_payroll.approve` + `accounts.voucher.approve`/`voucher.approve` + workspace access).
3. `components/accounting/PfWorkspaceClient.tsx` — Consolidated `CIS Central → PF` ledger & member balances view (workspace filter, KPI strip, Member PF Balances tab + PF Transaction Ledger tab, zero-scroll mobile cards).
4. `components/accounting/PfWithdrawalModal.tsx` — Anti-overflow `Dialog` modal to settle/withdraw employee PF balance (`amount <= staffAvailablePfBalance`, Treasury Account auto-filtered to the staff member's workspace, Cash/Bank+Cheque/MFS support).
5. `app/(workspace)/general/pf/page.tsx` — Live server page for `CIS Central → PF (Provident Fund)`.
6. `app/(workspace)/projects/page.tsx` + `components/dashboard/ProjectsDirectoryClient.tsx` — Dedicated `/projects` directory hub hosting `ProjectComparisonChart`, `Project Breakdown Matrix`, and project cards.

### Modify (17 Files)
1. `prisma/schema.prisma` — Add `PfTransactionType`, `ProvidentFundTransaction`, `StaffMember.pfEnabled/pfRate`, `PayrollItem.pfDeduction`, `PayrollRun.totalPf`.
2. `types/index.ts` — Add `PfTransactionTypeValue`, `SerializedPfMemberSummaryRow`, `SerializedPfTransactionRow`, `CisCentralDashboardSummary`, and update `SerializedStaffMemberRow`, `SerializedPayrollItemRow`, `SerializedPayrollRunRow`.
3. `lib/accounting-defaults.ts` — Add `2020 Provident Fund Payable (Employee PF)` (`LIABILITY` / `OTHER`) to starter heads + export idempotent `ensureWorkspacePfHead(tx, projectId)`.
4. `actions/voucher.actions.ts` — Add `pfTransactions: true` to `voidVoucherAction`'s `_count` reverse-link guard.
5. `actions/payroll.actions.ts` — Add `pfEnabled`/`pfRate` to staff actions, `pfDeduction` to `generatePayrollRunAction` & `updatePayrollItemAction`, and 3-line `PV` + `ProvidentFundTransaction` (`CONTRIBUTION`) creation inside `disbursePayrollRunAction`.
6. `lib/batch2c-queries.ts` — Include `pfEnabled`, `pfRate`, `pfDeduction`, `totalPf` in `getWorkspaceStaffPayrollData`, plus add `getConsolidatedPfData(allowedWorkspaces)`.
7. `lib/accounting-reports.ts` — Fix Cashbook & Treasury liquidity calculation on multi-line `PV`/`RV` (read actual Treasury head line amount instead of `v.totalAmount` so PF-split payroll `PV`s reconcile 100% with GL `1020`), add `cisCentralSummary` (live `CIS Central` Salary + consolidated PF KPIs) to `getGeneralLiveDashboardData`, and add `getProjectsDirectoryData(allowedWorkspaces)`.
8. `components/accounting/StaffFormModal.tsx` — Add `PF Deduction Enabled` switch + editable `PF Rate (% of Basic)` input with live monthly PF & Net preview.
9. `components/accounting/PayrollRunModal.tsx` — Display & allow `DRAFT` editing of `PF` column per staff, show `Total PF` in summary strip, and preview `Dr 5020 = Net + PF / Cr Treasury = Net / Cr 2020 = PF` on disbursement.
10. `components/accounting/StaffPayrollWorkspaceClient.tsx` — Show PF badge/rate in Staff Directory and `PF Withheld` in Monthly Payroll Runs table & mobile cards; update `GENERAL` header label to `CIS Central`.
11. `components/dashboard/GeneralVarianceCard.tsx` — Replace `projectLabels` (which displayed project names) with aggregate `activeProjectsCount` copy.
12. `components/dashboard/GeneralDashboardClient.tsx` — Remove all individual project names; place **`CIS Central`** segment (`Salary` & `PF` live cards) **before** aggregate **`Projects`** segment (linking to `/projects`); scope `Treasury Channel Register` to `CIS Central`.
13. `app/(workspace)/general/page.tsx` — Pass `cisCentralSummary` and `canViewPayroll`/`canViewPf` flags to `GeneralDashboardClient`; update metadata title to `CIS Central Dashboard`.
14. `config/navigation.ts` — Rebrand `GENERAL` label to `CIS Central`, add flat `PF (Provident Fund)` (`/general/pf`), and add `All Projects Overview` (`/projects`) inside `Projects >`.
15. `components/layout/AppSidebar.tsx` — Display `CIS Central` (`CIS` short badge) for `isGeneral` and register `PiggyBank` in `ICON_MAP`.
16. `components/layout/Topbar.tsx` — Display `CIS CENTRAL` badge, `Provident Fund (PF)` route detail, and `PROJECTS / Projects Directory` for `/projects`.
17. `components/layout/FloatingQuickActions.tsx` — Replace `GENERAL Overview` / first-project-name quick action with `CIS Central`, `Provident Fund (PF)`, and `Projects Directory` (`/projects`).
*(Plus minor `GENERAL → CIS Central` display title alignment in `app/(workspace)/general/*/page.tsx` and `GeneralExpensesClient.tsx` where visible to users.)*

---

## 8. Concise Pre-Coding Decisions for Approval

Please confirm these **5 decisions** before Phase 2D implementation begins:

1. **TiDB-Safe Account Head `2020` Without Altering `AccountSubType` Enum (Recommended):**
   - Confirm mapping `2020 Provident Fund Payable (Employee PF)` to `category: "LIABILITY"`, `subType: "OTHER"`, `isSystem: true` (via `ensureWorkspacePfHead`) so the migration adds **zero** `ALTER TABLE ... MODIFY COLUMN ENUM` locks on existing tables.
2. **Multi-Workspace PF Withdrawal Accounting (Recommended: Staff's Own Workspace Treasury & `2020` Head):**
   - When settling a project staff member's PF from `/general/pf` (`CIS Central → PF`), confirm posting the `PV` inside **that staff member's workspace** (`Dr workspace 2020`, `Cr workspace Treasury`) so every project's Trial Balance stays `Dr = Cr` and `2020` clears cleanly without inter-project imbalance.
3. **Zero Project-Name Policy on `/general` — Pending Cheques & Treasury Register (Recommended):**
   - Confirm scoping the `Treasury Channel Register` table on `/general` to **`CIS Central` accounts only** (while the top 4 aggregate liquidity cards remain organization-wide totals), and on `Pending Cheque Alerts`, replacing individual project badges with generic `"CIS Central"` vs `"Project"` badges (with full project-specific cheque breakdown visible inside `/projects` or each project's Voucher page) so **zero** project names appear anywhere on `/general`.
4. **Sidebar `Projects` Interaction (`Projects >` Drill-Down + `/projects` Link):**
   - Confirm keeping the existing `Projects >` drill-down & collapsed flyout in `CIS Central` and placing **`All Projects Overview` (`/projects`)** as the first item at the top of `Projects >`, alongside the prominent clickable **`Projects`** segment card on `/general`.
5. **Migration Gate Timing:**
   - Because Phase 2D adds 1 Prisma migration (`phase2d_provident_fund`), confirm whether I should update `prisma/schema.prisma`, run `npx prisma validate`, stop before running `prisma migrate dev` (migration gate), OR run `npx prisma migrate dev --name phase2d_provident_fund` directly if local MySQL is running cleanly (noting TiDB Cloud `prisma migrate deploy` remains manual).
