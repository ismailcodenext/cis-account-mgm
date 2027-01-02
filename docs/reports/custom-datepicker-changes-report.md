# Site-Wide Custom DatePicker & MonthPicker Changes Report

**Project:** Community Initiative Society (CIS) Accounts & Staff Management (`accounts.cis-bd.org`)  
**Scope:** Replaced **100% of native browser `<input type="date">` and `<input type="month">` controls** across the entire application with a custom, zero-bloat CIS Blue glassmorphic `<DatePicker />` and `<MonthPicker />` component (`components/ui/date-picker.tsx`).

---

## 1. Architecture & Radix `Dialog` Compatibility Guarantee

### Package & Architecture Choice
- **Inspected `package.json`:** Neither `@radix-ui/react-popover` nor `react-day-picker` is installed. No new npm packages were added.
- **Component Created:** **`components/ui/date-picker.tsx`** exporting **`DatePicker`** (`YYYY-MM-DD` contract, unambiguous **`DD MMM YYYY`** display such as `02 Jan 2027`) and **`MonthPicker`** (`YYYY-MM` contract, **`MMM YYYY`** display such as `Dec 2026`).
- **Pure Integer Calendar Math + `Asia/Dhaka` Today:**
  - All date parsing (`parseYmd`, `parseYm`) and formatting (`formatYmd`, `formatDisplayDate`) operate strictly on integer `(year, month, day)` tuples and UTC calendar helpers (`Date.UTC`) — **zero** `new Date("YYYY-MM-DD")` local-timezone parsing that could shift dates backward or forward.
  - The `Today` / `This Month` highlights and quick-select buttons reuse `getDhakaTodayYmd()` from `lib/dhaka-date.ts` (`Asia/Dhaka`).
  - Interactive **3×4 Month Grid** and **paged 3×4 Year Grid (`1990–2040`)** allow selecting historical dates (e.g., Staff Joining Date) in 2 clicks without scrolling.

### Why Modals (`StaffFormModal`, `LoanModals`, `AdvanceModals`, `PayrollRunModal`, `PfWithdrawalModal`, `VoucherDetailModal`) Have Zero Clipping & Zero Blocked Clicks
Inspection of `components/ui/dialog.tsx` (`@radix-ui/react-dialog` v1.1.14) and `@radix-ui/react-dismissable-layer` / `@radix-ui/react-focus-scope` revealed four critical modal constraints that `components/ui/date-picker.tsx` handles by design:

1. **Zero Clipping (`DialogBody` & `DialogContent`):** `DialogContent` uses `-translate-x-1/2 -translate-y-1/2` (creating a CSS transform containing block for `position: fixed`) together with `overflow-hidden`, while `DialogBody` uses `overflow-y-auto`. Rendering the calendar popover via React **`createPortal(..., document.body)`** with `position: fixed` and **`z-[80]`** escapes both containers completely — so viewport coordinates from `getBoundingClientRect()` are pixel-exact, auto-flip vertically above/below the trigger when near the bottom edge, clamp horizontally within `[12px, viewportWidth - width - 12px]`, and follow scroll/resize smoothly.
2. **Overrides `body { pointer-events: none }`:** Radix `Dialog` (`DismissableLayer` with `disableOutsidePointerEvents`) sets `document.body.style.pointerEvents = "none"` while a modal is open. The portaled popover explicitly sets inline `pointerEvents: "auto"`, restoring full pointer interaction for every calendar control.
3. **Never Triggers `Dialog` Outside-Click Dismissal:** Because React portals preserve React tree ancestry, pointer-down events inside the portaled popover bubble through React's synthetic `onPointerDownCapture` on `DialogContent`'s `DismissableLayer` (`isPointerInsideReactTreeRef.current = true`), so Radix `Dialog` recognizes calendar clicks as inside the dialog and never closes the modal.
4. **Never Fights `FocusScope` or `Escape` Key:**
   - The popover container applies `onMouseDown={(e) => e.preventDefault()}` so clicking day/month/year/arrow buttons fires `onClick` cleanly without moving browser focus outside `DialogContent`'s trapped `FocusScope`.
   - `Escape` dismissal attaches to **`window`** in the capture phase (`window.addEventListener("keydown", ..., true)`), executing before Radix `DismissableLayer`'s `ownerDocument` capture listener so pressing `Escape` closes **only the calendar popover**, leaving the parent modal open.
   - Both Month and Year switchers use paged 3×4 grids (no nested scroll container), avoiding any wheel-scroll conflict with `react-remove-scroll`.

---

## 2. Complete Inventory of Upgraded Files & Fields (11 Files, 23 Inputs)

### A. Accounting Workspaces, Filters & Entry Pages (5 files, 10 inputs)

