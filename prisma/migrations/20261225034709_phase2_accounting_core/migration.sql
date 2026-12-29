-- DropForeignKey
ALTER TABLE `centers` DROP FOREIGN KEY `centers_projectId_fkey`;

-- AlterTable
ALTER TABLE `projects` ADD COLUMN `centersCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `donorName` VARCHAR(160) NULL,
    MODIFY `description` VARCHAR(500) NULL;

-- AlterTable
ALTER TABLE `roles` MODIFY `description` VARCHAR(500) NULL;

-- CreateTable
CREATE TABLE `account_heads` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `category` ENUM('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY') NOT NULL,
    `subType` ENUM('CASH', 'BANK', 'MFS', 'CASH_IN_TRANSIT', 'ADVANCE_RECEIVABLE', 'BANK_LOAN', 'GRANT_INCOME', 'GENERAL_INCOME', 'PROJECT_EXPENSE', 'ADMIN_EXPENSE', 'PAYROLL_EXPENSE', 'EQUITY_RESERVE', 'OTHER') NOT NULL DEFAULT 'OTHER',
    `openingBalance` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `openingType` ENUM('DEBIT', 'CREDIT') NOT NULL DEFAULT 'DEBIT',
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `account_heads_projectId_category_isActive_idx`(`projectId`, `category`, `isActive`),
    UNIQUE INDEX `account_heads_projectId_code_key`(`projectId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `treasury_accounts` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `accountHeadId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(140) NOT NULL,
    `channel` ENUM('CASH', 'BANK', 'MFS', 'NON_CASH') NOT NULL,
    `institution` VARCHAR(120) NULL,
    `accountNumber` VARCHAR(64) NULL,
    `branchName` VARCHAR(120) NULL,
    `openingBalance` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `treasury_accounts_projectId_channel_isActive_idx`(`projectId`, `channel`, `isActive`),
    INDEX `treasury_accounts_accountHeadId_idx`(`accountHeadId`),
    UNIQUE INDEX `treasury_accounts_projectId_code_key`(`projectId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vouchers` (
    `id` VARCHAR(191) NOT NULL,
    `voucherNo` VARCHAR(48) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `voucherDate` DATETIME(3) NOT NULL,
    `mode` ENUM('RV', 'PV', 'CV', 'JV') NOT NULL,
    `channel` ENUM('CASH', 'BANK', 'MFS', 'NON_CASH') NOT NULL,
    `treasuryAccountId` VARCHAR(191) NULL,
    `counterTreasuryAccountId` VARCHAR(191) NULL,
    `totalAmount` DECIMAL(15, 2) NOT NULL,
    `payeeOrSource` VARCHAR(160) NULL,
    `narration` VARCHAR(500) NOT NULL,
    `mfsProvider` VARCHAR(32) NULL,
    `mfsTrxId` VARCHAR(64) NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'VOID') NOT NULL DEFAULT 'DRAFT',
    `createdById` VARCHAR(191) NOT NULL,
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `rejectedReason` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vouchers_voucherNo_key`(`voucherNo`),
    INDEX `vouchers_projectId_status_voucherDate_idx`(`projectId`, `status`, `voucherDate`),
    INDEX `vouchers_mode_status_idx`(`mode`, `status`),
    INDEX `vouchers_treasuryAccountId_idx`(`treasuryAccountId`),
    INDEX `vouchers_counterTreasuryAccountId_idx`(`counterTreasuryAccountId`),
    INDEX `vouchers_createdById_idx`(`createdById`),
    INDEX `vouchers_approvedById_idx`(`approvedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `voucher_lines` (
    `id` VARCHAR(191) NOT NULL,
    `voucherId` VARCHAR(191) NOT NULL,
    `accountHeadId` VARCHAR(191) NOT NULL,
    `debit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `credit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `lineMemo` VARCHAR(255) NULL,

    INDEX `voucher_lines_voucherId_idx`(`voucherId`),
    INDEX `voucher_lines_accountHeadId_idx`(`accountHeadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cheque_records` (
    `id` VARCHAR(191) NOT NULL,
    `voucherId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `treasuryAccountId` VARCHAR(191) NOT NULL,
    `chequeNo` VARCHAR(64) NOT NULL,
    `chequeDate` DATETIME(3) NOT NULL,
    `payeeName` VARCHAR(160) NOT NULL,
    `bankName` VARCHAR(120) NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `status` ENUM('ISSUED', 'PENDING_ENCASHMENT', 'CLEARED', 'DISHONORED', 'CANCELLED') NOT NULL DEFAULT 'ISSUED',
    `clearedAt` DATETIME(3) NULL,
    `remarks` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cheque_records_voucherId_key`(`voucherId`),
    INDEX `cheque_records_projectId_status_chequeDate_idx`(`projectId`, `status`, `chequeDate`),
    INDEX `cheque_records_treasuryAccountId_idx`(`treasuryAccountId`),
    INDEX `cheque_records_chequeNo_idx`(`chequeNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `advance_records` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `advanceDate` DATETIME(3) NOT NULL,
    `accountTitle` VARCHAR(160) NOT NULL,
    `purpose` VARCHAR(300) NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `adjustedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `status` ENUM('PENDING', 'PARTIAL', 'SETTLED') NOT NULL DEFAULT 'PENDING',
    `disbursementVoucherId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `advance_records_projectId_status_advanceDate_idx`(`projectId`, `status`, `advanceDate`),
    INDEX `advance_records_disbursementVoucherId_idx`(`disbursementVoucherId`),
    INDEX `advance_records_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `advance_adjustments` (
    `id` VARCHAR(191) NOT NULL,
    `advanceId` VARCHAR(191) NOT NULL,
    `adjustmentDate` DATETIME(3) NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `voucherId` VARCHAR(191) NULL,
    `remarks` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `advance_adjustments_advanceId_idx`(`advanceId`),
    INDEX `advance_adjustments_voucherId_idx`(`voucherId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `loan_records` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `loanDate` DATETIME(3) NOT NULL,
    `lenderTitle` VARCHAR(160) NOT NULL,
    `loanAccountNo` VARCHAR(64) NULL,
    `principalAmount` DECIMAL(15, 2) NOT NULL,
    `interestAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `interestRate` DECIMAL(5, 2) NULL,
    `monthlyInstallment` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalPaid` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'PAID') NOT NULL DEFAULT 'ACTIVE',
    `receiptVoucherId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `loan_records_projectId_status_loanDate_idx`(`projectId`, `status`, `loanDate`),
    INDEX `loan_records_receiptVoucherId_idx`(`receiptVoucherId`),
    INDEX `loan_records_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `loan_repayments` (
    `id` VARCHAR(191) NOT NULL,
    `loanId` VARCHAR(191) NOT NULL,
    `repaymentDate` DATETIME(3) NOT NULL,
    `principalPaid` DECIMAL(15, 2) NOT NULL,
    `interestPaid` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalPaid` DECIMAL(15, 2) NOT NULL,
    `voucherId` VARCHAR(191) NULL,
    `remarks` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `loan_repayments_loanId_idx`(`loanId`),
    INDEX `loan_repayments_voucherId_idx`(`voucherId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `staff_members` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `employeeCode` VARCHAR(32) NOT NULL,
    `fullName` VARCHAR(140) NOT NULL,
    `designation` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(32) NULL,
    `basicSalary` DECIMAL(15, 2) NOT NULL,
    `allowances` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `defaultDeduction` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `paymentChannel` ENUM('CASH', 'BANK', 'MFS', 'NON_CASH') NOT NULL DEFAULT 'BANK',
    `bankOrMfsAccount` VARCHAR(80) NULL,
    `joiningDate` DATETIME(3) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `staff_members_employeeCode_key`(`employeeCode`),
    INDEX `staff_members_projectId_isActive_idx`(`projectId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_runs` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `payrollMonth` VARCHAR(7) NOT NULL,
    `totalGross` DECIMAL(15, 2) NOT NULL,
    `totalDeductions` DECIMAL(15, 2) NOT NULL,
    `totalNet` DECIMAL(15, 2) NOT NULL,
    `status` ENUM('DRAFT', 'APPROVED', 'PAID') NOT NULL DEFAULT 'DRAFT',
    `voucherId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `approvedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `payroll_runs_projectId_status_idx`(`projectId`, `status`),
    INDEX `payroll_runs_voucherId_idx`(`voucherId`),
    INDEX `payroll_runs_createdById_idx`(`createdById`),
    INDEX `payroll_runs_approvedById_idx`(`approvedById`),
    UNIQUE INDEX `payroll_runs_projectId_payrollMonth_key`(`projectId`, `payrollMonth`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_items` (
    `id` VARCHAR(191) NOT NULL,
    `payrollRunId` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NOT NULL,
    `basicSalary` DECIMAL(15, 2) NOT NULL,
    `allowances` DECIMAL(15, 2) NOT NULL,
    `deductions` DECIMAL(15, 2) NOT NULL,
    `netPayable` DECIMAL(15, 2) NOT NULL,
    `paymentRef` VARCHAR(80) NULL,

    INDEX `payroll_items_payrollRunId_idx`(`payrollRunId`),
    INDEX `payroll_items_staffId_idx`(`staffId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `audit_logs_projectId_createdAt_idx` ON `audit_logs`(`projectId`, `createdAt`);

-- AddForeignKey
ALTER TABLE `centers` ADD CONSTRAINT `centers_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account_heads` ADD CONSTRAINT `account_heads_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `treasury_accounts` ADD CONSTRAINT `treasury_accounts_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `treasury_accounts` ADD CONSTRAINT `treasury_accounts_accountHeadId_fkey` FOREIGN KEY (`accountHeadId`) REFERENCES `account_heads`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vouchers` ADD CONSTRAINT `vouchers_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vouchers` ADD CONSTRAINT `vouchers_treasuryAccountId_fkey` FOREIGN KEY (`treasuryAccountId`) REFERENCES `treasury_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vouchers` ADD CONSTRAINT `vouchers_counterTreasuryAccountId_fkey` FOREIGN KEY (`counterTreasuryAccountId`) REFERENCES `treasury_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vouchers` ADD CONSTRAINT `vouchers_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vouchers` ADD CONSTRAINT `vouchers_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `voucher_lines` ADD CONSTRAINT `voucher_lines_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `voucher_lines` ADD CONSTRAINT `voucher_lines_accountHeadId_fkey` FOREIGN KEY (`accountHeadId`) REFERENCES `account_heads`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cheque_records` ADD CONSTRAINT `cheque_records_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cheque_records` ADD CONSTRAINT `cheque_records_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cheque_records` ADD CONSTRAINT `cheque_records_treasuryAccountId_fkey` FOREIGN KEY (`treasuryAccountId`) REFERENCES `treasury_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_records` ADD CONSTRAINT `advance_records_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_records` ADD CONSTRAINT `advance_records_disbursementVoucherId_fkey` FOREIGN KEY (`disbursementVoucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_records` ADD CONSTRAINT `advance_records_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_adjustments` ADD CONSTRAINT `advance_adjustments_advanceId_fkey` FOREIGN KEY (`advanceId`) REFERENCES `advance_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `advance_adjustments` ADD CONSTRAINT `advance_adjustments_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_records` ADD CONSTRAINT `loan_records_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_records` ADD CONSTRAINT `loan_records_receiptVoucherId_fkey` FOREIGN KEY (`receiptVoucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_records` ADD CONSTRAINT `loan_records_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_loanId_fkey` FOREIGN KEY (`loanId`) REFERENCES `loan_records`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff_members` ADD CONSTRAINT `staff_members_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_items` ADD CONSTRAINT `payroll_items_payrollRunId_fkey` FOREIGN KEY (`payrollRunId`) REFERENCES `payroll_runs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_items` ADD CONSTRAINT `payroll_items_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
