import { Injectable } from '@nestjs/common';
import { AccountStatus, PayableInstallment, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

export type PayableInstallmentWithPayableOwnership =
  Prisma.PayableInstallmentGetPayload<{
    include: {
      payable: {
        select: {
          id: true;
          organizationId: true;
        };
      };
    };
  }>;

export type PayableInstallmentSummary = {
  id: string;
  installmentNumber: number;
  amount: Prisma.Decimal;
  organizationId: string;
};

export type PayableInstallmentBalanceSummary = {
  id: string;
  installmentNumber: number;
  amount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
};

export type PayableInstallmentUnpaidProjection = {
  payableId: string;
  dueDate: Date;
  amount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
};

export type PayableInstallmentDueAlert = Prisma.PayableInstallmentGetPayload<{
  include: {
    tags: { include: { tag: true } };
    payable: {
      select: {
        id: true;
        vendor: { select: { id: true; name: true } };
        category: { select: { name: true } };
        tags: { include: { tag: true } };
      };
    };
  };
}>;

export interface CreatePayableInstallmentData {
  payableId: string;
  organizationId: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: Prisma.Decimal;
  paidAmount?: Prisma.Decimal;
  dueDate: Date;
  status?: AccountStatus;
  notes?: string | null;
}

export interface UpdatePayableInstallmentData {
  installmentNumber?: number;
  totalInstallments?: number;
  amount?: Prisma.Decimal;
  paidAmount?: Prisma.Decimal;
  dueDate?: Date;
  status?: AccountStatus;
  notes?: string | null;
}

@Injectable()
export class PayableInstallmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    id: string,
    tx?: TransactionContext
  ): Promise<PayableInstallment | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findUnique({ where: { id } });
  }

  async findByIdWithPayableOwnership(
    id: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentWithPayableOwnership | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findUnique({
      where: { id },
      include: {
        payable: {
          select: {
            id: true,
            organizationId: true,
          },
        },
      },
    });
  }

  async findByIdForPayable(
    installmentId: string,
    payableId: string,
    organizationId?: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentSummary | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findFirst({
      where: {
        id: installmentId,
        payableId,
        ...(organizationId ? { organizationId } : {}),
      },
      select: {
        id: true,
        installmentNumber: true,
        amount: true,
        organizationId: true,
      },
    });
  }

  async findByIdsInOrganization(
    ids: string[],
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentBalanceSummary[]> {
    if (ids.length === 0) {
      return [];
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findMany({
      where: {
        id: { in: ids },
        payable: { organizationId },
      },
      select: {
        id: true,
        installmentNumber: true,
        amount: true,
        paidAmount: true,
      },
    });
  }

  async findByPayableId(
    payableId: string,
    options?: {
      organizationId?: string;
      orderBy?: 'installmentNumber' | 'dueDate';
    },
    tx?: TransactionContext
  ): Promise<PayableInstallment[]> {
    const db = resolveDbClient(this.prisma, tx);
    const orderBy =
      options?.orderBy === 'dueDate'
        ? { dueDate: 'asc' as const }
        : { installmentNumber: 'asc' as const };

    return db.payableInstallment.findMany({
      where: {
        payableId,
        ...(options?.organizationId
          ? { organizationId: options.organizationId }
          : {}),
      },
      orderBy,
    });
  }

  async findByPayableAndNumbers(
    payableId: string,
    installmentNumbers: number[],
    tx?: TransactionContext
  ): Promise<PayableInstallment[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findMany({
      where: {
        payableId,
        installmentNumber: { in: installmentNumbers },
      },
    });
  }

  async findUnpaidByPayableIds(
    payableIds: string[],
    tx?: TransactionContext
  ): Promise<PayableInstallmentUnpaidProjection[]> {
    if (payableIds.length === 0) {
      return [];
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findMany({
      where: {
        payableId: { in: payableIds },
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
      },
      select: {
        payableId: true,
        dueDate: true,
        amount: true,
        paidAmount: true,
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async findFirstUnpaidByPayableId(
    payableId: string,
    tx?: TransactionContext
  ): Promise<Pick<
    PayableInstallment,
    'dueDate' | 'amount' | 'paidAmount'
  > | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findFirst({
      where: {
        payableId,
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
      },
      orderBy: { dueDate: 'asc' },
      select: {
        dueDate: true,
        amount: true,
        paidAmount: true,
      },
    });
  }

  async findDueAlerts(
    organizationId: string,
    dueDateRange: { gte?: Date; lte: Date },
    tx?: TransactionContext
  ): Promise<PayableInstallmentDueAlert[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.findMany({
      where: {
        organizationId,
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
        dueDate: dueDateRange,
      },
      include: {
        tags: { include: { tag: true } },
        payable: {
          select: {
            id: true,
            vendor: { select: { id: true, name: true } },
            category: { select: { name: true } },
            tags: { include: { tag: true } },
          },
        },
      },
    });
  }

  async countEligibleFutureWithoutReminderByPayableIds(
    organizationId: string,
    userId: string,
    payableIds: string[],
    minDueDate: Date,
    tx?: TransactionContext
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (payableIds.length === 0) return counts;

    const db = resolveDbClient(this.prisma, tx);
    const rows = await db.payableInstallment.groupBy({
      by: ['payableId'],
      where: {
        organizationId,
        payableId: { in: payableIds },
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
        dueDate: { gte: minDueDate },
        calendarReminderEvents: {
          none: {
            organizationId,
            userId,
          },
        },
      },
      _count: {
        _all: true,
      },
    });

    for (const row of rows) {
      counts.set(row.payableId, row._count._all);
    }

    return counts;
  }

  async createMany(
    data: CreatePayableInstallmentData[],
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.createMany({ data });
  }

  async update(
    id: string,
    data: UpdatePayableInstallmentData,
    tx?: TransactionContext
  ): Promise<PayableInstallment> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.update({
      where: { id },
      data,
    });
  }

  async updateTotalInstallmentsByPayable(
    payableId: string,
    totalInstallments: number,
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.updateMany({
      where: { payableId },
      data: { totalInstallments },
    });
  }

  async delete(
    id: string,
    tx?: TransactionContext
  ): Promise<PayableInstallment> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.delete({ where: { id } });
  }

  async deleteByPayableId(
    payableId: string,
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallment.deleteMany({ where: { payableId } });
  }

  async replaceTags(
    installmentId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.payableInstallmentTag.deleteMany({
      where: { payableInstallmentId: installmentId },
    });

    if (tagIds.length > 0) {
      await db.payableInstallmentTag.createMany({
        data: tagIds.map(tagId => ({
          payableInstallmentId: installmentId,
          tagId,
        })),
      });
    }
  }
}