| File | Field ID / State | Control Used | Key Options |
| --- | --- | --- | --- |
| `components/accounting/CashbookWorkspaceClient.tsx` | `cb-from` (`fromDate`) | `DatePicker` | `size="sm"`, auto-syncs `toDate` if `from > to` |
| `components/accounting/CashbookWorkspaceClient.tsx` | `cb-to` (`toDate`) | `DatePicker` | `size="sm"`, `align="end"`, `min={fromDate}` |
| `components/accounting/LedgerWorkspaceClient.tsx` | `ledger-from` (`fromDate`) | `DatePicker` | `size="sm"`, desktop filter upgraded to `grid-cols-[minmax(0,1fr)_168px_168px_auto]` |
| `components/accounting/LedgerWorkspaceClient.tsx` | `ledger-to` (`toDate`) | `DatePicker` | `size="sm"`, `align="end"`, `min={fromDate}` |
| `components/accounting/TrialBalanceWorkspaceClient.tsx` | `tb-from` (`fromDate`) | `DatePicker` | `size="sm"`, auto-syncs `toDate` if `from > to` |
| `components/accounting/TrialBalanceWorkspaceClient.tsx` | `tb-to` (`toDate`) | `DatePicker` | `size="sm"`, `align="end"`, `min={fromDate}` |
| `components/accounting/VoucherEntryPageClient.tsx` | `voucher-date` (`voucherDate`) | `DatePicker` | Default `h-10`, `required`, syncs `chequeDate` when `chequeNo` is empty |
| `components/accounting/VoucherEntryPageClient.tsx` | `chq-date` (`chequeDate`) | `DatePicker` | Default `h-10`, `clearable`, disabled when `chequeNo` is blank |
| `components/admin/AuditLogClient.tsx` | `audit-from-date` (`dateFrom`) | `DatePicker` | `size="sm"`, `clearable`, placeholder `"From date"` |
| `components/admin/AuditLogClient.tsx` | `audit-to-date` (`dateTo`) | `DatePicker` | `size="sm"`, `clearable`, `align="end"`, `min={dateFrom}` |

### B. Modals (`Dialog`) (6 files, 13 inputs)

| File | Field ID / State | Control Used | Key Options |
| --- | --- | --- | --- |
| `components/accounting/VoucherDetailModal.tsx` | `cheque-cleared-date` (`clearedDate`) | `DatePicker` | `size="sm"`, `h-8 rounded-lg` matching sibling clearance remarks input |
| `components/accounting/AdvanceModals.tsx` | `adv-date` (`advanceDate`) | `DatePicker` | `size="sm"`, `required`, syncs `chequeDate` when `chequeNo` is empty |
| `components/accounting/AdvanceModals.tsx` | `adv-chq-date` (`chequeDate`) | `DatePicker` | `size="sm"`, `align="end"`, `clearable`, disabled when `chequeNo` is blank |
| `components/accounting/AdvanceModals.tsx` | `adj-date` (`adjustmentDate`) | `DatePicker` | `size="sm"`, `required` |
| `components/accounting/LoanModals.tsx` | `loan-date` (`loanDate`) | `DatePicker` | `size="sm"`, `required` |
| `components/accounting/LoanModals.tsx` | `rep-date` (`repaymentDate`) | `DatePicker` | `size="sm"`, `required`, syncs `chequeDate` when `chequeNo` is empty |
| `components/accounting/LoanModals.tsx` | `rep-chq-date` (`chequeDate`) | `DatePicker` | `size="sm"`, `align="end"`, `clearable`, disabled when `chequeNo` is blank |
| `components/accounting/PayrollRunModal.tsx` | `payroll-month` (`payrollMonth`) | **`MonthPicker`** | `size="sm"`, `required`, emits exact `YYYY-MM`, displays `MMM YYYY` |
| `components/accounting/PayrollRunModal.tsx` | `pay-disb-date` (`disburseDate`) | `DatePicker` | `size="sm"`, `required`, syncs `chequeDate` when `chequeNo` is empty |
| `components/accounting/PayrollRunModal.tsx` | `pay-chq-date` (`chequeDate`) | `DatePicker` | `size="sm"`, `align="end"`, `clearable`, disabled when `chequeNo` is blank |
| `components/accounting/PfWithdrawalModal.tsx` | `pf-w-date` (`withdrawalDate`) | `DatePicker` | `size="sm"`, `required`, syncs `chequeDate` when `chequeNo` is empty |
| `components/accounting/PfWithdrawalModal.tsx` | `pf-chq-date` (`chequeDate`) | `DatePicker` | `size="sm"`, `align="end"`, `clearable`, disabled when `chequeNo` is blank |
| `components/accounting/StaffFormModal.tsx` | `staff-join` (`joiningDate`) | `DatePicker` | `size="sm"`, `align="end"`, `required`, 2-click Month/Year jump (`1990–2040`) |

---

## 3. Verification Results

### Native Date / Month Input Grep (`app/` & `components/`)
```text
Pattern: type\s*=\s*["'{]\s*(date|month)  (case-insensitive across app/**/*.ts(x) & components/**/*.ts(x))
MATCHES_COUNT=0
```

### Strict TypeScript Hygiene (`components/ui/date-picker.tsx`)
```text
Pattern: \bany\b|@ts-ignore|@ts-nocheck
BAD_TS_COUNT=0
```

### TypeScript Type Check (`npx tsc --noEmit`)
```text
TSC_EXIT=0
```

### ESLint Check (`npm run lint`)
```text
> cis-account-mgm@1.0.0 lint
> next lint

✔ No ESLint warnings or errors
LINT_EXIT=0
```

### Guardrails & Root Structure Verification
- **Zero `src/` directory:** `Test-Path 'src'` → `False`
- **Frozen Files Untouched in This Task:** Zero edits made to `prisma/`, `actions/`, `lib/accounting-reports.ts`, `lib/voucher-engine.ts`, `app/globals.css`, `app/layout.tsx`, `app/(auth)/`, `components/ui/dialog.tsx`, `alert-dialog.tsx`, `button.tsx`, `select.tsx`, `dropdown-menu.tsx`, or `components/layout/*`. *(Pre-existing uncommitted changes from prior tasks remain untouched in the working tree.)*
