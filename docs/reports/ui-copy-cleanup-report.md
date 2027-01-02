# Site-Wide UI Copy & Subtitle Cleanup Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management (`accounts.cis-bd.org`)  
**Scope:** Copy & header-alignment cleanup across all Dashboards, Accounting Workspaces/Modals, Administration pages, and Profile & Security settings (matching the clean, minimal aesthetic established in `VoucherEntryPageClient.tsx`).  
**Total Files Modified in Cleanup Pass:** **26 files** (4 Dashboards/Expenses, 15 Accounting Workspaces & Modals, 6 Administration pages/modals, 1 Profile page).

---

## 1. Executive Summary

- Removed all verbose explanatory `<p>` subtitles beneath page `<h1>` headers (`PageHeader` `description` props and custom hero sub-paragraphs).
- Removed redundant `DialogDescription` / `CardDescription` paragraphs, decorative eyebrow suffixes, and filler helper text inside modals and dashboard sections.
- Tightened flex alignment (`items-start` → `items-center`) wherever subtitle removal left icons, titles, or badges offset.
- Removed every resulting unused import (`DialogDescription`, `CardDescription`) to guarantee zero ESLint warnings.
- **Zero logic, schema, RBAC, Prisma query, Server Action, CSS, layout, or frozen-file modifications** were introduced during this cleanup pass.

---

## 2. File-by-File Inventory of Removed Copy

### A. Dashboards & General Expenses (4 files)

| File | Removed Text / Subtitles | Layout Adjustments |
| --- | --- | --- |
| `components/dashboard/GeneralDashboardClient.tsx` | • Page hero subtitle: *"Unified financial control across CIS Central administration, staff payroll, provident fund, and consolidated project portfolios."*<br>• Eyebrow sub-caption: *"· Head Office Salary, Provident Fund & Operations"*<br>• Salary card subtitle: *"CIS Central Staff & Monthly Payroll Roster"*<br>• PF card subtitle: *"Consolidated Employee-Only PF Liability (GL 2020)"*<br>• PF footer filler: *"Employee contribution only · Zero employer match"*<br>• Eyebrow sub-caption: *"· Consolidated Portfolio Summary"*<br>• Active Projects card paragraph: *"Open the Projects Directory to view individual project comparison charts, breakdown matrices, and enter isolated project workspaces."*<br>• Treasury card subtitle: *"Consolidated pool across Cash in Hand, Banks, Mobile Wallets (bKash / Nagad / Rocket), and Cash-in-Transit"*<br>• Pending Cheque Alerts subtitle: *"Issued cheques awaiting bank encashment (> 3 days)"*<br>• General Admin Expenses subtitle: *"CIS Central overheads, utilities, stationery & central admin payroll"*<br>• CIS Central Treasury Register subtitle: *"Head Office cash vaults, bank accounts, and MFS wallets"* | Tightened card/section headers from `items-start` to `items-center` and unwrapped redundant single-child `<div>` wrappers. |
| `components/dashboard/ProjectsDirectoryClient.tsx` | • Page hero subtitle: *"Compare project income and expenditure, monitor center budgets, and enter any authorized isolated project workspace."*<br>• Chart card subtitle: *"Comparative BDT performance across authorized CIS programs"*<br>• Matrix card subtitle: *"Select any project to enter its isolated accounts and payroll workspace"*<br>• Quick Access eyebrow caption: *"Direct entry into isolated ledgers and payroll sheets"* | Tightened chart and matrix card headers from `items-start` to `items-center`. |
| `components/dashboard/GeneralExpensesClient.tsx` | • `PageHeader` `description`: *"Central Head Office non-project administrative expenditure deducted in the consolidated General Variance calculation."* | `PageHeader` automatically vertically centers title, badge, and actions when `description` is omitted. |
| `app/(workspace)/projects/[projectSlug]/page.tsx` | • Hero description `<p>`: `{workspace.description ?? "Dedicated fund accounting and payroll workspace for ..."}`<br>• Trend chart subtitle: *"Monthly inflow & disbursement trajectory for {code}"*<br>• Budget Head card subtitle: *"Cumulative FY 2026–27 utilization breakdown"*<br>• Assigned Field Centers subtitle: *"Cost centers mapped under {workspace.name}"*<br>• Modules section subtitle: *"Jump directly to any authorized module inside {code}"* | Tightened trend chart header to `items-center` and removed empty wrapper `<div>` elements. |

