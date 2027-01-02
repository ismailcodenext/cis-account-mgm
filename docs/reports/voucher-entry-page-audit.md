# Pre-Change Technical Audit — Full-Page Tabbed Voucher Entry & Sticky Action Bar

- **Project:** Community Initiative Society (CIS) Accounts Management (`accounts.cis-bd.org`)
- **Audit Mode:** Strictly Read-Only (zero source, CSS, layout, config, or schema modifications)
- **Objective:** Migrate Double-Entry Voucher Creation & Draft Editing from `VoucherFormModal.tsx` into 4 dedicated, ultra-clean full-page routes with a 4-tab mode bar (`Receipt (RV+)`, `Payment (PV−)`, `Contra (CV)`, `Journal (JV)`) and a viewport-pinned `sticky bottom-0` action bar.

---

## 1. Current `VoucherFormModal` Inventory & Deletion Readiness

Repository-wide grep across `app/`, `components/`, `actions/`, `lib/`, and `config/` confirms:

- **Single Importer:** `components/accounting/VoucherWorkspaceClient.tsx` (`L20–23`, `L56–57`, `L601`) is the **only** file importing `VoucherFormModal`, `VoucherAccountHeadOption`, and `VoucherTreasuryOption`.
- **`VoucherDetailModal.tsx`:** Does **not** import `VoucherFormModal`. It invokes an `onEditDraft(voucher)` callback prop (`L617`), which in `VoucherWorkspaceClient.tsx` can be cleanly replaced by navigating to `${basePath}/voucher/${v.id}/edit`.
- **Register Page Payload Optimization:** Neither `app/(workspace)/general/voucher/page.tsx` nor `app/(workspace)/projects/[projectSlug]/voucher/page.tsx` will need to pass `accountHeads` / `treasuryAccounts` to `VoucherWorkspaceClient` once creation/editing moves to dedicated pages.
- **Deletion Readiness:** **`components/accounting/VoucherFormModal.tsx` can be safely deleted** once `VoucherEntryPageClient.tsx` and the 4 dedicated routes are live.

---

## 2. CRITICAL Scroll-Container Inspection & `sticky bottom-0` Strategy

### Root Cause Caught in `WorkspaceShell.tsx` (`L109`)
Inspecting `components/layout/WorkspaceShell.tsx` and `app/(workspace)/layout.tsx`:
- Outer container (`L60`): `<div className="relative min-h-screen overflow-x-clip bg-[#F3F7FC]">` — uses `overflow-x-clip` (sticky-safe).
- Main element (`L109`):
  ```tsx
  <main className="@container/main flex min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] w-full min-w-0 flex-1 flex-col justify-between overflow-x-hidden px-3.5 pt-4 sm:px-5 sm:pt-5 lg:px-7 lg:pt-6">
    <div className="min-w-0">{children}</div>
    <WorkspaceFooter />
  </main>
  ```
- **Why `sticky bottom-0` Would Fail Without a 1-Word Fix:** Per the CSS Overflow specification, `overflow-x: hidden` (`overflow-x-hidden`) on `<main>` forces computed `overflow-y: auto`, turning `<main>` into an unbounded scroll container while `window` remains the actual scrolling viewport. Any `sticky bottom-0` element inside `<main>` will **fail to stick** to the bottom of the screen!
- **Exact Surgical Fix (1 token):** Change `overflow-x-hidden` → **`overflow-x-clip`** on `<main>` in `components/layout/WorkspaceShell.tsx:L109`. `overflow-x-clip` preserves identical horizontal clipping without creating a scroll container, allowing `position: sticky; bottom: 0` to stick natively to the viewport bottom on both desktop and mobile.

