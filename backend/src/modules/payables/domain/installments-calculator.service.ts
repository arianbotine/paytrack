import { Injectable } from '@nestjs/common';
import { AccountStatus } from '../../../infrastructure/database/prisma-client';
import {
  CreatePayableInstallmentData,
  CreateReceivableInstallmentData,
} from '../../../infrastructure/database';
import { generateInstallments } from '../../../shared/utils/account.utils';
import { PayableStatus } from './payable-status.enum';

@Injectable()
export class InstallmentsCalculator {
  generateInstallments(
    totalAmount: number,
    installmentCount: number,
    dueDates: string[],
    accountId: string,
    organizationId: string,
    accountType: 'payable'
  ): CreatePayableInstallmentData[];
  generateInstallments(
    totalAmount: number,
    installmentCount: number,
    dueDates: string[],
    accountId: string,
    organizationId: string,
    accountType: 'receivable'
  ): CreateReceivableInstallmentData[];
  generateInstallments(
    totalAmount: number,
    installmentCount: number,
    dueDates: string[],
    accountId: string,
    organizationId: string,
    accountType: 'payable' | 'receivable'
  ): CreatePayableInstallmentData[] | CreateReceivableInstallmentData[] {
    return generateInstallments(
      totalAmount,
      installmentCount,
      dueDates,
      accountId,
      organizationId,
      accountType
    ) as CreatePayableInstallmentData[] | CreateReceivableInstallmentData[];
  }

  calculateMonthlyDueDates(startDate: Date, installmentCount: number): Date[] {
    const dates: Date[] = [];
    for (let i = 0; i < installmentCount; i++) {
      const date = new Date(startDate);
      date.setUTCMonth(date.getUTCMonth() + i);
      dates.push(date);
    }
    return dates;
  }

  calculateStatus(
    totalAmount: number,
    paidAmount: number,
    threshold: number = 0.01
  ): AccountStatus {
    if (paidAmount >= totalAmount - threshold) {
      return PayableStatus.PAID;
    } else if (paidAmount > 0) {
      return PayableStatus.PARTIAL;
    }
    return PayableStatus.PENDING;
  }
}