---

### B. Accounting Workspaces & Modals (15 files)

| File | Removed Text / Subtitles | Layout / Cleanup Adjustments |
| --- | --- | --- |
| `components/accounting/VoucherWorkspaceClient.tsx` | • `PageHeader` `description`: *"Double-entry Receipt (RV+), Payment (PV−), Contra (CV), and Journal (JV) register with Maker-Checker control and bank cheque tracking."* | Crisp single-row `PageHeader` with workspace badge & `New Voucher` CTA. |
| `components/accounting/CashbookWorkspaceClient.tsx` | • `PageHeader` `description`: *"Live multi-channel Cash, Bank, and MFS receipt & payment register compiled strictly from Approved vouchers."*<br>• Receive (+) header sub-caption: *"Opening balances, RV receipts & Contra inflows"*<br>• Payment (−) header sub-caption: *"PV disbursements, Contra outflows & Closing C/D"* | Unwrapped redundant `<div>` around `Receive (+)` and `Payment (−)` `<h2>` headings. |
| `components/accounting/LedgerWorkspaceClient.tsx` | • `PageHeader` `description`: *"Account-head statement with category-aware running balances computed directly from Approved double-entry vouchers."* | Clean `PageHeader` alignment. |
| `components/accounting/TrialBalanceWorkspaceClient.tsx` | • `PageHeader` `description`: *"Real-time Debit and Credit schedule aggregated from opening balances and Approved double-entry vouchers."* | Clean `PageHeader` alignment. |
| `components/accounting/PfWorkspaceClient.tsx` | • `PageHeader` `description`: *"Unified employee-only Provident Fund ledger across CIS Central and active project workspaces (deducted from Basic Salary to Liability GL 2020, zero employer matching)."* | Clean `PageHeader` alignment; preserved `Employee-Only PF` badge & `Liability Only` governance banner. |
| `components/accounting/PfWithdrawalModal.tsx` | • Explanatory indigo box inside modal body: *"Posts an Approved PV inside {projectLabel} (Dr 2020 Provident Fund Payable, Cr selected {projectLabel} Treasury) so workspace Trial Balances remain strictly balanced."* | Preserved concise metadata `<DialogDescription>` (`{name} ({employeeCode}) · Available PF Balance`). |
| `components/accounting/AdvanceWorkspaceClient.tsx` | • `PageHeader` `description`: *"Centralized staff and vendor advance disbursements, bill adjustments (JV), and unspent refunds (RV) linked to GL 1100."* | Clean `PageHeader` alignment. |
| `components/accounting/AdvanceModals.tsx` | • `IssueAdvanceModal` `<DialogDescription>`: *"Disburse staff or vendor advance. Automatically posts an Approved PV voucher (Dr 1100 Advance Receivable, Cr Treasury)."* (Also aligned modal title from *"Issue GENERAL Advance (PV)"* to *"Issue CIS Central Advance (PV)"*.)<br>• `AdjustAdvanceModal` mode button sub-captions: *"Dr Expense Head, Cr 1100 Advance Receivable"* and *"Dr Cash/Bank/MFS, Cr 1100 Advance Receivable"* | Aligned mode buttons to `items-center` with clean single-line labels. Preserved remaining-balance `<DialogDescription>` in `AdjustAdvanceModal` and audit metadata `<DialogDescription>` in `AdvanceDetailModal`. |
| `components/accounting/LoanWorkspaceClient.tsx` | • `PageHeader` `description`: *"Balance-sheet loan liabilities (GL 2010), installment repayments, and interest tracking. Strictly excluded from Income and General Variance."* | Preserved `Liability Only` badge, `GL 2010 Principal` badge, and `Strict Liability Governance` notice banner. |
| `components/accounting/LoanModals.tsx` | • `CreateLoanModal` `<DialogDescription>`: *"Records proceeds strictly as Balance Sheet Liability (RV: Dr Treasury, Cr 2010 Bank Loan Payable — never included in Income)."* | Preserved remaining-principal `<DialogDescription>` in `RepayLoanModal` and drawdown/voucher metadata `<DialogDescription>` in `LoanDetailModal`. |
| `components/accounting/StaffPayrollWorkspaceClient.tsx` | • `PageHeader` `description`: *"Staff roster, Employee-Only PF configuration (GL 2020), Maker-Checker monthly payroll runs, and direct PV voucher postings to GL 5020 under ..."* | Clean `PageHeader` alignment; preserved `ConfirmDialog` draft-delete warning. |
| `components/accounting/StaffFormModal.tsx` | • `<DialogDescription>`: *"Configure compensation baseline and payout channel. Employee codes are globally unique across CIS workspaces."*<br>• PF toggle helper `<p>`: *"Employee-only % of Basic Salary held in GL 2020 Provident Fund Payable (no employer match)."*<br>• Roster toggle helper `<p>`: *"Inactive staff are excluded from future payroll runs while keeping historical pay sheets intact."* | Removed unused `DialogDescription` import; tightened toggle icon alignment to `items-center`. |
| `components/accounting/PayrollRunModal.tsx` | • `GeneratePayrollRunModal` `<DialogDescription>`: *"Creates a Draft payroll sheet for {workspace} from all active staff profiles."* (Workspace name folded concisely into `<DialogTitle>`.)<br>• Bottom helper `<p>`: *"Employee-Only PF deductions are calculated from each active staff profile and can be adjusted while in Draft status."* | Preserved concise metadata `<DialogDescription>`, Maker-Checker notice, and 3-line PV preview in `PayrollRunDetailModal`. |
| `components/accounting/ChartOfAccountsClient.tsx` | • `PageHeader` `description`: *"Double-entry ledger account heads isolated under ..."*<br>• Modal `<DialogDescription>`: *"Configure double-entry ledger classification and opening balance for ..."* | Removed unused `DialogDescription` import. |
| `components/accounting/TreasuryAccountsClient.tsx` | • `PageHeader` `description`: *"Cash vaults, bank accounts, and mobile wallets (bKash, Nagad, Rocket) under ..."*<br>• Modal `<DialogDescription>`: *"Configure Cash, Bank, or MFS wallet channel linked to a workspace ASSET ledger head."* | Removed unused `DialogDescription` import. |