### Sticky Action Bar Layout & Shell Coexistence
- **Inside `VoucherEntryPageClient.tsx`:** Place the sticky bar as the final block inside the page wrapper:
  ```tsx
  <div className="sticky bottom-0 z-20 -mx-3.5 sm:-mx-5 lg:-mx-7 mt-6 border-t border-slate-200/85 bg-white/92 backdrop-blur-xl px-3.5 sm:px-5 lg:px-7 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)]">
  ```
  - **Left:** Live Decimal.js balance pill (`Balanced · Dr = Cr ৳...`, `Out of balance by ৳...`, or `Dr ৳... · Cr ৳...`).
  - **Right:** `Cancel`, `Save Draft`, and `Submit for Approval`.
  - **Interaction with `WorkspaceFooter.tsx`:** Because `<div className="min-w-0">{children}</div>` sits above `<WorkspaceFooter />` in normal flow, the sticky bar stays pinned to the viewport bottom while scrolling long multi-line entries and rests cleanly directly above `WorkspaceFooter` at the bottom of the page. **Zero edits needed to `WorkspaceFooter.tsx`.**
- **Interaction with `FloatingQuickActions.tsx` (`+` FAB):**
  - Currently rendered unconditionally at `fixed bottom-5 right-4 sm:bottom-7 sm:right-7 z-40`, which would directly cover the sticky `Submit for Approval` button.
  - **Exact Fix:** Auto-hide `FloatingQuickActions` on voucher entry/edit routes by returning `null` when `/^\/(?:general|projects\/[^/]+)\/voucher\/(?:new|[^/]+\/edit)$/.test(pathname)`.
  - Also update the `"Vouchers"` quick action (or add `"New Voucher"`) when `canCreate` is true? Recommendation: keep `"Vouchers"` pointing to `/voucher` (register) or link directly to `/voucher/new` only if desired — defaulting `"New Voucher"` to `/general/voucher/new` / `/projects/[slug]/voucher/new` when `accounts.voucher.create` / `voucher.create` is present is very convenient.
- **Breadcrumb Resolution in `Topbar.tsx` (`L55–L86`):**
  - Currently only reads `pathname.split("/")[2]` (under `/general`) and `pathname.split("/")[3]` (under `/projects/[slug]`), so `/general/voucher/new` would display `"Voucher"` instead of `"New Voucher"`.
  - **Exact Fix:** Check `segments[3]` / `segments[4]` so `*/voucher/new` displays **`New Voucher`** and `*/voucher/[id]/edit` displays **`Edit Voucher`**.
- **Sidebar Active Pill Note (`AppSidebar.tsx:L165–168`):**
  - `isDirectLinkActive` checks `pathname === href` strictly. Under a strict freeze of `AppSidebar.tsx`, navigating to `/general/voucher/new` won't highlight the `Voucher` pill (while `Topbar` clearly shows `CIS CENTRAL / New Voucher`). If you prefer keeping the `Voucher` pill highlighted on nested `/voucher/new` and `/voucher/*/edit` routes, a 1-line check in `isDirectLinkActive` (`if (href.endsWith("/voucher") && pathname.startsWith(`${href}/`)) return true;`) handles it cleanly without touching any styling or structure.

---

## 3. Complete List of Redundant Copy to Strip from the Form

Audited line-by-line from `components/accounting/VoucherFormModal.tsx`:

