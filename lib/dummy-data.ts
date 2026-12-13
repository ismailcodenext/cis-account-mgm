import { computeGeneralVariance, sumMoney } from "@/lib/money";

export interface ProjectFinancialSummary {
  slug: string;
  code: string;
  name: string;
  donor: string;
  foreignGrant: number;
  localDonorIncome: number;
  totalIncome: number;
  totalExpenditure: number;
  projectBalance: number;
  activeCenters: number;
  outstandingAdvances: number;
  bankLoanLiability: number; // Strictly Liability — NEVER included in totalIncome
  cashInHand: number;
  bankBalance: number;
  mfsBalance: number;
  cashInTransit: number;
  monthlyTrend: Array<{ month: string; income: number; expenditure: number }>;
  expenseBreakdown: Array<{ category: string; amount: number }>;
}

export interface GeneralAdminExpenseRow {
  id: string;
  date: string;
  voucherNo: string;
  category: string;
  particulars: string;
  paymentMode: "Cash" | "Bank Cheque" | "bKash" | "Nagad";
  reference: string;
  approvedBy: string;
  amount: number;
  status: "Approved" | "Submitted" | "Draft";
}

export interface LiquidityChannel {
  id: string;
  group: "Cash in Hand" | "Bank Accounts" | "Mobile Wallets (MFS)" | "Cash-in-Transit";
  accountName: string;
  institution: string;
  accountNo: string;
  projectScope: string;
  balance: number;
}

export interface PendingChequeAlert {
  id: string;
  chequeNo: string;
  bankName: string;
  projectSlug: string;
  projectCode: string;
  voucherNo: string;
  payee: string;
  issueDate: string;
  daysPending: number;
  amount: number;
  status: "Overdue (>3d)" | "Pending Encashment";
}

export interface CashbookRow {
  id: string;
  date: string;
  voucherNo: string;
  center: string;
  particulars: string;
  channel: "Cash" | "Bank" | "bKash" | "Nagad" | "Rocket";
  trxOrChequeRef: string;
  cashDr: number;
  cashCr: number;
  bankDr: number;
  bankCr: number;
  mfsDr: number;
  mfsCr: number;
  runningBalance: number;
}

export interface TrialBalanceRow {
  code: string;
  head: string;
  category: "Asset" | "Liability" | "Fund / Income" | "Expenditure";
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
  note?: string;
}

