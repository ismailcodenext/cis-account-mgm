export interface WorkspaceSummary {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  donorName: string | null;
  centersCount: number;
  isGeneral: boolean;
  isActive: boolean;
  centerCount?: number;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  designation: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  role: {
    id: string;
    name: string;
    slug: string;
    isSystem: boolean;
    hasAllProjectsAccess: boolean;
  };
}

export interface AuthContext {
  sessionId: string;
  expiresAt: Date;
  user: SafeUser;
  permissions: string[];
  allowedWorkspaces: WorkspaceSummary[];
}

export interface ActionResult<T = undefined> {
  success: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: T;
}

export interface RequestInfo {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface SerializedUserRow {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  designation: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  roleId: string;
  roleName: string;
  roleSlug: string;
  roleHasAllProjectsAccess: boolean;
  projectIds: string[];
  projectCodes: string[];
  activeSessionsCount: number;
}

export interface SerializedRoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  hasAllProjectsAccess: boolean;
  usersCount: number;
  permissionKeys: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SerializedAuditLogRow {
  id: string;
  userId: string | null;
  actorName: string;
  actorEmail: string | null;
  projectId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export type NotificationCategory =
  | "TREASURY"
  | "APPROVAL"
  | "SECURITY"
  | "ADMIN"
  | "SYSTEM";

export type NotificationSeverity = "INFO" | "SUCCESS" | "WARNING" | "CRITICAL";

export interface SerializedNotificationRow {
  id: string;
  projectId: string | null;
  projectCode: string | null;
  title: string;
  message: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export type AccountCategoryType =
  | "ASSET"
  | "LIABILITY"
  | "INCOME"
  | "EXPENSE"
  | "EQUITY";

export type AccountSubTypeValue =
  | "CASH"
  | "BANK"
  | "MFS"
  | "CASH_IN_TRANSIT"
  | "ADVANCE_RECEIVABLE"
  | "BANK_LOAN"
  | "GRANT_INCOME"
  | "GENERAL_INCOME"
  | "PROJECT_EXPENSE"
  | "ADMIN_EXPENSE"
  | "PAYROLL_EXPENSE"
  | "EQUITY_RESERVE"
  | "OTHER";

export type EntrySideType = "DEBIT" | "CREDIT";

export type TreasuryChannelType = "CASH" | "BANK" | "MFS";

export interface SerializedProjectRow {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  donorName: string | null;
  centersCount: number;
  isGeneral: boolean;
  isActive: boolean;
  registeredCentersCount: number;
  assignedUsersCount: number;
  accountHeadsCount: number;
  treasuryAccountsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedAccountHeadRow {
  id: string;
  projectId: string;
  code: string;
  name: string;
  category: AccountCategoryType;
  subType: AccountSubTypeValue;
  openingBalance: string;
  openingType: EntrySideType;
  isSystem: boolean;
  isActive: boolean;
  linkedTreasuryCount: number;
  voucherLinesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedTreasuryAccountRow {
  id: string;
  projectId: string;
  accountHeadId: string;
  accountHeadCode: string;
  accountHeadName: string;
  code: string;
  name: string;
  channel: TreasuryChannelType;
  institution: string | null;
  accountNumber: string | null;
  branchName: string | null;
  openingBalance: string;
  isActive: boolean;
  vouchersCount: number;
  createdAt: string;
  updatedAt: string;
}

export type VoucherModeType = "RV" | "PV" | "CV" | "JV";
export type PaymentChannelType = "CASH" | "BANK" | "MFS" | "NON_CASH";
export type VoucherStatusType =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "VOID";
export type ChequeStatusType =
  | "ISSUED"
  | "PENDING_ENCASHMENT"
  | "CLEARED"
  | "DISHONORED"
  | "CANCELLED";
export type MfsProviderType = "bKash" | "Nagad" | "Rocket";

export interface SerializedVoucherLineRow {
  id: string;
  accountHeadId: string;
  accountHeadCode: string;
  accountHeadName: string;
  accountCategory: AccountCategoryType;
  debit: string;
  credit: string;
  lineMemo: string | null;
}

export interface SerializedChequeRow {
  id: string;
  voucherId: string;
  treasuryAccountId: string;
  chequeNo: string;
  chequeDate: string; // YYYY-MM-DD (Asia/Dhaka)
  payeeName: string;
  bankName: string;
  amount: string;
  status: ChequeStatusType;
  clearedAt: string | null;
  remarks: string | null;
  daysPending: number;
  isOverdue3d: boolean;
}

export interface SerializedVoucherRow {
  id: string;
  voucherNo: string;
  projectId: string;
  voucherDate: string; // YYYY-MM-DD (Asia/Dhaka)
  mode: VoucherModeType;
  channel: PaymentChannelType;
  treasuryAccountId: string | null;
  treasuryAccountCode: string | null;
  treasuryAccountName: string | null;
  counterTreasuryAccountId: string | null;
  counterTreasuryAccountCode: string | null;
  counterTreasuryAccountName: string | null;
  totalAmount: string;
  payeeOrSource: string | null;
  narration: string;
  mfsProvider: string | null;
  mfsTrxId: string | null;
  status: VoucherStatusType;
  createdById: string;
  createdByName: string;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  lines: SerializedVoucherLineRow[];
  chequeRecord: SerializedChequeRow | null;
  createdAt: string;
  updatedAt: string;
}

export interface CashbookChannelTotals {
  cash: string;
  bank: string;
  mfs: string;
  total: string;
}

export interface CashbookSideRow {
  id: string;
  voucherId: string;
  voucherNo: string;
  date: string; // YYYY-MM-DD
  mode: VoucherModeType;
  side: "RECEIVE" | "PAYMENT";
  accountLabel: string;
  payeeOrSource: string | null;
  narration: string;
  channel: TreasuryChannelType;
  reference: string | null;
  cashAmount: string;
  bankAmount: string;
  mfsAmount: string;
  totalAmount: string;
}

export interface WorkspaceCashbookReport {
  fromYmd: string;
  toYmd: string;
  opening: CashbookChannelTotals;
  totalReceipts: CashbookChannelTotals;
  totalPayments: CashbookChannelTotals;
  closing: CashbookChannelTotals;
  receiveRows: CashbookSideRow[];
  paymentRows: CashbookSideRow[];
}

export interface LedgerEntryRow {
  id: string;
  voucherId: string;
  voucherNo: string;
  date: string; // YYYY-MM-DD
  mode: VoucherModeType;
  counterpartLabel: string;
  narration: string;
  lineMemo: string | null;
  debit: string;
  credit: string;
  runningBalance: string;
  balanceSide: EntrySideType;
}

export interface WorkspaceLedgerReport {
  fromYmd: string;
  toYmd: string;
  selectedHead: {
    id: string;
    code: string;
    name: string;
    category: AccountCategoryType;
    subType: AccountSubTypeValue;
    normalSide: EntrySideType;
  } | null;
  openingBalance: string;
  openingSide: EntrySideType;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  closingSide: EntrySideType;
  rows: LedgerEntryRow[];
}

export interface TrialBalanceEntryRow {
  slNo: number;
  accountHeadId: string;
  code: string;
  name: string;
  category: AccountCategoryType;
  subType: AccountSubTypeValue;
  openingDebit: string;
  openingCredit: string;
  periodDebit: string;
  periodCredit: string;
  closingDebit: string;
  closingCredit: string;
}

export interface WorkspaceTrialBalanceReport {
  fromYmd: string;
  toYmd: string;
  rows: TrialBalanceEntryRow[];
  totalOpeningDebit: string;
  totalOpeningCredit: string;
  totalPeriodDebit: string;
  totalPeriodCredit: string;
  totalClosingDebit: string;
  totalClosingCredit: string;
  openingBalanceDiff: string;
  isOpeningBalanced: boolean;
  isPeriodBalanced: boolean;
  isClosingBalanced: boolean;
}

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
  paymentMode: string;
  reference: string;
  approvedBy: string;
  amount: number;
  status: string;
}

export interface LiquidityChannel {
  id: string;
  group:
    | "Cash in Hand"
    | "Bank Accounts"
    | "Mobile Wallets (MFS)"
    | "Cash-in-Transit";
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

// ============================================================================
// Phase 2 (Batch 2C) — Advance, Loan & Staff/Payroll Serialized DTOs
// ============================================================================

export type AdvanceStatusType = "PENDING" | "PARTIAL" | "SETTLED";
export type LoanStatusType = "ACTIVE" | "PAID";
export type PayrollStatusType = "DRAFT" | "APPROVED" | "PAID";

export interface SerializedAdvanceAdjustmentRow {
  id: string;
  advanceId: string;
  adjustmentDate: string; // YYYY-MM-DD (Asia/Dhaka)
  amount: string;
  settlementMode: "EXPENSE_SETTLEMENT" | "CASH_REFUND";
  voucherId: string | null;
  voucherNo: string | null;
  voucherMode: VoucherModeType | null;
  remarks: string | null;
  createdAt: string;
}

export interface SerializedAdvanceRow {
  id: string;
  projectId: string;
  advanceDate: string; // YYYY-MM-DD (Asia/Dhaka)
  accountTitle: string;
  purpose: string;
  amount: string;
  adjustedAmount: string;
  balance: string;
  status: AdvanceStatusType;
  disbursementVoucherId: string | null;
  disbursementVoucherNo: string | null;
  createdByName: string;
  adjustments: SerializedAdvanceAdjustmentRow[];
  createdAt: string;
}

export interface SerializedLoanRepaymentRow {
  id: string;
  loanId: string;
  repaymentDate: string; // YYYY-MM-DD (Asia/Dhaka)
  principalPaid: string;
  interestPaid: string;
  totalPaid: string;
  voucherId: string | null;
  voucherNo: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface SerializedLoanRow {
  id: string;
  projectId: string;
  loanDate: string; // YYYY-MM-DD (Asia/Dhaka)
  lenderTitle: string;
  loanAccountNo: string | null;
  principalAmount: string;
  interestAmount: string;
  interestRate: string | null;
  monthlyInstallment: string;
  totalPaid: string;
  principalPaidTotal: string;
  interestPaidTotal: string;
  principalRemaining: string;
  outstanding: string;
  status: LoanStatusType;
  receiptVoucherId: string | null;
  receiptVoucherNo: string | null;
  createdByName: string;
  repayments: SerializedLoanRepaymentRow[];
  createdAt: string;
}

export interface SerializedStaffMemberRow {
  id: string;
  projectId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  phone: string | null;
  basicSalary: string;
  allowances: string;
  defaultDeduction: string;
  pfEnabled: boolean;
  pfRate: string;
  monthlyPfAmount: string;
  netSalary: string;
  paymentChannel: TreasuryChannelType;
  bankOrMfsAccount: string | null;
  joiningDate: string; // YYYY-MM-DD (Asia/Dhaka)
  isActive: boolean;
  payrollItemsCount: number;
  createdAt: string;
}

export interface SerializedPayrollItemRow {
  id: string;
  payrollRunId: string;
  staffId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  paymentChannel: TreasuryChannelType;
  bankOrMfsAccount: string | null;
  basicSalary: string;
  allowances: string;
  deductions: string;
  pfDeduction: string;
  netPayable: string;
  paymentRef: string | null;
}

export interface SerializedPayrollRunRow {
  id: string;
  projectId: string;
  payrollMonth: string; // YYYY-MM
  totalGross: string;
  totalDeductions: string;
  totalPf: string;
  totalNet: string;
  status: PayrollStatusType;
  voucherId: string | null;
  voucherNo: string | null;
  createdById: string;
  createdByName: string;
  approvedById: string | null;
  approvedByName: string | null;
  itemsCount: number;
  items: SerializedPayrollItemRow[];
  createdAt: string;
}

// ============================================================================
// Phase 2D — Provident Fund (Employee-Only PF) & CIS Central Summary DTOs
// ============================================================================

export type PfTransactionTypeValue = "CONTRIBUTION" | "WITHDRAWAL" | "ADJUSTMENT";

export interface SerializedPfMemberSummaryRow {
  staffId: string;
  projectId: string;
  projectSlug: string;
  projectLabel: string;
  isGeneral: boolean;
  employeeCode: string;
  fullName: string;
  designation: string;
  basicSalary: string;
  pfEnabled: boolean;
  pfRate: string;
  monthlyPfEstimate: string;
  isActive: boolean;
  totalContributed: string;
  totalWithdrawn: string;
  totalAdjustments: string;
  availableBalance: string;
  transactionsCount: number;
}

export interface SerializedPfTransactionRow {
  id: string;
  projectId: string;
  projectSlug: string;
  projectLabel: string;
  isGeneral: boolean;
  staffId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  txDate: string; // YYYY-MM-DD (Asia/Dhaka)
  type: PfTransactionTypeValue;
  amount: string;
  payrollMonth: string | null;
  voucherId: string | null;
  voucherNo: string | null;
  remarks: string | null;
  createdByName: string;
  createdAt: string;
}

export interface CisCentralDashboardSummary {
  centralActiveStaffCount: number;
  centralMonthlyBaselineNet: string;
  centralPaidPayrollTotal: string;
  centralDraftOrApprovedRuns: number;
  consolidatedPfBalance: string;
  centralPfBalance: string;
  projectsPfBalance: string;
  pfEnrolledStaffCount: number;
  activeProjectsCount: number;
  totalProjectCenters: number;
}
