# Demo Seeder & Cleanup — Changes Report (`FY 2026-27`)

- **Project:** Community Initiative Society (CIS) Accounts & Staff Management (`accounts.cis-bd.org` / `cis-mgm.vercel.app`)
- **Audit Reference:** `docs/reports/demo-seed-audit.md`
- **Execution Gate:** Static verification completed — **neither `seed-demo.ts` nor `cleanup-demo.ts` has been executed against any database**.

---

## 1. Files Created (Zero App / Schema / Seed Modifications)

| File | Purpose |
|---|---|
| `prisma/seed-demo.ts` | Idempotent, reversible, double-entry-balanced FY `2026-27` (Jul–Dec 2026) demo data seeder with dynamic active-workspace detection, `Decimal.js` math, TiDB-safe small transactions, and 5 post-seed integrity assertions. |
| `prisma/cleanup-demo.ts` | Surgical reversal script that blocks safely if live child rows reference `cdemo` parents, deletes strictly in reverse `onDelete: Restrict` FK order, and reverts exact stored opening balance deltas. |
| `docs/reports/demo-seed-changes-report.md` | This implementation & execution guide. |

*(Confirmed zero edits to `prisma/schema.prisma`, `prisma/seed.ts`, `package.json`, `app/`, `components/`, `actions/`, `config/`, or `lib/`.)*

---

## 2. Key Technical Safeguards Implemented

1. **Valid 25-Character CUID IDs (`cdemo...`):**
   - `demoId(kind, seq)` generates exact 25-char lowercase alphanumeric IDs (`cdemo` + 4-char tag + 16-digit zero-padded sequence) verified against `zod@3.25.76` `z.string().cuid()` for all 14 seeded entity kinds (`aud`, `head`, `stf`, `vch`, `vln`, `chq`, `adv`, `adj`, `lon`, `lrp`, `prn`, `pit`, `pft`, `ntf`).
   - Zero `[DEMO]` tags appear anywhere in visible UI labels, while every demo row remains surgically identifiable via `id.startsWith("cdemo")`.
2. **Exact Schema Field Alignment:**
   - `ProvidentFundTransaction` uses exact schema columns: `staffId`, `txDate` (`toDhakaNoon(ymd)`), and `remarks`.
   - All `DateTime` columns use `toDhakaNoon(ymd)` from `lib/dhaka-date.ts` to prevent UTC day-shift drift.
3. **Dynamic Workspace Discovery & Idempotency:**
   - Dynamically discovers all active workspaces (`prisma.project.findMany({ where: { isActive: true } })`) — works cleanly on 3, 5, or more projects, calling `seedProjectAccountingDefaults`, `ensureWorkspacePfHead`, and `ensureGeneralInterestHead` idempotently.
   - Guarded by completion marker `AuditLog (id: "cdemoaud00000000000000001", action: "DEMO_DATA_SEEDED")`, persisting exact `openingDeltasByWorkspace` so `cleanup-demo.ts` subtracts only demo opening deltas without disturbing live opening balances.
   - Resolves next free `voucherNo` sequence per prefix, avoids `employeeCode` collisions, and skips occupied `(projectId, payrollMonth)` slots.
   - Supports optional `--anchor=YYYY-MM-DD` (default `2026-12-29`) and `--dry-run` CLI flags.
4. **TiDB Cloud Serverless Compatibility:**
   - Uses small, focused per-voucher / per-record transactions (`{ timeout: 20_000, maxWait: 10_000 }`) rather than one monolithic transaction.
   - Writes the reversible opening-delta marker immediately after opening balances so even a WAN interruption can be cleanly rolled back via `cleanup-demo.ts`.
5. **5 Automated Post-Seed Integrity Assertions (`verifySeededIntegrity`):**
   - **Assertion 1:** Every `cdemo` `Voucher` satisfies `Sum(debit) === Sum(credit) === totalAmount` (`Decimal.js`).
   - **Assertion 2:** Every active workspace Trial Balance satisfies `Opening Dr === Opening Cr`, `Period Dr === Period Cr`, and `Closing Dr === Closing Cr`.
   - **Assertion 3:** Every active workspace Cashbook Closing (`CASH`, `BANK`, `MFS` using exact Treasury GL line flows on 3-line Payroll `PV`s) equals Ledger Closing of linked Treasury heads.
   - **Assertion 4:** Every active workspace `pf_transactions` net balance (`CONTRIBUTION + ADJUSTMENT - WITHDRAWAL`) equals `2020 Provident Fund Payable` Credit closing balance.
   - **Assertion 5:** `CIS Central` Loan Sub-Ledger remaining principal equals `2010 Bank & Institutional Loan Payable` Credit closing balance, with zero `BANK_LOAN` heads classified as `INCOME`.

---

## 3. Expected Demo Dataset Summary (With All 6 Workspaces Active)