| Line(s) in `VoucherFormModal.tsx` | Current Copy (To Remove / Trim) | Replacement in New Full-Page Form |
|---|---|---|
| `L645–647` | `"Record balanced Receipt (RV+), Payment (PV−), Contra (CV), or Journal (JV) transactions in BDT."` | **Removed completely** |
| `L118, L125, L132, L139` & `L690–692` | 4 bulky mode cards + truncated subtitles (`"Inflow into Cash, Bank, or MFS"`, `"Outflow via Cash, Cheque, or MFS"`, `"Transfer between Cash, Bank & MFS"`, `"Multi-line non-cash Dr = Cr adjustment"`) | Clean 4-tab bar: **`Receipt (RV+)`**, **`Payment (PV−)`**, **`Contra (CV)`**, **`Journal (JV)`** (no descriptions) |
| `L873–878` | `"Bank Cheque Tracking (Optional)"` + `"Enter Cheque No. to track encashment clearance"` | **Removed helper text**; clean inline 3-column cheque row (`Cheque No.`, `Cheque Date`, `Cheque Payee`) |
| `L934–946` | `"Credit Account Heads (Income / Liability / Source)"` / `"Debit Account Heads (Expense / Asset / Settlement)"` + `"Selected Treasury Account is automatically debited/credited for the total."` | **Removed helper paragraph**; crisp header **`Line Items`** + `+ Add Line` button and column labels (`Account Head`, `Amount (BDT)`, `Line Memo`) |
| `L1145–1152` | `"Double-Entry Journal Lines (Minimum 2 Lines)"` + `"Enter either Debit (Dr) or Credit (Cr) per line. Totals must balance exactly."` | **Removed helper paragraph**; crisp header **`Journal Lines`** + `+ Add Line` button and column labels (`Account Head`, `Debit (Dr)`, `Credit (Cr)`, `Line Memo`) |
| `L717–724` | `"Received From (Donor / Source)"`, `"Paid To (Payee / Vendor / Staff)"`, `"Authorized Custodian / Reference"`, `"Reference / Party (Optional)"` | **`Received From`**, **`Paid To`**, **`Custodian / Reference`**, **`Reference / Party`** |
| `L780–784` | `"Deposit Into Treasury Account *"` / `"Pay From Treasury Account *"` | **`Treasury Account *`** |
| `L1044`, `L1072` | `"Source Account — From (Credited) *"` / `"Destination Account — To (Debited) *"` | **`From Account *`** / **`To Account *`** |
| `L854` | `"Transaction ID (TrxID) *"` | **`TrxID *`** |

**Preserved Strictly:** Clean input labels (`*` for required), concise placeholders, mode tab labels, live `Dr ৳... · Cr ৳...` balance status, and actionable validation error banners. All `<SelectTrigger>`s retain `w-full min-w-0 max-w-full overflow-hidden [&>span]:truncate` and grid parents retain `min-w-0` so zero horizontal overflow occurs at `375px`, `1366px`, or `1920px`.

---

## 4. Server Actions & Data Loading Verification

- **`actions/voucher.actions.ts` (`L560–L840`):**
  - `createVoucherAction` and `updateDraftVoucherAction` require **zero modifications** — their Zod payloads, RBAC checks (`VOUCHER_CREATE_PERMS`), double-entry validation, cheque handling, audit logging, notification dispatch, and `revalidateVoucherPaths` already match the exact form payload!
- **Lightweight Data Queries (`lib/accounting-reports.ts`):**
  - Add `getWorkspaceVoucherFormOptions(projectId)` returning only active `accountHeads` & active `treasuryAccounts` (avoids loading 300 vouchers just to open `/new` or `/edit`).
  - Add `getWorkspaceVoucherById(projectId, voucherId)` scoped strictly by `{ id: voucherId, projectId }` to prevent cross-workspace IDOR on `/edit`.

---

## 5. Exact File-by-File Implementation Plan

### Create (5 files)
1. `components/accounting/VoucherEntryPageClient.tsx` — Ultra-clean full-page tabbed form (`RV+`, `PV−`, `CV`, `JV`), responsive 12-col grid (zero overflow), live `Decimal.js` balance calculation, and viewport-pinned `sticky bottom-0` action bar.
2. `app/(workspace)/general/voucher/new/page.tsx` — `CIS Central` create page (`requireProjectAccess("general")` + `requireAnyPermission(["accounts.voucher.create", "voucher.create"])`, supports `?mode=RV|PV|CV|JV`).
3. `app/(workspace)/general/voucher/[voucherId]/edit/page.tsx` — `CIS Central` draft/rejected edit page with `notFound()` on missing/cross-workspace ID and redirect on non-editable status.
4. `app/(workspace)/projects/[projectSlug]/voucher/new/page.tsx` — Isolated Project create page (`?mode=` supported).
5. `app/(workspace)/projects/[projectSlug]/voucher/[voucherId]/edit/page.tsx` — Isolated Project draft/rejected edit page.