export interface LedgerRow {
  id: string;
  date: string;
  voucherNo: string;
  accountCode: string;
  accountHead: string;
  center: string;
  narration: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface VoucherRow {
  id: string;
  voucherNo: string;
  date: string;
  type: "Payment" | "Receipt" | "Journal" | "Contra";
  center: string;
  payee: string;
  paymentMode: "Cash" | "Cheque" | "bKash" | "Nagad" | "Rocket";
  chequeNo: string;
  mfsTrxId: string;
  amount: number;
  voucherStatus: "Draft" | "Submitted" | "Approved";
  instrumentStatus: "Unused" | "Issued" | "Pending Encashment" | "Cleared" | "Void";
}

export interface AdvanceRow {
  id: string;
  refNo: string;
  date: string;
  staffOrVendor: string;
  center: string;
  purpose: string;
  issuedAmount: number;
  settledAmount: number;
  balanceDue: number;
  agingDays: number;
  status: "Unsettled" | "Partial" | "Settled" | "Overdue";
}

export interface LoanRow {
  id: string;
  facilityNo: string;
  lender: string;
  drawdownDate: string;
  principal: number;
  repaid: number;
  outstandingLiability: number;
  interestRate: string;
  nextInstallmentDate: string;
  classification: "Liability Only";
  status: "Active" | "In Progress" | "Settled";
}

export interface StaffPayrollRow {
  id: string;
  staffId: string;
  name: string;
  designation: string;
  center: string;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netPayable: number;
  paymentChannel: "Bank Transfer" | "bKash Payroll" | "Nagad Payroll";
  status: "Draft" | "Pending Approval" | "Approved" | "Paid";
}

export const PROJECT_FINANCIALS: Record<string, ProjectFinancialSummary> = {
  npf: {
    slug: "npf",
    code: "NPF",
    name: "NPF Project",
    donor: "National Primary Health Fund & Co-Donors",
    foreignGrant: 18_500_000,
    localDonorIncome: 3_250_000,
    totalIncome: 21_750_000,
    totalExpenditure: 16_420_000,
    projectBalance: 5_330_000,
    activeCenters: 3,
    outstandingAdvances: 645_000,
    bankLoanLiability: 1_500_000,
    cashInHand: 420_000,
    bankBalance: 3_890_000,
    mfsBalance: 615_000,
    cashInTransit: 405_000,
    monthlyTrend: [
      { month: "Jul", income: 3_800_000, expenditure: 2_550_000 },
      { month: "Aug", income: 3_200_000, expenditure: 2_720_000 },
      { month: "Sep", income: 4_150_000, expenditure: 2_890_000 },
      { month: "Oct", income: 3_400_000, expenditure: 2_640_000 },
      { month: "Nov", income: 3_600_000, expenditure: 2_780_000 },
      { month: "Dec", income: 3_600_000, expenditure: 2_840_000 },
    ],
    expenseBreakdown: [
      { category: "Clinic Staff & Medical Payroll", amount: 7_450_000 },
      { category: "Essential Medicines & Diagnostics", amount: 4_180_000 },
      { category: "Field Center Operations & Rent", amount: 2_390_000 },
      { category: "Community Outreach & Training", amount: 1_520_000 },
      { category: "Logistics & Cold-Chain Transport", amount: 880_000 },
    ],
  },
  "danish-tv": {
    slug: "danish-tv",
    code: "DANISH_TV",
    name: "DANISH TV Project",
    donor: "Danish Media Relief & Community Health Grant",
    foreignGrant: 14_200_000,
    localDonorIncome: 1_400_000,
    totalIncome: 15_600_000,
    totalExpenditure: 11_860_000,
    projectBalance: 3_740_000,
    activeCenters: 2,
    outstandingAdvances: 380_000,
    bankLoanLiability: 850_000,
    cashInHand: 285_000,
    bankBalance: 2_745_000,
    mfsBalance: 440_000,
    cashInTransit: 270_000,
    monthlyTrend: [
      { month: "Jul", income: 2_800_000, expenditure: 1_820_000 },
      { month: "Aug", income: 2_400_000, expenditure: 1_960_000 },
      { month: "Sep", income: 2_900_000, expenditure: 2_050_000 },
      { month: "Oct", income: 2_500_000, expenditure: 1_940_000 },
      { month: "Nov", income: 2_400_000, expenditure: 2_010_000 },
      { month: "Dec", income: 2_600_000, expenditure: 2_080_000 },
    ],
    expenseBreakdown: [
      { category: "Coastal Field Unit Salaries", amount: 5_120_000 },
      { category: "Water, Sanitation & Hygiene Kits", amount: 2_940_000 },
      { category: "Community Broadcast & Awareness", amount: 1_890_000 },
      { category: "Field Post Maintenance", amount: 1_240_000 },
      { category: "Monitoring & Donor Reporting", amount: 670_000 },
    ],
  },
  dfat: {
    slug: "dfat",
    code: "DFAT",
    name: "DFAT Project",
    donor: "Australian DFAT Maternal & Livelihood Grant",
    foreignGrant: 24_000_000,
    localDonorIncome: 1_850_000,
    totalIncome: 25_850_000,
    totalExpenditure: 19_640_000,
    projectBalance: 6_210_000,
    activeCenters: 3,
    outstandingAdvances: 715_000,
    bankLoanLiability: 1_200_000,
    cashInHand: 510_000,
    bankBalance: 4_520_000,
    mfsBalance: 725_000,
    cashInTransit: 455_000,
    monthlyTrend: [
      { month: "Jul", income: 4_500_000, expenditure: 3_150_000 },
      { month: "Aug", income: 4_100_000, expenditure: 3_240_000 },
      { month: "Sep", income: 4_650_000, expenditure: 3_390_000 },
      { month: "Oct", income: 4_000_000, expenditure: 3_210_000 },
      { month: "Nov", income: 4_200_000, expenditure: 3_320_000 },
      { month: "Dec", income: 4_400_000, expenditure: 3_330_000 },
    ],
    expenseBreakdown: [
      { category: "Maternal Healthcare Personnel", amount: 8_640_000 },
      { category: "Livelihood Grants & Beneficiaries", amount: 5_210_000 },
      { category: "Clinic Equipment & Supplies", amount: 2_890_000 },
      { category: "Regional Hub Operations", amount: 1_960_000 },
      { category: "Audit, Travel & Compliance", amount: 940_000 },
    ],
  },
};

export const PROJECT_LIST = Object.values(PROJECT_FINANCIALS);

export const GENERAL_ADMIN_EXPENSES: GeneralAdminExpenseRow[] = [
  {
    id: "ga-01",
    date: "2026-12-12",
    voucherNo: "GEN-PV-2026-0412",
    category: "Head Office Admin Payroll",
    particulars: "Central Directorate, Finance & IT Payroll — Dec 2026",
    paymentMode: "Bank Cheque",
    reference: "CHQ-884210",
    approvedBy: "Farhana Rahman",
    amount: 1_680_000,
    status: "Approved",
  },
  {
    id: "ga-02",
    date: "2026-12-10",
    voucherNo: "GEN-PV-2026-0409",
    category: "Head Office Rent & Utilities",
    particulars: "Dhaka Head Office Floor Lease, DESCO & WASA Bills",
    paymentMode: "Bank Cheque",
    reference: "CHQ-884205",
    approvedBy: "Farhana Rahman",
    amount: 540_000,
    status: "Approved",
  },
  {
    id: "ga-03",
    date: "2026-12-09",
    voucherNo: "GEN-PV-2026-0404",
    category: "Refreshments / Khawadawa",
    particulars: "Executive Board Meeting & Donor Review Refreshments",
    paymentMode: "Cash",
    reference: "PC-1192",
    approvedBy: "Farhana Rahman",
    amount: 98_500,
    status: "Approved",
  },
  {
    id: "ga-04",
    date: "2026-12-08",
    voucherNo: "GEN-PV-2026-0401",
    category: "Tea, Sugar & Pantry",
    particulars: "Monthly Tea, Sugar, Milk & Drinking Water Jars (HO)",
    paymentMode: "bKash",
    reference: "BK9X2841LQ",
    approvedBy: "Farhana Rahman",
    amount: 46_200,
    status: "Approved",
  },
  {
    id: "ga-05",
    date: "2026-12-07",
    voucherNo: "GEN-PV-2026-0398",
    category: "Tissue & Office Hygiene",
    particulars: "Facial Tissue, Handwash & Sanitization Supplies (Q4)",
    paymentMode: "Cash",
    reference: "PC-1187",
    approvedBy: "Farhana Rahman",
    amount: 34_800,
    status: "Approved",
  },
  {
    id: "ga-06",
    date: "2026-12-05",
    voucherNo: "GEN-PV-2026-0392",
    category: "Office Stationery & Printing",
    particulars: "Voucher Books, A4 Paper Reams, Toner Cartridges & Files",
    paymentMode: "Nagad",
    reference: "NG7741029A",
    approvedBy: "Farhana Rahman",
    amount: 124_500,
    status: "Approved",
  },
  {
    id: "ga-07",
    date: "2026-12-03",
    voucherNo: "GEN-PV-2026-0386",
    category: "IT, Cloud & Connectivity",
    particulars: "Dedicated Fiber Internet, Domain & Accounting Server Hosting",
    paymentMode: "Bank Cheque",
    reference: "CHQ-884198",
    approvedBy: "Tariqul Islam",
    amount: 145_000,
    status: "Submitted",
  },
  {
    id: "ga-08",
    date: "2026-12-01",
    voucherNo: "GEN-PV-2026-0381",
    category: "Central Audit & Legal Retainer",
    particulars: "NGOAB Filing & Statutory External Audit Coordination Fee",
    paymentMode: "Bank Cheque",
    reference: "CHQ-884191",
    approvedBy: "Tariqul Islam",
    amount: 176_000,
    status: "Approved",
  },
];

export const LIQUIDITY_CHANNELS: LiquidityChannel[] = [
  {
    id: "liq-1",
    group: "Cash in Hand",
    accountName: "Head Office Petty Cash + 8 Center Cash Boxes",
    institution: "CIS Treasury Vaults",
    accountNo: "CASH-CONSOLIDATED",
    projectScope: "ALL",
    balance: 1_365_000,
  },
  {
    id: "liq-2",
    group: "Bank Accounts",
    accountName: "CIS Mother Fund Current A/C",
    institution: "Sonali Bank PLC (Motijheel)",
    accountNo: "0102-000482911",
    projectScope: "GENERAL",
    balance: 2_840_000,
  },
  {
    id: "liq-3",
    group: "Bank Accounts",
    accountName: "NPF Dedicated Project A/C",
    institution: "Dutch-Bangla Bank PLC",
    accountNo: "115-120-0039481",
    projectScope: "NPF",
    balance: 3_890_000,
  },
  {
    id: "liq-4",
    group: "Bank Accounts",
    accountName: "DFAT Foreign Donation Mother A/C",
    institution: "BRAC Bank PLC (Gulshan)",
    accountNo: "1501-2049182001",
    projectScope: "DFAT",
    balance: 4_520_000,
  },
  {
    id: "liq-5",
    group: "Bank Accounts",
    accountName: "DANISH TV Project Operating A/C",
    institution: "Islami Bank Bangladesh PLC",
    accountNo: "2050-1920100442",
    projectScope: "DANISH_TV",
    balance: 2_745_000,
  },
  {
    id: "liq-6",
    group: "Mobile Wallets (MFS)",
    accountName: "bKash Corporate Disbursement Wallet",
    institution: "bKash Limited",
    accountNo: "01711-889900",
    projectScope: "ALL",
    balance: 985_000,
  },
  {
    id: "liq-7",
    group: "Mobile Wallets (MFS)",
    accountName: "Nagad Field Stipend Wallet",
    institution: "Nagad",
    accountNo: "01819-445566",
    projectScope: "NPF / DFAT",
    balance: 545_000,
  },
  {
    id: "liq-8",
    group: "Mobile Wallets (MFS)",
    accountName: "Rocket Coastal Field Wallet",
    institution: "DBBL Rocket",
    accountNo: "01715-223344-8",
    projectScope: "DANISH_TV",
    balance: 250_000,
  },
  {
    id: "liq-9",
    group: "Cash-in-Transit",
    accountName: "Unencashed Cheques & In-Transit Inter-Bank Transfers",
    institution: "Pending Clearing Pool",
    accountNo: "CIT-PENDING",
    projectScope: "ALL",
    balance: 1_130_000,
  },
];

export const PENDING_CHEQUE_ALERTS: PendingChequeAlert[] = [
  {
    id: "chq-1",
    chequeNo: "DBBL-449108",
    bankName: "Dutch-Bangla Bank PLC",
    projectSlug: "npf",
    projectCode: "NPF",
    voucherNo: "NPF-PV-2026-0814",
    payee: "Square Pharmaceuticals Distributor",
    issueDate: "2026-12-06",
    daysPending: 8,
    amount: 425_000,
    status: "Overdue (>3d)",
  },
  {
    id: "chq-2",
    chequeNo: "BRAC-771204",
    bankName: "BRAC Bank PLC",
    projectSlug: "dfat",
    projectCode: "DFAT",
    voucherNo: "DFAT-PV-2026-0629",
    payee: "Sylhet Medical Diagnostics Ltd.",
    issueDate: "2026-12-08",
    daysPending: 6,
    amount: 315_000,
    status: "Overdue (>3d)",
  },
  {
    id: "chq-3",
    chequeNo: "IBBL-309812",
    bankName: "Islami Bank Bangladesh PLC",
    projectSlug: "danish-tv",
    projectCode: "DANISH_TV",
    voucherNo: "DTV-PV-2026-0341",
    payee: "Khulna Community Print & Media",
    issueDate: "2026-12-09",
    daysPending: 5,
    amount: 210_000,
    status: "Overdue (>3d)",
  },
  {
    id: "chq-4",
    chequeNo: "SON-884198",
    bankName: "Sonali Bank PLC",
    projectSlug: "general",
    projectCode: "GENERAL",
    voucherNo: "GEN-PV-2026-0386",
    payee: "Amber IT Corporate Fiber",
    issueDate: "2026-12-12",
    daysPending: 2,
    amount: 145_000,
    status: "Pending Encashment",
  },
];

export function getGeneralConsolidatedMetrics() {
  const totalIncome = sumMoney(PROJECT_LIST.map((p) => p.totalIncome));
  const totalProjectExpenditure = sumMoney(
    PROJECT_LIST.map((p) => p.totalExpenditure)
  );
  const generalAdminExpenses = sumMoney(
    GENERAL_ADMIN_EXPENSES.map((e) => e.amount)
  );

  const variance = computeGeneralVariance({
    totalIncome,
    totalProjectExpenditure,
    generalAdminExpenses,
  });

  const totalCashInHand = sumMoney(
    LIQUIDITY_CHANNELS.filter((c) => c.group === "Cash in Hand").map(
      (c) => c.balance
    )
  ).toNumber();
  const totalBankBalance = sumMoney(
    LIQUIDITY_CHANNELS.filter((c) => c.group === "Bank Accounts").map(
      (c) => c.balance
    )
  ).toNumber();
  const totalMfsBalance = sumMoney(
    LIQUIDITY_CHANNELS.filter((c) => c.group === "Mobile Wallets (MFS)").map(
      (c) => c.balance
    )
  ).toNumber();
  const totalCashInTransit = sumMoney(
    LIQUIDITY_CHANNELS.filter((c) => c.group === "Cash-in-Transit").map(
      (c) => c.balance
    )
  ).toNumber();

  return {
    totalIncome: variance.totalIncome.toNumber(),
    totalProjectExpenditure: variance.totalProjectExpenditure.toNumber(),
    projectVariance: variance.projectVariance.toNumber(),
    generalAdminExpenses: variance.generalAdminExpenses.toNumber(),
    combinedOutflow: variance.combinedOutflow.toNumber(),
    generalVariance: variance.generalVariance.toNumber(),
    liquidityTotals: {
      cashInHand: totalCashInHand,
      bankAccounts: totalBankBalance,
      mobileWallets: totalMfsBalance,
      cashInTransit: totalCashInTransit,
      grandTotalLiquidity: sumMoney([
        totalCashInHand,
        totalBankBalance,
        totalMfsBalance,
        totalCashInTransit,
      ]).toNumber(),
    },
  };
}

export function getProjectSummary(slug: string): ProjectFinancialSummary {
  return (
    PROJECT_FINANCIALS[slug.toLowerCase()] ?? {
      ...PROJECT_FINANCIALS.npf,
      slug,
      code: slug.toUpperCase(),
      name: `${slug.toUpperCase()} Project`,
    }
  );
}

export function getProjectCashbookRows(slug: string): CashbookRow[] {
  const prefix = getProjectSummary(slug).code;
  const centerA =
    slug === "danish-tv"
      ? "CTR-04 Khulna"
      : slug === "dfat"
      ? "CTR-06 Sylhet"
      : "CTR-01 Dhaka";
  const centerB =
    slug === "danish-tv"
      ? "CTR-05 Satkhira"
      : slug === "dfat"
      ? "CTR-07 Sunamganj"
      : "CTR-02 Gazipur";

  return [
    {
      id: "cb-1",
      date: "2026-12-01",
      voucherNo: `${prefix}-RV-2026-0118`,
      center: "Head Office",
      particulars: "Foreign Grant Q4 Tranche Received (NGOAB FD-6 Approved)",
      channel: "Bank",
      trxOrChequeRef: "SWIFT-BD8829104",
      cashDr: 0,
      cashCr: 0,
      bankDr: 3_500_000,
      bankCr: 0,
      mfsDr: 0,
      mfsCr: 0,
      runningBalance: 5_420_000,
    },
    {
      id: "cb-2",
      date: "2026-12-03",
      voucherNo: `${prefix}-CV-2026-0042`,
      center: centerA,
      particulars: "Bank Withdrawal to Center Petty Cash Vault",
      channel: "Cash",
      trxOrChequeRef: "CHQ-449102",
      cashDr: 250_000,
      cashCr: 0,
      bankDr: 0,
      bankCr: 250_000,
      mfsDr: 0,
      mfsCr: 0,
      runningBalance: 5_420_000,
    },
    {
      id: "cb-3",
      date: "2026-12-05",
      voucherNo: `${prefix}-PV-2026-0811`,
      center: centerA,
      particulars: "Essential Medicines & Clinical Consumables Procurement",
      channel: "Bank",
      trxOrChequeRef: "CHQ-449108",
      cashDr: 0,
      cashCr: 0,
      bankDr: 0,
      bankCr: 425_000,
      mfsDr: 0,
      mfsCr: 0,
      runningBalance: 4_995_000,
    },
    {
      id: "cb-4",
      date: "2026-12-07",
      voucherNo: `${prefix}-PV-2026-0815`,
      center: centerB,
      particulars: "Field Health Volunteer Monthly Stipend Disbursement",
      channel: "bKash",
      trxOrChequeRef: "BK8M7721PQ",
      cashDr: 0,
      cashCr: 0,
      bankDr: 0,
      bankCr: 0,
      mfsDr: 0,
      mfsCr: 186_000,
      runningBalance: 4_809_000,
    },
    {
      id: "cb-5",
      date: "2026-12-09",
      voucherNo: `${prefix}-PV-2026-0819`,
      center: centerB,
      particulars: "Community Beneficiary Transport & Nutrition Support",
      channel: "Nagad",
      trxOrChequeRef: "NG6630918K",
      cashDr: 0,
      cashCr: 0,
      bankDr: 0,
      bankCr: 0,
      mfsDr: 0,
      mfsCr: 94_500,
      runningBalance: 4_714_500,
    },
    {
      id: "cb-6",
      date: "2026-12-11",
      voucherNo: `${prefix}-PV-2026-0824`,
      center: centerA,
      particulars: "Clinic Utility Bills, Generator Fuel & Minor Repairs",
      channel: "Cash",
      trxOrChequeRef: "PC-0942",
      cashDr: 0,
      cashCr: 68_500,
      bankDr: 0,
      bankCr: 0,
      mfsDr: 0,
      mfsCr: 0,
      runningBalance: 4_646_000,
    },
    {
      id: "cb-7",
      date: "2026-12-13",
      voucherNo: `${prefix}-PV-2026-0828`,
      center: centerB,
      particulars: "Remote Outreach Mobile Allowance Batch",
      channel: "Rocket",
      trxOrChequeRef: "RK44192837",
      cashDr: 0,
      cashCr: 0,
      bankDr: 0,
      bankCr: 0,
      mfsDr: 0,
      mfsCr: 52_000,
      runningBalance: 4_594_000,
    },
  ];
}

export function getProjectTrialBalanceRows(slug: string): TrialBalanceRow[] {
  const summary = getProjectSummary(slug);
  // Construct strictly balanced Debit === Credit rows for each project!
  // Assets + Expenditure (Debit) === Fund/Income + Liabilities + Retained Fund (Credit)
  const cashAndBankTotal =
    summary.cashInHand +
    summary.bankBalance +
    summary.mfsBalance +
    summary.cashInTransit;
  const fixedAssets = 1_450_000;
  const staffAdvances = summary.outstandingAdvances;
  const totalDebits =
    cashAndBankTotal + fixedAssets + staffAdvances + summary.totalExpenditure;
  const accountsPayable = 385_000;
  const openingCapitalFund =
    totalDebits -
    summary.totalIncome -
    summary.bankLoanLiability -
    accountsPayable;

  return [
    {
      code: "1010",
      head: "Cash in Hand (Center Petty Cash)",
      category: "Asset",
      openingBalance: 310_000,
      periodDebit: summary.cashInHand + 140_000,
      periodCredit: 450_000,
      closingDebit: summary.cashInHand,
      closingCredit: 0,
    },
    {
      code: "1020",
      head: "Project Bank Accounts (Mother & Operating)",
      category: "Asset",
      openingBalance: 2_650_000,
      periodDebit: summary.totalIncome,
      periodCredit: summary.totalIncome - (summary.bankBalance - 2_650_000),
      closingDebit: summary.bankBalance,
      closingCredit: 0,
    },
    {
      code: "1030",
      head: "Mobile Financial Services (bKash / Nagad / Rocket)",
      category: "Asset",
      openingBalance: 240_000,
      periodDebit: 1_120_000,
      periodCredit: 1_120_000 - (summary.mfsBalance - 240_000),
      closingDebit: summary.mfsBalance,
      closingCredit: 0,
    },
    {
      code: "1040",
      head: "Cash-in-Transit (Pending Encashment Cheques)",
      category: "Asset",
      openingBalance: 120_000,
      periodDebit: summary.cashInTransit + 180_000,
      periodCredit: 300_000,
      closingDebit: summary.cashInTransit,
      closingCredit: 0,
    },
    {
      code: "1210",
      head: "Staff & Supplier Advances Receivable",
      category: "Asset",
      openingBalance: 290_000,
      periodDebit: summary.outstandingAdvances + 210_000,
      periodCredit: 500_000,
      closingDebit: staffAdvances,
      closingCredit: 0,
    },
    {
      code: "1510",
      head: "Clinic Medical & IT Equipment (Net)",
      category: "Asset",
      openingBalance: 1_450_000,
      periodDebit: 0,
      periodCredit: 0,
      closingDebit: fixedAssets,
      closingCredit: 0,
    },
    {
      code: "2010",
      head: "Bank Loan Facility (Working Capital Bridge)",
      category: "Liability",
      openingBalance: summary.bankLoanLiability,
      periodDebit: 250_000,
      periodCredit: 250_000,
      closingDebit: 0,
      closingCredit: summary.bankLoanLiability,
      note: "Liability — Excluded from Income",
    },
    {
      code: "2110",
      head: "Accounts Payable & Accrued TDS/VAT",
      category: "Liability",
      openingBalance: 215_000,
      periodDebit: 180_000,
      periodCredit: 350_000,
      closingDebit: 0,
      closingCredit: accountsPayable,
    },
    {
      code: "3010",
      head: "Restricted Project Fund Balance (Opening)",
      category: "Fund / Income",
      openingBalance: openingCapitalFund,
      periodDebit: 0,
      periodCredit: 0,
      closingDebit: 0,
      closingCredit: openingCapitalFund,
    },
    {
      code: "4010",
      head: "Foreign Grant Received (NGOAB Approved)",
      category: "Fund / Income",
      openingBalance: 0,
      periodDebit: 0,
      periodCredit: summary.foreignGrant,
      closingDebit: 0,
      closingCredit: summary.foreignGrant,
    },
    {
      code: "4020",
      head: "Local Donor & Partner Co-Funding",
      category: "Fund / Income",
      openingBalance: 0,
      periodDebit: 0,
      periodCredit: summary.localDonorIncome,
      closingDebit: 0,
      closingCredit: summary.localDonorIncome,
    },
    {
      code: "5010",
      head: "Program Salaries & Field Staff Payroll",
      category: "Expenditure",
      openingBalance: 0,
      periodDebit: summary.expenseBreakdown[0]?.amount ?? 0,
      periodCredit: 0,
      closingDebit: summary.expenseBreakdown[0]?.amount ?? 0,
      closingCredit: 0,
    },
    {
      code: "5020",
      head: "Direct Program Delivery, Medicines & Kits",
      category: "Expenditure",
      openingBalance: 0,
      periodDebit:
        summary.totalExpenditure - (summary.expenseBreakdown[0]?.amount ?? 0),
      periodCredit: 0,
      closingDebit:
        summary.totalExpenditure - (summary.expenseBreakdown[0]?.amount ?? 0),
      closingCredit: 0,
    },
  ];
}

export function getProjectLedgerRows(slug: string): LedgerRow[] {
  const prefix = getProjectSummary(slug).code;
  return [
    {
      id: "ld-1",
      date: "2026-12-01",
      voucherNo: `${prefix}-RV-2026-0118`,
      accountCode: "4010",
      accountHead: "Foreign Grant Received",
      center: "Head Office",
      narration: "Q4 Donor Grant Installment credited to FC account",
      debit: 0,
      credit: 3_500_000,
      runningBalance: 3_500_000,
    },
    {
      id: "ld-2",
      date: "2026-12-04",
      voucherNo: `${prefix}-PV-2026-0808`,
      accountCode: "5010",
      accountHead: "Program Salaries & Payroll",
      center: "All Centers",
      narration: "November field clinic medical & support staff salary batch",
      debit: 1_240_000,
      credit: 0,
      runningBalance: 1_240_000,
    },
    {
      id: "ld-3",
      date: "2026-12-06",
      voucherNo: `${prefix}-PV-2026-0814`,
      accountCode: "5020",
      accountHead: "Essential Medicines & Kits",
      center: "Center 01",
      narration: "Antibiotics, ORS & diagnostic strips bulk invoice #INV-9921",
      debit: 425_000,
      credit: 0,
      runningBalance: 425_000,
    },
    {
      id: "ld-4",
      date: "2026-12-08",
      voucherNo: `${prefix}-JV-2026-0192`,
      accountCode: "1210",
      accountHead: "Staff Advances Receivable",
      center: "Center 02",
      narration: "Settlement of mobile clinic field camp advance #ADV-311",
      debit: 0,
      credit: 145_000,
      runningBalance: 500_000,
    },
    {
      id: "ld-5",
      date: "2026-12-10",
      voucherNo: `${prefix}-PV-2026-0821`,
      accountCode: "2010",
      accountHead: "Bank Loan Facility (Liability)",
      center: "Head Office",
      narration: "Principal installment repayment to Sonali Bank (Non-expense)",
      debit: 150_000,
      credit: 0,
      runningBalance: 1_350_000,
    },
    {
      id: "ld-6",
      date: "2026-12-12",
      voucherNo: `${prefix}-PV-2026-0826`,
      accountCode: "5020",
      accountHead: "Field Center Operations",
      center: "Center 03",
      narration: "Center lease rental & clinical waste management fee",
      debit: 185_000,
      credit: 0,
      runningBalance: 610_000,
    },
  ];
}

export function getProjectVoucherRows(slug: string): VoucherRow[] {
  const prefix = getProjectSummary(slug).code;
  return [
    {
      id: "v-1",
      voucherNo: `${prefix}-PV-2026-0828`,
      date: "2026-12-13",
      type: "Payment",
      center: "Center 02",
      payee: "Field Health Volunteer Stipend Batch (18 Staff)",
      paymentMode: "bKash",
      chequeNo: "—",
      mfsTrxId: "BK8M7721PQ",
      amount: 186_000,
      voucherStatus: "Approved",
      instrumentStatus: "Cleared",
    },
    {
      id: "v-2",
      voucherNo: `${prefix}-PV-2026-0814`,
      date: "2026-12-06",
      type: "Payment",
      center: "Center 01",
      payee: "Square Pharmaceuticals Distributor",
      paymentMode: "Cheque",
      chequeNo: "DBBL-449108",
      mfsTrxId: "—",
      amount: 425_000,
      voucherStatus: "Approved",
      instrumentStatus: "Pending Encashment",
    },
    {
      id: "v-3",
      voucherNo: `${prefix}-PV-2026-0829`,
      date: "2026-12-13",
      type: "Payment",
      center: "Center 01",
      payee: "Bengal Medical Equipment Ltd.",
      paymentMode: "Cheque",
      chequeNo: "DBBL-449115",
      mfsTrxId: "—",
      amount: 290_000,
      voucherStatus: "Submitted",
      instrumentStatus: "Issued",
    },
    {
      id: "v-4",
      voucherNo: `${prefix}-PV-2026-0830`,
      date: "2026-12-14",
      type: "Payment",
      center: "Center 02",
      payee: "Beneficiary Maternal Nutrition Stipends",
      paymentMode: "Nagad",
      chequeNo: "—",
      mfsTrxId: "NG6630918K",
      amount: 94_500,
      voucherStatus: "Draft",
      instrumentStatus: "Unused",
    },
    {
      id: "v-5",
      voucherNo: `${prefix}-PV-2026-0802`,
      date: "2026-12-02",
      type: "Payment",
      center: "Head Office",
      payee: "Cancelled Cheque Leaf (Printing Error)",
      paymentMode: "Cheque",
      chequeNo: "DBBL-449101",
      mfsTrxId: "—",
      amount: 0,
      voucherStatus: "Approved",
      instrumentStatus: "Void",
    },
    {
      id: "v-6",
      voucherNo: `${prefix}-RV-2026-0118`,
      date: "2026-12-01",
      type: "Receipt",
      center: "Head Office",
      payee: "Donor Grant Tranche — Q4",
      paymentMode: "Cheque",
      chequeNo: "SWIFT-88291",
      mfsTrxId: "—",
      amount: 3_500_000,
      voucherStatus: "Approved",
      instrumentStatus: "Cleared",
    },
  ];
}

export function getProjectAdvanceRows(slug: string): AdvanceRow[] {
  const prefix = getProjectSummary(slug).code;
  return [
    {
      id: "adv-1",
      refNo: `${prefix}-ADV-2026-091`,
      date: "2026-12-02",
      staffOrVendor: "Dr. Ashraful Alam (Center Coordinator)",
      center: "Center 01",
      purpose: "3-Day Rural Immunization Camp Logistics",
      issuedAmount: 240_000,
      settledAmount: 145_000,
      balanceDue: 95_000,
      agingDays: 12,
      status: "Partial",
    },
    {
      id: "adv-2",
      refNo: `${prefix}-ADV-2026-087`,
      date: "2026-11-18",
      staffOrVendor: "Rafiqul Islam (Field Procurement Officer)",
      center: "Center 02",
      purpose: "Emergency Cold-Box & Ice Pack Purchase",
      issuedAmount: 185_000,
      settledAmount: 0,
      balanceDue: 185_000,
      agingDays: 26,
      status: "Overdue",
    },
    {
      id: "adv-3",
      refNo: `${prefix}-ADV-2026-095`,
      date: "2026-12-10",
      staffOrVendor: "Sadia Afrin (Community Trainer)",
      center: "Center 01",
      purpose: "Midwife Refresher Workshop Venue & Materials",
      issuedAmount: 120_000,
      settledAmount: 0,
      balanceDue: 120_000,
      agingDays: 4,
      status: "Unsettled",
    },
    {
      id: "adv-4",
      refNo: `${prefix}-ADV-2026-082`,
      date: "2026-11-10",
      staffOrVendor: "Delta Printing & Packaging",
      center: "Head Office",
      purpose: "Patient Health Cards & Awareness Leaflets",
      issuedAmount: 160_000,
      settledAmount: 160_000,
      balanceDue: 0,
      agingDays: 0,
      status: "Settled",
    },
  ];
}

export function getProjectLoanRows(slug: string): LoanRow[] {
  const summary = getProjectSummary(slug);
  const firstPrincipal = Math.round(summary.bankLoanLiability * 0.7);
  const secondPrincipal = summary.bankLoanLiability - firstPrincipal;

  return [
    {
      id: "ln-1",
      facilityNo: `${summary.code}-LN-2026-01`,
      lender: "Sonali Bank PLC — Working Capital Bridge",
      drawdownDate: "2026-08-15",
      principal: firstPrincipal + 300_000,
      repaid: 300_000,
      outstandingLiability: firstPrincipal,
      interestRate: "9.50% p.a.",
      nextInstallmentDate: "2027-01-15",
      classification: "Liability Only",
      status: "Active",
    },
    {
      id: "ln-2",
      facilityNo: `${summary.code}-LN-2026-02`,
      lender: "CIS Central Revolving Reserve (Inter-Fund Loan)",
      drawdownDate: "2026-10-05",
      principal: secondPrincipal + 150_000,
      repaid: 150_000,
      outstandingLiability: secondPrincipal,
      interestRate: "0.00% (Internal)",
      nextInstallmentDate: "2027-01-31",
      classification: "Liability Only",
      status: "In Progress",
    },
  ];
}

export function getProjectStaffPayrollRows(slug: string): StaffPayrollRow[] {
  const code = getProjectSummary(slug).code;
  return [
    {
      id: "st-1",
      staffId: `CIS-${code}-001`,
      name: "Dr. Ashraful Alam",
      designation: "Senior Medical Officer",
      center: "Center 01",
      basicSalary: 68_000,
      allowances: 22_000,
      deductions: 6_500,
      netPayable: 83_500,
      paymentChannel: "Bank Transfer",
      status: "Approved",
    },
    {
      id: "st-2",
      staffId: `CIS-${code}-002`,
      name: "Shamima Nasrin",
      designation: "Senior Staff Nurse",
      center: "Center 01",
      basicSalary: 38_000,
      allowances: 11_500,
      deductions: 2_800,
      netPayable: 46_700,
      paymentChannel: "Bank Transfer",
      status: "Approved",
    },
    {
      id: "st-3",
      staffId: `CIS-${code}-003`,
      name: "Mizanur Rahman",
      designation: "Lab Technologist",
      center: "Center 02",
      basicSalary: 32_000,
      allowances: 9_000,
      deductions: 2_100,
      netPayable: 38_900,
      paymentChannel: "bKash Payroll",
      status: "Pending Approval",
    },
    {
      id: "st-4",
      staffId: `CIS-${code}-004`,
      name: "Sadia Afrin",
      designation: "Community Health Mobilizer",
      center: "Center 02",
      basicSalary: 24_000,
      allowances: 6_500,
      deductions: 1_200,
      netPayable: 29_300,
      paymentChannel: "Nagad Payroll",
      status: "Draft",
    },
    {
      id: "st-5",
      staffId: `CIS-${code}-005`,
      name: "Jahangir Kabir",
      designation: "Field Center Admin & Storekeeper",
      center: "Center 01",
      basicSalary: 28_000,
      allowances: 7_500,
      deductions: 1_800,
      netPayable: 33_700,
      paymentChannel: "Bank Transfer",
      status: "Paid",
    },
  ];
}
