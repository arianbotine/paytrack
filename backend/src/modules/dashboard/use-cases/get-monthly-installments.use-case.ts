import { Injectable, Optional } from '@nestjs/common';
import { RecurrenceAccountType } from '../../../infrastructure/database/prisma-client';
import { RecurrenceMaterializationService } from '../../recurrences';
import { DateRangeCalculator } from '../domain';
import { DashboardRepository } from '../repositories';

export type MonthlyInstallmentType = 'PAYABLE' | 'RECEIVABLE';

export interface MonthlyInstallmentTag {
  id: string;
  name: string;
  color: string | null;
}

export interface MonthlyInstallmentItem {
  installmentId: string;
  accountId: string;
  accountType: MonthlyInstallmentType;
  counterpartyId: string;
  counterpartyName: string;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  daysUntilDue: number;
  status: 'PENDING' | 'PARTIAL';
  amount: number;
  settledAmount: number;
  pendingAmount: number;
  categoryName: string | null;
  categoryColor: string | null;
  tags: MonthlyInstallmentTag[];
}

export interface MonthlyInstallmentsResponse {
  type: MonthlyInstallmentType;
  totalPendingAmount: number;
  count: number;
  items: MonthlyInstallmentItem[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toMoneyNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100;
}

function calculateDaysUntilDue(dueDate: Date, todayUTC: Date): number {
  const dueUTC = Date.UTC(
    dueDate.getUTCFullYear(),
    dueDate.getUTCMonth(),
    dueDate.getUTCDate()
  );
  return Math.round((dueUTC - todayUTC.getTime()) / MS_PER_DAY);
}

function mergeUniqueTags(
  accountTags: Array<{ tag: MonthlyInstallmentTag }>,
  installmentTags: Array<{ tag: MonthlyInstallmentTag }>
): MonthlyInstallmentTag[] {
  const tagMap = new Map<string, MonthlyInstallmentTag>();

  for (const entry of [...accountTags, ...installmentTags]) {
    if (!tagMap.has(entry.tag.id)) {
      tagMap.set(entry.tag.id, {
        id: entry.tag.id,
        name: entry.tag.name,
        color: entry.tag.color ?? null,
      });
    }
  }

  return Array.from(tagMap.values());
}

/**
 * Use Case: Listar parcelas em aberto do mês vigente para drill-down do dashboard.
 */
@Injectable()
export class GetMonthlyInstallmentsUseCase {
  constructor(
    private readonly repository: DashboardRepository,
    private readonly dateRangeCalculator: DateRangeCalculator,
    @Optional()
    private readonly recurrenceMaterializationService?: RecurrenceMaterializationService
  ) {}

  async execute(
    organizationId: string,
    type: MonthlyInstallmentType
  ): Promise<MonthlyInstallmentsResponse> {
    if (this.recurrenceMaterializationService) {
      await this.recurrenceMaterializationService.ensureUpToDate(
        organizationId,
        {
          accountType:
            type === 'PAYABLE'
              ? RecurrenceAccountType.PAYABLE
              : RecurrenceAccountType.RECEIVABLE,
        }
      );
    }

    const todayUTC = this.dateRangeCalculator.getTodayUTC();
    const startOfCurrentMonth =
      this.dateRangeCalculator.getStartOfCurrentMonth();
    const endOfCurrentMonth = this.dateRangeCalculator.getEndOfCurrentMonth();

    const items =
      type === 'PAYABLE'
        ? await this.loadPayableItems(
            organizationId,
            startOfCurrentMonth,
            endOfCurrentMonth,
            todayUTC
          )
        : await this.loadReceivableItems(
            organizationId,
            startOfCurrentMonth,
            endOfCurrentMonth,
            todayUTC
          );

    const totalPendingCents = items.reduce(
      (acc, item) => acc + Math.round(item.pendingAmount * 100),
      0
    );

    return {
      type,
      totalPendingAmount: totalPendingCents / 100,
      count: items.length,
      items,
    };
  }

  private async loadPayableItems(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    todayUTC: Date
  ): Promise<MonthlyInstallmentItem[]> {
    const rows = await this.repository.getOpenPayableInstallmentsByPeriod(
      organizationId,
      startDate,
      endDate
    );

    return rows.map(row => {
      const amount = toMoneyNumber(row.amount);
      const settledAmount = toMoneyNumber(row.paidAmount);
      const pendingAmount = Math.max(
        0,
        Math.round((amount - settledAmount) * 100) / 100
      );

      return {
        installmentId: row.id,
        accountId: row.payable.id,
        accountType: 'PAYABLE',
        counterpartyId: row.payable.vendor.id,
        counterpartyName: row.payable.vendor.name,
        installmentNumber: row.installmentNumber,
        totalInstallments: row.totalInstallments,
        dueDate: row.dueDate.toISOString(),
        daysUntilDue: calculateDaysUntilDue(row.dueDate, todayUTC),
        status: row.status as 'PENDING' | 'PARTIAL',
        amount,
        settledAmount,
        pendingAmount,
        categoryName: row.payable.category?.name ?? null,
        categoryColor: row.payable.category?.color ?? null,
        tags: mergeUniqueTags(row.payable.tags, row.tags),
      };
    });
  }

  private async loadReceivableItems(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    todayUTC: Date
  ): Promise<MonthlyInstallmentItem[]> {
    const rows = await this.repository.getOpenReceivableInstallmentsByPeriod(
      organizationId,
      startDate,
      endDate
    );

    return rows.map(row => {
      const amount = toMoneyNumber(row.amount);
      const settledAmount = toMoneyNumber(row.receivedAmount);
      const pendingAmount = Math.max(
        0,
        Math.round((amount - settledAmount) * 100) / 100
      );

      return {
        installmentId: row.id,
        accountId: row.receivable.id,
        accountType: 'RECEIVABLE',
        counterpartyId: row.receivable.customer.id,
        counterpartyName: row.receivable.customer.name,
        installmentNumber: row.installmentNumber,
        totalInstallments: row.totalInstallments,
        dueDate: row.dueDate.toISOString(),
        daysUntilDue: calculateDaysUntilDue(row.dueDate, todayUTC),
        status: row.status as 'PENDING' | 'PARTIAL',
        amount,
        settledAmount,
        pendingAmount,
        categoryName: row.receivable.category?.name ?? null,
        categoryColor: row.receivable.category?.color ?? null,
        tags: mergeUniqueTags(row.receivable.tags, row.tags),
      };
    });
  }
}