- **Workspaces Covered:** `CIS Central` (`general`) + `NPF`, `DANISH TV`, `DFAT`, `Camp 14 Rohingya`, `Camp 15 Rohingya` (and any additional custom active project).
- **Opening Balances:** Balanced `Cash` (`1010`), `Bank` (`1020`), and `MFS` (`1030`) DEBIT deltas matched to the paisa by `3010 Accumulated Fund & Reserves` CREDIT delta across every workspace.
- **Vouchers & Cheques (Jul–Dec 2026):**
  - `CIS Central`: 2 overhead `RV`s, 18 monthly `PV`s (Bank/MFS/Cash), 2 `CV`s, 1 `JV`, 1 `DRAFT` + 1 `SUBMITTED` voucher, 5 `CLEARED` cheques + 1 `PENDING_ENCASHMENT` cheque (`>3d` overdue).
  - Per Active Project: 6 monthly `RV`s (Foreign Grant + Local Contribution), 18 monthly `PV`s (Bank/MFS/Cash), 2 `CV`s, 1 `JV`, historical `CLEARED` cheques + 2 `PENDING_ENCASHMENT` cheques (`>3d` overdue across first 2 projects), plus `DRAFT`/`SUBMITTED` Maker-Checker vouchers on first 2 projects.
- **`CIS Central` Advances (`GL 1100`):** 4 records (`1` `PENDING`, `1` `PARTIAL` with `JV`, `1` `SETTLED` with `JV` + `RV` cash refund, `1` `SETTLED` with full `JV`).
- **`CIS Central` Loans (`GL 2010` + `GL 5030`):** 2 institutional loans (`1` `ACTIVE` Sonali Bank ৳12,00,000 principal with 3 monthly Principal + Interest `PV`s → ৳9,00,000 remaining principal; `1` `PAID` BRAC Bank ৳4,00,000 bridge loan fully repaid).
- **Staff, Payroll & Employee-Only PF (`GL 5020` + `GL 2020`):**
  - 17 staff across 6 workspaces (`6` in `CIS Central`, `3` in `NPF`, `2` each in `DANISH TV`, `DFAT`, `Camp 14`, `Camp 15`) with mixed `0%`, `5%`, `8%`, `10%` Employee-Only PF rates.
  - 13 `PAID` monthly payroll runs (`2026-09`..`2026-11` in `CIS Central`, `2026-10`..`2026-11` per project) posting balanced 3-line `PV`s + `CONTRIBUTION` rows in `pf_transactions`.
  - 2 open runs (`CIS Central` `2026-12` `APPROVED` ready to disburse; first project `2026-12` `DRAFT` ready for PF edit/approval).
  - 1 `CIS Central` PF `WITHDRAWAL` (`৳10,000` `PV` `Dr 2020 / Cr 1020` + `WITHDRAWAL` row).
- **Notifications:** 6 unread notifications (`3` for Admin, `3` for Accounts Manager) pointing to open payroll, PF ledger, and submitted vouchers.

---

## 4. Static Verification Results

- **`npx tsc --noEmit`:** Exit `0` (0 errors)
- **`npm run lint`:** Exit `0` (`✔ No ESLint warnings or errors`)
- **Strict TS Check (`any`, `@ts-ignore`, `@ts-nocheck`):** `0` hits
- **Zod `.cuid()` Verification:** All 14 `demoId(...)` kinds passed (`length === 25`, `z.string().cuid().safeParse(id).success === true`)
- **`src/` Folder Check:** `False` (clean root structure preserved)

---

## 5. Exact PowerShell Execution Commands

### A. Local MySQL Development (`localhost:3306`)

```powershell
# Optional preview without writing to DB:
npx tsx prisma/seed-demo.ts --dry-run

# 1. Ensure all 6 workspaces & starter defaults exist (additive/idempotent):
npx prisma db seed

# 2. Seed balanced FY 2026-27 demo dataset & run 5 integrity assertions:
npx tsx prisma/seed-demo.ts

# Later — preview or run surgical cleanup:
npx tsx prisma/cleanup-demo.ts --dry-run
npx tsx prisma/cleanup-demo.ts
```

### B. Live Production / TiDB Cloud (Session-Scoped — Never Edit `.env`)

```powershell
# 1. Set your TiDB Cloud Production DATABASE_URL for this PowerShell session only:
$env:DATABASE_URL="YOUR_TIDB_PRODUCTION_DATABASE_URL"

# 2. Add missing Camp 14 Rohingya & Camp 15 Rohingya workspaces + starter COA/Treasury (additive):
npx prisma db seed

# 3. Seed balanced FY 2026-27 demo data & run all 5 integrity assertions:
npx tsx prisma/seed-demo.ts

# 4. Clear production DATABASE_URL from the terminal session immediately:
Remove-Item Env:DATABASE_URL
```

**Surgical Cleanup on TiDB Cloud (before live production onboarding):**

```powershell
$env:DATABASE_URL="YOUR_TIDB_PRODUCTION_DATABASE_URL"
npx tsx prisma/cleanup-demo.ts --dry-run
npx tsx prisma/cleanup-demo.ts
Remove-Item Env:DATABASE_URL
```