---

### C. Administration & Profile Pages (7 files)

| File | Removed Text / Subtitles | Layout / Cleanup Adjustments |
| --- | --- | --- |
| `components/admin/ProjectManagementClient.tsx` | • `PageHeader` `description`: *"Manage CIS central and donor project workspaces with isolated Chart of Accounts and Treasury channels."* | Clean `PageHeader` alignment. |
| `components/admin/ProjectFormModal.tsx` | • `<DialogDescription>`: *"Update donor details, active centers count, and workspace metadata."* / *"Provision a new isolated project workspace with starter Chart of Accounts and Treasury Accounts."*<br>• Footer helper text: *"* Starter Chart of Accounts & Treasury accounts are provisioned automatically."* | Removed unused `DialogDescription` import; simplified right-aligned `DialogFooter`. Preserved live `Route: /general` / `/projects/{slug}` preview. |
| `components/admin/UserManagementClient.tsx` | • `PageHeader` `description`: *"Create accounts, assign RBAC roles, enforce multi-project isolation, and instantly revoke active sessions."* | Clean `PageHeader` alignment; preserved deactivation & force-logout `ConfirmDialog` security warnings. |
| `components/admin/UserFormModal.tsx` | • `<DialogDescription>`: *"Update profile details, role assignment, and workspace access."* / *"Configure account credentials, role, and workspace access."* | Removed unused `DialogDescription` import. Preserved `"Resetting password revokes all active sessions."` footer warning and dynamic role-scope indicator. |
| `components/admin/RoleManagementClient.tsx` | • `PageHeader` `description`: *"Configure RBAC roles and granular Module × Action permission matrices across workspaces."*<br>• Editor `<CardDescription>`: *"Define a tailored role for specialized CIS program or donor audit teams."* / *"Canonical system role — protected from deletion; permissions can be governed carefully."* / *"Custom role — editable and deletable when no users are assigned."* | Removed unused `CardDescription` import; tightened card header to single-line `CardTitle`. Preserved custom-role deletion `ConfirmDialog` warning. |
| `components/admin/AuditLogClient.tsx` | • `PageHeader` `description`: *"Immutable read-only trail of authentication events, user provisioning, role permission updates, and workspace access changes."* | Preserved `Read-Only · Immutable Trail` badge and concise audit-record timestamp/ID `<DialogDescription>` in the JSON inspect dialog. |
| `components/profile/ProfileClient.tsx` | • `PageHeader` `description`: *"Review your CIS workspace access, rotate your password, and manage live database-backed sessions."*<br>• Redundant `Identity & Workspace Scope` `<CardDescription>`: *"Server-verified account profile & workspace scope"* | **Preserved** forced-password-change amber alert banner, `Change Password` session-revocation warning, and `Active Sessions` revocation notice. |

