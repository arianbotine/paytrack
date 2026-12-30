import { Injectable } from '@nestjs/common';
import {
  AccountStatus,
  AppointmentSeriesBillingMode,
  Prisma,
  Receivable,
} from '../prisma-client';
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

const RECEIVABLE_APPOINTMENT_SERIES_SELECT = {
  id: true,
  weekdays: true,
  startTime: true,
  durationMinutes: true,
  startDate: true,
  endDate: true,
  plannedOccurrences: true,
  billingMode: true,
} as const;

const RECEIVABLE_RECURRENCE_SELECT = {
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
  appointmentSeriesId: true,
  appointmentSeries: { select: RECEIVABLE_APPOINTMENT_SERIES_SELECT },
} as const;

const RECEIVABLE_APPOINTMENT_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
} as const;

const RECEIVABLE_LIST_INCLUDE = {
  customer: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  recurrence: { select: RECEIVABLE_RECURRENCE_SELECT },
  appointment: { select: RECEIVABLE_APPOINTMENT_SELECT },
  appointmentSeries: { select: RECEIVABLE_APPOINTMENT_SERIES_SELECT },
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
  recurrence: { select: RECEIVABLE_RECURRENCE_SELECT },
  appointment: { select: RECEIVABLE_APPOINTMENT_SELECT },
  appointmentSeries: { select: RECEIVABLE_APPOINTMENT_SERIES_SELECT },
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
  appointment: { select: RECEIVABLE_APPOINTMENT_SELECT },
  appointmentSeries: { select: RECEIVABLE_APPOINTMENT_SERIES_SELECT },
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
  appointment: { select: RECEIVABLE_APPOINTMENT_SELECT },
  appointmentSeries: { select: RECEIVABLE_APPOINTMENT_SERIES_SELECT },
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
  appointmentId?: string | null;
  appointmentParticipantId?: string | null;
  appointmentSeriesId?: string | null;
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
    const { take, skip, sortBy, sortOrder } =
      resolveAccountPaginationAndSort(filters);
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

    const summary = buildAccountSummary(
      totalsAggregate._sum.amount,
      totalsAggregate._sum.receivedAmount,
      overdueInstallments.map(inst => ({
        accountId: inst.receivableId,
        amount: inst.amount,
        settledAmount: inst.receivedAmount,
      }))
    );

    return { data, total, summary };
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

    const pageIds = sortAndSliceIdsByNextDueDate(
      candidates,
      sortOrder,
      skip,
      take
    );
    if (pageIds.length === 0) return [];

    const rows = await db.receivable.findMany({
      where: { ...where, id: { in: pageIds } },
      include: RECEIVABLE_LIST_INCLUDE,
    });

    return orderRowsByIds(pageIds, rows);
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

  async findAppointmentForLink(
    appointmentId: string,
    organizationId: string,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    return db.appointment.findFirst({
      where: { id: appointmentId, organizationId },
      select: {
        id: true,
        customerId: true,
        status: true,
        receivables: {
          select: {
            id: true,
            customerId: true,
            appointmentParticipantId: true,
          },
        },
        participants: {
          select: {
            id: true,
            customerId: true,
            receivable: { select: { id: true } },
          },
        },
        series: {
          select: {
            id: true,
            billingMode: true,
          },
        },
      },
    });
  }

  async findAppointmentParticipantForLink(
    participantId: string,
    organizationId: string,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    return db.appointmentParticipant.findFirst({
      where: { id: participantId, organizationId },
      select: {
        id: true,
        appointmentId: true,
        customerId: true,
        receivable: { select: { id: true } },
        appointment: {
          select: {
            id: true,
            status: true,
            series: {
              select: {
                id: true,
                billingMode: true,
              },
            },
          },
        },
      },
    });
  }

  async findAppointmentSeriesForLink(
    seriesId: string,
    organizationId: string,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    return db.appointmentSeries.findFirst({
      where: { id: seriesId, organizationId },
      select: {
        id: true,
        customerId: true,
        billingMode: true,
        receivable: { select: { id: true } },
        accountRecurrence: { select: { id: true } },
      },
    });
  }

  async updateAppointmentSeriesBillingMode(
    seriesId: string,
    billingMode: AppointmentSeriesBillingMode,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    return db.appointmentSeries.update({
      where: { id: seriesId },
      data: { billingMode },
    });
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
        appointmentId: data.appointmentId ?? null,
        appointmentParticipantId: data.appointmentParticipantId ?? null,
        appointmentSeriesId: data.appointmentSeriesId ?? null,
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
    const { trimmedSearch, commonWhere } =
      buildCommonAccountWhereParts(filters);

    return {
      organizationId,
      ...(filters?.customerId && { customerId: filters.customerId }),
      ...(trimmedSearch
        ? {
            OR: [
              {
                customer: {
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
      ...(commonWhere as Prisma.ReceivableWhereInput),
    };
  }
}