### Modify (7 files — 8 if optional `AppSidebar` active-pill highlight is approved)
1. `lib/accounting-reports.ts` — Export `getWorkspaceVoucherFormOptions(projectId)` & `getWorkspaceVoucherById(projectId, voucherId)`.
2. `components/layout/WorkspaceShell.tsx` — 1-word fix on `<main>`: `overflow-x-hidden` → `overflow-x-clip` so `sticky bottom-0` works natively.
3. `components/layout/FloatingQuickActions.tsx` — Return `null` on `*/voucher/new` and `*/voucher/*/edit`; optionally route `"New Voucher"` action to `*/voucher/new`.
4. `components/layout/Topbar.tsx` — Show `"New Voucher"` / `"Edit Voucher"` breadcrumbs on the new routes.
5. `components/accounting/VoucherWorkspaceClient.tsx` — Remove `VoucherFormModal` mount & `accountHeads`/`treasuryAccounts` props; wire `New Voucher`, row `Edit`, mobile `Edit`, and `VoucherDetailModal.onEditDraft` to `<Link>` / `router.push` on `*/voucher/new` and `*/voucher/[id]/edit`; display post-save feedback from `?saved=` initial notice prop.
6. `app/(workspace)/general/voucher/page.tsx` — Read `searchParams` (`saved` / `notice`) and pass `initialNotice` to `VoucherWorkspaceClient` (drop unused `accountHeads`/`treasuryAccounts` props).
7. `app/(workspace)/projects/[projectSlug]/voucher/page.tsx` — Same `searchParams` (`saved` / `notice`) wiring.
8. *(Optional, pending approval)* `components/layout/AppSidebar.tsx` — 1-line check in `isDirectLinkActive` so the `Voucher` sidebar pill stays active on `*/voucher/new` and `*/voucher/*/edit`.

### Delete (1 file)
1. `components/accounting/VoucherFormModal.tsx` — Fully retired once replaced by `VoucherEntryPageClient.tsx`.

---

## 6. Key Edge Cases & Design Freeze Confirmation

1. **Mode Tab Lock in Edit Mode (Important Accounting Invariant):** `voucherNo` is allocated on initial draft creation using the mode prefix (e.g., `GEN-PV-2026-0012`). Locking the mode tabs in Edit Mode (showing only the voucher's current mode as active while disabling the other 3 tabs) prevents a `PV` voucher number from ever turning into an `RV` or `JV` voucher!
2. **Non-Editable / Cross-Workspace Guard on `/edit`:**
   - Missing ID or `voucher.projectId !== workspace.id` → `notFound()`.
   - `status` in `["SUBMITTED", "APPROVED", "VOID"]` → server `redirect(`${basePath}/voucher?notice=locked`)` so locked vouchers can never be opened for editing via URL manipulation.
   - `REJECTED` vouchers display their `rejectedReason` audit note cleanly in a subtle top banner so the maker knows exactly what to fix before re-submitting!
3. **`?mode=` Query Param on `/new`:** Case-insensitively accepts `RV`, `PV`, `CV`, or `JV`; defaults cleanly to `PV` when absent or invalid.
4. **Post-Save Redirect Without `<Suspense>` Boilerplate:** Redirecting to `${basePath}/voucher?saved=${encodeURIComponent(msg)}` and reading `searchParams` on the Server Component page (`initialNotice`) avoids client `useSearchParams()` Suspense warnings while immediately showing the emerald confirmation banner (and clearing the query param via `window.history.replaceState` after mount).
5. **Strict Design Freeze Confirmed:** Zero modifications needed to `app/globals.css`, `app/layout.tsx`, `prisma/schema.prisma`, `actions/voucher.actions.ts`, `components/ui/dialog.tsx`, `select.tsx`, `button.tsx`, or `WorkspaceFooter.tsx`.
