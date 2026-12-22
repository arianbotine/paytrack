import { AccountStatus, Prisma } from '../prisma-client';
import { parseDateOnly } from '../../../shared/utils/date.utils';
import {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/dto/account.dto';

export interface AccountSummary {
  totalAmount: number;
  settledAmount: number;
  pendingAmount: number;
  overdueAmount: number;
  overdueCount: number;
}

export interface CommonAccountQueryFilters {
  categoryId?: string;
  status?: AccountStatus[];
  tagIds?: string[];
  installmentTagIds?: string[];
  installmentDueDateFrom?: string;
  installmentDueDateTo?: string;
  nextDueMonth?: string;
  search?: string;
  sortBy?: AccountSortBy;
  sortOrder?: AccountSortOrder;
  skip?: number;
  take?: number;
}

export interface NextDueDateCandidate {
  id: string;
  createdAt: Date;
  installments: Array<{ dueDate: Date }>;
}

export interface OverdueInstallmentEntry {
  accountId: string;
  amount: Prisma.Decimal | number | null | undefined;
  settledAmount: Prisma.Decimal | number | null | undefined;
}

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 10;

export function toCents(
  value: Prisma.Decimal | number | null | undefined
): number {
  if (value === null || value === undefined) return 0;
  return Math.round(Number(value) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function resolveAccountPaginationAndSort(
  filters?: CommonAccountQueryFilters
) {
  const take = filters?.take
    ? Math.min(filters.take, MAX_PAGE_SIZE)
    : DEFAULT_PAGE_SIZE;
  const skip = filters?.skip || 0;
  const sortBy = filters?.sortBy ?? AccountSortBy.CREATED_AT;
  const sortOrder =
    filters?.sortOrder ??
    (sortBy === AccountSortBy.NEXT_DUE_DATE
      ? AccountSortOrder.ASC
      : AccountSortOrder.DESC);

  return { take, skip, sortBy, sortOrder };
}

/**
 * Calcula o resumo financeiro em centavos inteiros para preservar precisão
 * frente ao contrato `Decimal(15,2)`.
 */
export function buildAccountSummary(
  totalAmount: Prisma.Decimal | number | null | undefined,
  settledAmount: Prisma.Decimal | number | null | undefined,
  overdueItems: readonly OverdueInstallmentEntry[]
): AccountSummary {
  const totalCents = toCents(totalAmount);
  const settledCents = toCents(settledAmount);
  const pendingCents = Math.max(0, totalCents - settledCents);

  let overdueCents = 0;
  const overdueAccountIds = new Set<string>();
  for (const item of overdueItems) {
    const remaining = Math.max(
      0,
      toCents(item.amount) - toCents(item.settledAmount)
    );
    if (remaining > 0) {
      overdueCents += remaining;
      overdueAccountIds.add(item.accountId);
    }
  }

  return {
    totalAmount: fromCents(totalCents),
    settledAmount: fromCents(settledCents),
    pendingAmount: fromCents(pendingCents),
    overdueAmount: fromCents(overdueCents),
    overdueCount: overdueAccountIds.size,
  };
}

export function sortAndSliceIdsByNextDueDate(
  candidates: readonly NextDueDateCandidate[],
  sortOrder: AccountSortOrder,
  skip: number,
  take: number
): string[] {
  const direction = sortOrder === AccountSortOrder.DESC ? -1 : 1;
  const sorted = [...candidates].sort((a, b) => {
    const aDate = a.installments[0]?.dueDate?.getTime() ?? null;
    const bDate = b.installments[0]?.dueDate?.getTime() ?? null;
    if (aDate === null && bDate === null) {
      return b.createdAt.getTime() - a.createdAt.getTime();
    }
    if (aDate === null) return 1;
    if (bDate === null) return -1;
    if (aDate !== bDate) return (aDate - bDate) * direction;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return sorted.slice(skip, skip + take).map(item => item.id);
}

export function orderRowsByIds<T extends { id: string }>(
  pageIds: readonly string[],
  rows: readonly T[]
): T[] {
  const byId = new Map(rows.map(row => [row.id, row]));
  return pageIds
    .map(id => byId.get(id))
    .filter((row): row is T => Boolean(row));
}

export function buildInstallmentWhereFilters(
  filters?: CommonAccountQueryFilters
) {
  const installmentFilters: Array<Record<string, unknown>> = [];

  if (filters?.installmentDueDateFrom || filters?.installmentDueDateTo) {
    installmentFilters.push({
      dueDate: {
        ...(filters.installmentDueDateFrom && {
          gte: parseDateOnly(filters.installmentDueDateFrom),
        }),
        ...(filters.installmentDueDateTo && {
          lte: parseDateOnly(filters.installmentDueDateTo),
        }),
      },
      status: { not: AccountStatus.PAID },
    });
  }

  if (filters?.installmentTagIds && filters.installmentTagIds.length > 0) {
    installmentFilters.push({
      tags: {
        some: {
          tag: {
            id: { in: filters.installmentTagIds },
          },
        },
      },
    });
  }

  return installmentFilters;
}

export function buildNextDueMonthFilter(nextDueMonth?: string) {
  if (!nextDueMonth) return undefined;

  const [year, month] = nextDueMonth.split('-').map(Number);
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 1);

  return {
    installments: {
      some: {
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
        dueDate: { gte: startDate, lt: endDate },
      },
      none: {
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
        dueDate: { lt: startDate },
      },
    },
  };
}

export function buildCommonAccountWhereParts(
  filters?: CommonAccountQueryFilters
) {
  const installmentFilters = buildInstallmentWhereFilters(filters);
  const nextDueMonthFilter = buildNextDueMonthFilter(filters?.nextDueMonth);
  const trimmedSearch = filters?.search?.trim();

  return {
    trimmedSearch,
    commonWhere: {
      ...(filters?.categoryId && { categoryId: filters.categoryId }),
      ...(filters?.status &&
        filters.status.length > 0 && { status: { in: filters.status } }),
      ...(filters?.tagIds && filters.tagIds.length > 0
        ? {
            tags: {
              some: {
                tagId: { in: filters.tagIds },
              },
            },
          }
        : {}),
      ...(installmentFilters.length > 0
        ? {
            installments: {
              some: {
                AND: installmentFilters,
              },
            },
          }
        : {}),
      ...nextDueMonthFilter,
    },
  };
}
