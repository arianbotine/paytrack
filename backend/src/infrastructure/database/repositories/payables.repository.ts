import { Injectable } from '@nestjs/common';
import { AccountStatus, Payable, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import {
  getTodayWithoutTime,
  parseDateOnly,
} from '../../../shared/utils/date.utils';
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

function toCents(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Math.round(Number(value) * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 10;

const PAYABLE_LIST_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    select: {
      id: true,
      installmentNumber: true,
      totalInstallments: true,
      amount: true,
      paidAmount: true,
      dueDate: true,
      status: true,
      notes: true,
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
      payable: {
        select: {
          id: true,
          vendor: { select: { id: true, name: true } },
        },
      },
      _count: { select: { lineItems: true } },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

const PAYABLE_SINGLE_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    select: {
      id: true,
      installmentNumber: true,
      totalInstallments: true,
      amount: true,
      paidAmount: true,
      dueDate: true,
      status: true,
      notes: true,
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
      _count: { select: { lineItems: true } },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

const PAYABLE_RELATIONS_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

const PAYABLE_FULL_INSTALLMENTS_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    include: {
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
      lineItems: {
        include: {
          tags: {
            include: {
              tag: { select: { id: true, name: true, color: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
      },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

const PAYABLE_COMPLETE_DETAILS_INCLUDE = {
  vendor: true,
  category: true,
  tags: { include: { tag: true } },
  installments: {
    include: {
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
      _count: { select: { lineItems: true } },
      lineItems: {
        include: {
          tags: {
            include: {
              tag: { select: { id: true, name: true, color: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
      },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

export type PayableListItem = Prisma.PayableGetPayload<{
  include: typeof PAYABLE_LIST_INCLUDE;
}>;

export type PayableSingleDetail = Prisma.PayableGetPayload<{
  include: typeof PAYABLE_SINGLE_INCLUDE;
}>;

export type PayableWithRelations = Prisma.PayableGetPayload<{
  include: typeof PAYABLE_RELATIONS_INCLUDE;
}>;

export type PayableWithFullInstallmentDetails = Prisma.PayableGetPayload<{
  include: typeof PAYABLE_FULL_INSTALLMENTS_INCLUDE;
}>;

export type PayableCompleteDetails = Prisma.PayableGetPayload<{
  include: typeof PAYABLE_COMPLETE_DETAILS_INCLUDE;
}>;

export type PayableWithInstallments = Prisma.PayableGetPayload<{
  include: {
    installments: true;
  };
}>;

export type PayableWithInstallmentsAndAllocations = Prisma.PayableGetPayload<{
  include: {
    installments: {
      include: {
        allocations: {
          include: {
            payment: true;
          };
        };
      };
    };
  };
}>;

export interface PayableQueryFilters {
  vendorId?: string;
  categoryId?: string;
  status?: AccountStatus[];
  tagIds?: string[];
  installmentDueDateFrom?: string;
  installmentDueDateTo?: string;
  installmentTagIds?: string[];
  nextDueMonth?: string;
  search?: string;
  sortBy?: AccountSortBy;
  sortOrder?: AccountSortOrder;
  skip?: number;
  take?: number;
}

export interface CreatePayableData {
  organizationId: string;
  vendorId: string;
  categoryId?: string | null;
  amount: Prisma.Decimal;
  notes?: string | null;
  totalInstallments?: number;
  status?: AccountStatus;
}

export interface UpdatePayableData {
  vendorId?: string;
  categoryId?: string | null;
  amount?: Prisma.Decimal;
  paidAmount?: Prisma.Decimal;
  status?: AccountStatus;
  notes?: string | null;
  totalInstallments?: number;
}

@Injectable()
export class PayablesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(
    organizationId: string,
    filters?: PayableQueryFilters,
    tx?: TransactionContext
  ): Promise<{
    data: PayableListItem[];
    total: number;
    summary: AccountSummary;
  }> {
    const db = resolveDbClient(this.prisma, tx);
    const where = this.buildWhereClause(organizationId, filters);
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
    const todayUTC = getTodayWithoutTime();

    const dataPromise =
      sortBy === AccountSortBy.NEXT_DUE_DATE
        ? this.findPaginatedByNextDueDate(db, where, sortOrder, skip, take)
        : db.payable.findMany({
            where,
            include: PAYABLE_LIST_INCLUDE,
            orderBy: this.buildOrderBy(sortBy, sortOrder),
            skip,
            take,
          });

    const [data, total, totalsAggregate, overdueInstallments] =
      await Promise.all([
        dataPromise,
        db.payable.count({ where }),
        db.payable.aggregate({
          where,
          _sum: { amount: true, paidAmount: true },
        }),
        db.payableInstallment.findMany({
          where: {
            payable: where,
            status: { not: AccountStatus.PAID },
            dueDate: { lt: todayUTC },
          },
          select: { payableId: true, amount: true, paidAmount: true },
        }),
      ]);

    const totalCents = toCents(totalsAggregate._sum.amount);
    const settledCents = toCents(totalsAggregate._sum.paidAmount);
    const pendingCents = Math.max(0, totalCents - settledCents);

    let overdueCents = 0;
    const overduePayableIds = new Set<string>();
    for (const inst of overdueInstallments) {
      const remaining = Math.max(
        0,
        toCents(inst.amount) - toCents(inst.paidAmount)
      );
      if (remaining > 0) {
        overdueCents += remaining;
        overduePayableIds.add(inst.payableId);
      }
    }

    return {
      data,
      total,
      summary: {
        totalAmount: fromCents(totalCents),
        settledAmount: fromCents(settledCents),
        pendingAmount: fromCents(pendingCents),
        overdueAmount: fromCents(overdueCents),
        overdueCount: overduePayableIds.size,
      },
    };
  }

  private buildOrderBy(
    sortBy: AccountSortBy,
    sortOrder: AccountSortOrder
  ): Prisma.PayableOrderByWithRelationInput[] {
    switch (sortBy) {
      case AccountSortBy.AMOUNT:
        return [{ amount: sortOrder }, { createdAt: 'desc' }];
      case AccountSortBy.COUNTERPARTY:
        return [{ vendor: { name: sortOrder } }, { createdAt: 'desc' }];
      case AccountSortBy.STATUS:
        return [{ status: sortOrder }, { createdAt: 'desc' }];
      case AccountSortBy.CREATED_AT:
      default:
        return [{ createdAt: sortOrder }];
    }
  }

  private async findPaginatedByNextDueDate(
    db: ReturnType<typeof resolveDbClient>,
    where: Prisma.PayableWhereInput,
    sortOrder: AccountSortOrder,
    skip: number,
    take: number
  ): Promise<PayableListItem[]> {
    const candidates = await db.payable.findMany({
      where,
      select: {
        id: true,
        createdAt: true,
        installments: {
          where: { status: { not: AccountStatus.PAID } },
          select: { dueDate: true },
          orderBy: { dueDate: 'asc' },
          take: 1,
        },
      },
    });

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

    const pageIds = sorted.slice(skip, skip + take).map(item => item.id);
    if (pageIds.length === 0) return [];

    const rows = await db.payable.findMany({
      where: { ...where, id: { in: pageIds } },
      include: PAYABLE_LIST_INCLUDE,
    });

    const byId = new Map(rows.map(row => [row.id, row]));
    return pageIds
      .map(id => byId.get(id))
      .filter((row): row is PayableListItem => Boolean(row));
  }

  async findByIdForDetail(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableSingleDetail | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: PAYABLE_SINGLE_INCLUDE,
    });
  }

  async findByIdWithRelations(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: PAYABLE_RELATIONS_INCLUDE,
    });
  }

  async findByIdWithFullInstallmentDetails(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableWithFullInstallmentDetails | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: PAYABLE_FULL_INSTALLMENTS_INCLUDE,
    });
  }

  async findByIdWithCompleteDetails(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableCompleteDetails | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: PAYABLE_COMPLETE_DETAILS_INCLUDE,
    });
  }

  async findByIdWithInstallments(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableWithInstallments | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: {
        installments: {
          orderBy: { installmentNumber: 'asc' },
        },
      },
    });
  }

  async findByIdWithInstallmentsAndAllocations(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableWithInstallmentsAndAllocations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.findFirst({
      where: { id, organizationId },
      include: {
        installments: {
          include: {
            allocations: {
              include: {
                payment: true,
              },
            },
          },
          orderBy: { installmentNumber: 'asc' },
        },
      },
    });
  }

  async lockForUpdate(
    id: string,
    organizationId: string,
    tx: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.$queryRaw(
      Prisma.sql`SELECT "id" FROM "payables" WHERE "id" = ${id} AND "organization_id" = ${organizationId} FOR UPDATE`
    );
  }

  async create(
    data: CreatePayableData,
    tx?: TransactionContext
  ): Promise<Payable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.create({ data });
  }

  async update(
    id: string,
    data: UpdatePayableData,
    tx?: TransactionContext
  ): Promise<Payable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.update({
      where: { id },
      data,
    });
  }

  async updateWithInstallments(
    id: string,
    data: UpdatePayableData,
    tx?: TransactionContext
  ): Promise<PayableWithInstallments> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.update({
      where: { id },
      data,
      include: {
        installments: {
          orderBy: { installmentNumber: 'asc' },
        },
      },
    });
  }

  async delete(id: string, tx?: TransactionContext): Promise<Payable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.delete({ where: { id } });
  }

  async attachTags(
    payableId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    if (tagIds.length === 0) {
      return;
    }

    const db = resolveDbClient(this.prisma, tx);
    await db.payableTag.createMany({
      data: tagIds.map(tagId => ({ payableId, tagId })),
    });
  }

  async replaceTags(
    payableId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.payableTag.deleteMany({ where: { payableId } });

    if (tagIds.length > 0) {
      await db.payableTag.createMany({
        data: tagIds.map(tagId => ({ payableId, tagId })),
      });
    }
  }

  async countByVendor(
    vendorId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.count({ where: { vendorId, organizationId } });
  }

  async countByCategory(
    categoryId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.count({ where: { categoryId, organizationId } });
  }

  async countByTag(
    tagId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payable.count({
      where: {
        organizationId,
        tags: { some: { tagId } },
      },
    });
  }

  private buildWhereClause(
    organizationId: string,
    filters?: PayableQueryFilters
  ): Prisma.PayableWhereInput {
    const installmentFilters: Prisma.PayableInstallmentWhereInput[] = [];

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

    let nextDueMonthFilter: Prisma.PayableWhereInput | undefined;
    if (filters?.nextDueMonth) {
      const [year, month] = filters.nextDueMonth.split('-').map(Number);
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 1);

      nextDueMonthFilter = {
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

    const trimmedSearch = filters?.search?.trim();

    return {
      organizationId,
      ...(filters?.vendorId && { vendorId: filters.vendorId }),
      ...(filters?.categoryId && { categoryId: filters.categoryId }),
      ...(filters?.status &&
        filters.status.length > 0 && { status: { in: filters.status } }),
      ...(trimmedSearch
        ? {
            OR: [
              { vendor: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
              { notes: { contains: trimmedSearch, mode: 'insensitive' } },
              { category: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
            ],
          }
        : {}),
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
    };
  }
}