---

## 3. Preserved Critical Notices & Functional Elements

All essential UI information, governance notices, and interactive states remain 100% intact:

- **Titles, Badges & KPIs:** All page `<h1>` titles, workspace/count pills, KPI cards, numeric figures, and table column headers.
- **Form Labels, Placeholders & Live Previews:** All required field indicators (`*`), concise input placeholders, live `Dr / Cr` & projected balance badges, URL route previews, and Zod/server validation errors.
- **Critical Accounting & Audit Alerts:**
  - `TrialBalanceWorkspaceClient.tsx`: `Opening Balance Equity Difference` warning and Debit/Credit equilibrium status banners.
  - `GeneralDashboardClient.tsx`: Red `Overdue (>3d)` cheque alert badges and live pending cheque alerts.
  - `GeneralVarianceCard.tsx`: `"Bank loans excluded from Income"` accounting rule and surplus/deficit position indicators.
  - `LoanWorkspaceClient.tsx` & `LoanModals.tsx`: `Liability Only` badge, `Strict Liability Governance` banner, and `GL 2010` reconciliation card.
  - `PfWorkspaceClient.tsx`: `Employee-Only PF` badge and `Liability Only` governance banner.
  - `VoucherDetailModal.tsx` & `PayrollRunModal.tsx`: Concise metadata headers, `REJECTED` voucher rejection reason display, Maker-Checker governance notes, and 3-line payroll PV preview.
- **Security & Confirmation Warnings:**
  - `ConfirmDialog` destructive action warnings (Draft payroll deletion, custom role deletion, user deactivation/session termination, force logout).
  - `ProfileClient.tsx`: `Password Update Required` banner, password-change session revocation notice, and unrecognized session revocation notice.
  - `UserFormModal.tsx`: Password reset session-revocation notice.

---

## 4. Verification Results

### TypeScript Type Check (`npx tsc --noEmit`)
```text
TSC_EXIT=0
```
*(0 errors)*

### ESLint Check (`npm run lint`)
```text
> cis-account-mgm@1.0.0 lint
> next lint

✔ No ESLint warnings or errors
LINT_EXIT=0
```

### Guardrails & Root Structure Verification
- **Zero `src/` directory:** `Test-Path 'src'` → `False`
- **Frozen Files Untouched in This Cleanup Pass:** Verified that `prisma/schema.prisma`, `actions/*`, `lib/*`, `config/*`, `app/globals.css`, `app/layout.tsx`, `app/(auth)/login/**`, `components/auth/**`, `components/ui/*`, `components/layout/*`, `components/shared/CisBrandMark.tsx`, `components/shared/StatusBadge.tsx`, and `components/shared/PageHeader.tsx` received **zero edits** during this UI copy cleanup task. *(Note: Earlier uncommitted feature changes from prior tasks remain in the working tree as expected.)*
