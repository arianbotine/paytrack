import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, Receivable } from '../prisma-client';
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
import type { AccountSummary } from './payables.repository';

function toCents(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Math.round(Number(value) * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 10;

const RECEIVABLE_LIST_INCLUDE = {
  customer: { select: { id: true, name: true } },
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
      receivedAmount: true,
      dueDate: true,
      status: true,
      notes: true,
      receivable: {
        select: {
          id: true,
          customer: { select: { id: true, name: true } },
        },
      },
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.ReceivableInclude;

const RECEIVABLE_SINGLE_INCLUDE = {
  customer: { select: { id: true, name: true } },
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
      receivedAmount: true,
      dueDate: true,
      status: true,
      notes: true,
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.ReceivableInclude;

const RECEIVABLE_RELATIONS_INCLUDE = {
  customer: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.ReceivableInclude;

const RECEIVABLE_WITH_INSTALLMENT_TAGS_INCLUDE = {
  customer: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    orderBy: { installmentNumber: 'asc' as const },
    include: {
      tags: {
        include: {
          tag: { select: { id: true, name: true, color: true } },
        },
      },
    },
  },
} satisfies Prisma.ReceivableInclude;

export type ReceivableListItem = Prisma.ReceivableGetPayload<{
  include: typeof RECEIVABLE_LIST_INCLUDE;
}>;

export type ReceivableSingleDetail = Prisma.ReceivableGetPayload<{
  include: typeof RECEIVABLE_SINGLE_INCLUDE;
}>;

export type ReceivableWithRelations = Prisma.ReceivableGetPayload<{
  include: typeof RECEIVABLE_RELATIONS_INCLUDE;
}>;

export type ReceivableWithInstallmentTags = Prisma.ReceivableGetPayload<{
  include: typeof RECEIVABLE_WITH_INSTALLMENT_TAGS_INCLUDE;
}>;

export type ReceivableWithInstallments = Prisma.ReceivableGetPayload<{
  include: {
    installments: true;
  };
}>;

export type ReceivableWithInstallmentsAndAllocations =
  Prisma.ReceivableGetPayload<{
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

export interface ReceivableQueryFilters {
  customerId?: string;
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

export interface CreateReceivableData {
  organizationId: string;
  customerId: string;
  categoryId?: string | null;
  amount: Prisma.Decimal;
  notes?: string | null;
  totalInstallments?: number;
  status?: AccountStatus;
}

export interface UpdateReceivableData {
  customerId?: string;
  categoryId?: string | null;
  amount?: Prisma.Decimal;
  receivedAmount?: Prisma.Decimal;
  status?: AccountStatus;
  notes?: string | null;
  totalInstallments?: number;
}

@Injectable()
export class ReceivablesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(
    organizationId: string,
    filters?: ReceivableQueryFilters,
    tx?: TransactionContext
  ): Promise<{
    data: ReceivableListItem[];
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
        : db.receivable.findMany({
            where,
            include: RECEIVABLE_LIST_INCLUDE,
            orderBy: this.buildOrderBy(sortBy, sortOrder),
            skip,
            take,
          });

    const [data, total, totalsAggregate, overdueInstallments] =
      await Promise.all([
        dataPromise,
        db.receivable.count({ where }),
        db.receivable.aggregate({
          where,
          _sum: { amount: true, receivedAmount: true },
        }),
        db.receivableInstallment.findMany({
          where: {
            receivable: where,
            status: { not: AccountStatus.PAID },
            dueDate: { lt: todayUTC },
          },
          select: { receivableId: true, amount: true, receivedAmount: true },
        }),
      ]);

    const totalCents = toCents(totalsAggregate._sum.amount);
    const settledCents = toCents(totalsAggregate._sum.receivedAmount);
    const pendingCents = Math.max(0, totalCents - settledCents);

    let overdueCents = 0;
    const overdueReceivableIds = new Set<string>();
    for (const inst of overdueInstallments) {
      const remaining = Math.max(
        0,
        toCents(inst.amount) - toCents(inst.receivedAmount)
      );
      if (remaining > 0) {
        overdueCents += remaining;
        overdueReceivableIds.add(inst.receivableId);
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
        overdueCount: overdueReceivableIds.size,
      },
    };
  }

  private buildOrderBy(
    sortBy: AccountSortBy,
    sortOrder: AccountSortOrder
  ): Prisma.ReceivableOrderByWithRelationInput[] {
    switch (sortBy) {
      case AccountSortBy.AMOUNT:
        return [{ amount: sortOrder }, { createdAt: 'desc' }];
      case AccountSortBy.COUNTERPARTY:
        return [{ customer: { name: sortOrder } }, { createdAt: 'desc' }];
      case AccountSortBy.STATUS:
        return [{ status: sortOrder }, { createdAt: 'desc' }];
      case AccountSortBy.CREATED_AT:
      default:
        return [{ createdAt: sortOrder }];
    }
  }

  private async findPaginatedByNextDueDate(
    db: ReturnType<typeof resolveDbClient>,
    where: Prisma.ReceivableWhereInput,
    sortOrder: AccountSortOrder,
    skip: number,
    take: number
  ): Promise<ReceivableListItem[]> {
    const candidates = await db.receivable.findMany({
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

    const rows = await db.receivable.findMany({
      where: { ...where, id: { in: pageIds } },
      include: RECEIVABLE_LIST_INCLUDE,
    });

    const byId = new Map(rows.map(row => [row.id, row]));
    return pageIds
      .map(id => byId.get(id))
      .filter((row): row is ReceivableListItem => Boolean(row));
  }

  async findByIdForDetail(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableSingleDetail | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.findFirst({
      where: { id, organizationId },
      include: RECEIVABLE_SINGLE_INCLUDE,
    });
  }

  async findByIdWithRelations(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.findFirst({
      where: { id, organizationId },
      include: RECEIVABLE_RELATIONS_INCLUDE,
    });
  }

  async findByIdWithInstallmentTags(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableWithInstallmentTags | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.findFirst({
      where: { id, organizationId },
      include: RECEIVABLE_WITH_INSTALLMENT_TAGS_INCLUDE,
    });
  }

  async findByIdWithInstallments(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableWithInstallments | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.findFirst({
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
  ): Promise<ReceivableWithInstallmentsAndAllocations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.findFirst({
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
      Prisma.sql`SELECT "id" FROM "receivables" WHERE "id" = ${id} AND "organization_id" = ${organizationId} FOR UPDATE`
    );
  }

  async create(
    data: CreateReceivableData,
    tagIds?: string[],
    tx?: TransactionContext
  ): Promise<Receivable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.create({
      data: {
        organizationId: data.organizationId,
        customerId: data.customerId,
        categoryId: data.categoryId,
        amount: data.amount,
        notes: data.notes,
        totalInstallments: data.totalInstallments,
        status: data.status,
        ...(tagIds && tagIds.length > 0
          ? {
              tags: {
                create: tagIds.map(tagId => ({ tagId })),
              },
            }
          : {}),
      },
    });
  }

  async update(
    id: string,
    data: UpdateReceivableData,
    tx?: TransactionContext
  ): Promise<Receivable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.update({
      where: { id },
      data,
    });
  }

  async updateWithRelations(
    id: string,
    data: UpdateReceivableData,
    tagIds?: string[],
    tx?: TransactionContext
  ): Promise<ReceivableWithRelations> {
    const db = resolveDbClient(this.prisma, tx);
    const { customerId, categoryId, ...scalarData } = data;

    return db.receivable.update({
      where: { id },
      data: {
        ...scalarData,
        ...(customerId && { customer: { connect: { id: customerId } } }),
        ...(categoryId !== undefined && {
          category:
            categoryId && categoryId !== ''
              ? { connect: { id: categoryId } }
              : { disconnect: true },
        }),
        ...(tagIds && {
          tags: {
            deleteMany: {},
            create: tagIds.map(tagId => ({ tagId })),
          },
        }),
      },
      include: RECEIVABLE_RELATIONS_INCLUDE,
    });
  }

  async updateWithInstallments(
    id: string,
    data: UpdateReceivableData,
    tx?: TransactionContext
  ): Promise<ReceivableWithInstallments> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.update({
      where: { id },
      data,
      include: {
        installments: {
          orderBy: { installmentNumber: 'asc' },
        },
      },
    });
  }

  async delete(id: string, tx?: TransactionContext): Promise<Receivable> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.delete({ where: { id } });
  }

  async attachTags(
    receivableId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    if (tagIds.length === 0) {
      return;
    }

    const db = resolveDbClient(this.prisma, tx);
    await db.receivableTag.createMany({
      data: tagIds.map(tagId => ({ receivableId, tagId })),
    });
  }

  async replaceTags(
    receivableId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.receivableTag.deleteMany({ where: { receivableId } });

    if (tagIds.length > 0) {
      await db.receivableTag.createMany({
        data: tagIds.map(tagId => ({ receivableId, tagId })),
      });
    }
  }

  async countByCustomer(
    customerId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.count({ where: { customerId, organizationId } });
  }

  async countByCategory(
    categoryId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.count({ where: { categoryId, organizationId } });
  }

  async countByTag(
    tagId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivable.count({
      where: {
        organizationId,
        tags: { some: { tagId } },
      },
    });
  }

  private buildWhereClause(
    organizationId: string,
    filters?: ReceivableQueryFilters
  ): Prisma.ReceivableWhereInput {
    const installmentFilters: Prisma.ReceivableInstallmentWhereInput[] = [];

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

    let nextDueMonthFilter: Prisma.ReceivableWhereInput | undefined;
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
      ...(filters?.customerId && { customerId: filters.customerId }),
      ...(filters?.categoryId && { categoryId: filters.categoryId }),
      ...(filters?.status &&
        filters.status.length > 0 && { status: { in: filters.status } }),
      ...(trimmedSearch
        ? {
            OR: [
              { customer: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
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
