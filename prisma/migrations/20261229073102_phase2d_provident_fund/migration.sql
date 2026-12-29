-- AlterTable
ALTER TABLE `payroll_items` ADD COLUMN `pfDeduction` DECIMAL(15, 2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `payroll_runs` ADD COLUMN `totalPf` DECIMAL(15, 2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `staff_members` ADD COLUMN `pfEnabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `pfRate` DECIMAL(5, 2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `pf_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NOT NULL,
    `payrollRunId` VARCHAR(191) NULL,
    `voucherId` VARCHAR(191) NULL,
    `txDate` DATETIME(3) NOT NULL,
    `type` ENUM('CONTRIBUTION', 'WITHDRAWAL', 'ADJUSTMENT') NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `remarks` VARCHAR(255) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pf_transactions_projectId_txDate_idx`(`projectId`, `txDate`),
    INDEX `pf_transactions_staffId_txDate_idx`(`staffId`, `txDate`),
    INDEX `pf_transactions_payrollRunId_idx`(`payrollRunId`),
    INDEX `pf_transactions_voucherId_idx`(`voucherId`),
    INDEX `pf_transactions_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pf_transactions` ADD CONSTRAINT `pf_transactions_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pf_transactions` ADD CONSTRAINT `pf_transactions_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pf_transactions` ADD CONSTRAINT `pf_transactions_payrollRunId_fkey` FOREIGN KEY (`payrollRunId`) REFERENCES `payroll_runs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pf_transactions` ADD CONSTRAINT `pf_transactions_voucherId_fkey` FOREIGN KEY (`voucherId`) REFERENCES `vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pf_transactions` ADD CONSTRAINT `pf_transactions_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
