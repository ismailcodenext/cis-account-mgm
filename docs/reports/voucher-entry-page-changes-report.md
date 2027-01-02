# Full-Page Tabbed Voucher Entry — Changes Report

- **Project:** Community Initiative Society (CIS) Accounts Management (`accounts.cis-bd.org`)
- **Pre-Change Audit Reference:** `docs/reports/voucher-entry-page-audit.md`
- **Status:** Implementation Complete & Verified (`tsc --noEmit` = `0`, `npm run lint` = `0`)

---

## 1. Summary of Changes

Migrated Double-Entry Voucher creation and Draft/Rejected editing out of `VoucherFormModal.tsx` into 4 dedicated, ultra-clean full-page routes with a 4-tab mode bar (`Receipt (RV+)`, `Payment (PV−)`, `Contra (CV)`, `Journal (JV)`) and a viewport-pinned `sticky bottom-0` action bar.

### Key Architectural Highlights
- **Viewport Sticky Fix (`WorkspaceShell.tsx:L111`):** Replaced `overflow-x-hidden` with `overflow-x-clip` on `<main>`, restoring `window` as the scrolling ancestor so `sticky bottom-0` pins smoothly to the viewport bottom on desktop (`1366px`, `1920px`) and mobile (`375px`) and rests cleanly above `WorkspaceFooter`.
- **Ultra-Clean Tabbed Form (`VoucherEntryPageClient.tsx`):** Stripped all modal subtitles, mode card descriptions, cheque/line-item helper paragraphs, and verbose captions; retained crisp labels, concise placeholders, anti-overflow `<SelectTrigger>` styling, live `Decimal.js` `Dr ৳... · Cr ৳...` balance pill, and `REJECTED` revision note banner.
- **Edit Mode Invariants & Security:**
  - Mode tabs are locked in Edit Mode (inactive tabs disabled so `voucherNo` mode prefixes never drift).
  - Server routes enforce `requireProjectAccess` + `requireAnyPermission(["accounts.voucher.create", "voucher.create"])`.
  - Cross-workspace or missing `voucherId` calls `notFound()`; non-editable statuses (`SUBMITTED`, `APPROVED`, `VOID`) redirect to `${basePath}/voucher?notice=locked`.
  - `/new` routes accept `?mode=RV|PV|CV|JV` (case-insensitive, default `PV`).
- **Shell Coexistence:** `FloatingQuickActions` auto-hides (`return null`) on `*/voucher/new` and `*/voucher/*/edit` (never overlaps `Submit for Approval`) and routes quick `"New Voucher"` directly to `*/voucher/new`; `Topbar` displays `"New Voucher"` / `"Edit Voucher"`; `AppSidebar` keeps the `Voucher` pill highlighted on nested `/voucher/*` routes via a 1-line check in `isDirectLinkActive`.

---

## 2. File Inventory

### Created (6)
1. `components/accounting/VoucherEntryPageClient.tsx` — Full-page 4-tab voucher entry & edit component with sticky bottom action bar.
2. `app/(workspace)/general/voucher/new/page.tsx` — `CIS Central` New Voucher route (`?mode=` supported).
3. `app/(workspace)/general/voucher/[voucherId]/edit/page.tsx` — `CIS Central` Draft/Rejected Edit Voucher route.
4. `app/(workspace)/projects/[projectSlug]/voucher/new/page.tsx` — Isolated Project New Voucher route (`?mode=` supported).
5. `app/(workspace)/projects/[projectSlug]/voucher/[voucherId]/edit/page.tsx` — Isolated Project Draft/Rejected Edit Voucher route.
6. `docs/reports/voucher-entry-page-changes-report.md` — This changes report.

### Modified (8)
1. `lib/accounting-reports.ts` — Exported `getWorkspaceVoucherFormOptions(projectId)` and workspace-scoped `getWorkspaceVoucherById(projectId, voucherId)`.
2. `components/accounting/VoucherWorkspaceClient.tsx` — Removed modal state/props; wired `New Voucher`, row Edit, mobile Edit, and `VoucherDetailModal.onEditDraft` to dedicated routes; added `initialNotice` banner with clean URL replace.
3. `app/(workspace)/general/voucher/page.tsx` — Added `searchParams` (`saved`/`notice`) handling; removed unused `accountHeads`/`treasuryAccounts` props.
4. `app/(workspace)/projects/[projectSlug]/voucher/page.tsx` — Same `searchParams` handling and prop cleanup.
5. `components/layout/WorkspaceShell.tsx` — 1-token fix on `<main>`: `overflow-x-hidden` → `overflow-x-clip`.
6. `components/layout/FloatingQuickActions.tsx` — Auto-hidden on `*/voucher/new` and `*/voucher/*/edit`; quick `"New Voucher"` routes to `*/voucher/new`.
7. `components/layout/Topbar.tsx` — Added `"New Voucher"` and `"Edit Voucher"` breadcrumb labels.
8. `components/layout/AppSidebar.tsx` — 1-line check in `isDirectLinkActive` so the `Voucher` sidebar pill stays active on nested `/voucher/*` pages.

### Deleted (1)
1. `components/accounting/VoucherFormModal.tsx` — Retired cleanly (`0` remaining imports/references across the codebase).

---

## 3. Verification Results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Exit `0` (`0` errors) |
| `npm run lint` | Exit `0` (`✔ No ESLint warnings or errors`) |
| Repo grep for `VoucherFormModal` | `0` references remaining |
| Strict TS (`any`, `@ts-ignore`, `@ts-nocheck`) on new files | `0` hits |
| Frozen files (`prisma/schema.prisma`, `actions/voucher.actions.ts`, `app/globals.css`, `app/layout.tsx`, `components/ui/dialog.tsx`, `select.tsx`, `button.tsx`, `WorkspaceFooter.tsx`, Login/Auth) | **100% Untouched** |
| Root folder structure (`Test-Path "src"`) | `False` |

---

## 4. Recommended Local Dev Cache Refresh

If `npm run dev` was already running while adding the new dynamic routes, clear `.next` once before restarting:

```powershell
Remove-Item -Recurse -Force .next
npm run dev
```
