import { Injectable } from '@nestjs/common';
import { AccountStatus, Payable, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { getTodayWithoutTime } from '../../../shared/utils/date.utils';
import {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/dto/account.dto';
import {
  type AccountSummary,
  buildAccountSummary,
  buildCommonAccountWhereParts,
  orderRowsByIds,
  resolveAccountPaginationAndSort,
  sortAndSliceIdsByNextDueDate,
} from './account-repository.helpers';

export type { AccountSummary };

const PAYABLE_INSTALLMENT_BASE_SELECT = {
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
} as const;

const PAYABLE_RECURRENCE_SELECT = {
  id: true,
  frequency: true,
  endType: true,
  endMonth: true,
  endYear: true,
  maxOccurrences: true,
  anchorDay: true,
  startDueDate: true,
  status: true,
  cancelledAt: true,
  generatedCount: true,
  lastGeneratedDueDate: true,
  nextOccurrenceDate: true,
} as const;

const PAYABLE_LIST_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  recurrence: { select: PAYABLE_RECURRENCE_SELECT },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    select: {
      ...PAYABLE_INSTALLMENT_BASE_SELECT,
      payable: {
        select: {
          id: true,
          vendor: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { installmentNumber: 'asc' as const },
  },
} satisfies Prisma.PayableInclude;

const PAYABLE_SINGLE_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  recurrence: { select: PAYABLE_RECURRENCE_SELECT },
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  installments: {
    select: PAYABLE_INSTALLMENT_BASE_SELECT,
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
    const { take, skip, sortBy, sortOrder } =
      resolveAccountPaginationAndSort(filters);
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

    const summary = buildAccountSummary(
      totalsAggregate._sum.amount,
      totalsAggregate._sum.paidAmount,
      overdueInstallments.map(inst => ({
        accountId: inst.payableId,
        amount: inst.amount,
        settledAmount: inst.paidAmount,
      }))
    );

    return { data, total, summary };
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

    const pageIds = sortAndSliceIdsByNextDueDate(
      candidates,
      sortOrder,
      skip,
      take
    );
    if (pageIds.length === 0) return [];

    const rows = await db.payable.findMany({
      where: { ...where, id: { in: pageIds } },
      include: PAYABLE_LIST_INCLUDE,
    });

    return orderRowsByIds(pageIds, rows);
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
    const { trimmedSearch, commonWhere } =
      buildCommonAccountWhereParts(filters);

    return {
      organizationId,
      ...(filters?.vendorId && { vendorId: filters.vendorId }),
      ...(trimmedSearch
        ? {
            OR: [
              {
                vendor: {
                  name: { contains: trimmedSearch, mode: 'insensitive' },
                },
              },
              { notes: { contains: trimmedSearch, mode: 'insensitive' } },
              {
                category: {
                  name: { contains: trimmedSearch, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
      ...(commonWhere as Prisma.PayableWhereInput),
    };
  }
}
