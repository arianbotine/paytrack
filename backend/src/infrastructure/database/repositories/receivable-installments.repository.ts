import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, ReceivableInstallment } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

export type ReceivableInstallmentBalanceSummary = {
  id: string;
  installmentNumber: number;
  amount: Prisma.Decimal;
  receivedAmount: Prisma.Decimal;
};

export type ReceivableInstallmentUnpaidProjection = {
  receivableId: string;
  dueDate: Date;
  amount: Prisma.Decimal;
  receivedAmount: Prisma.Decimal;
};

export type ReceivableInstallmentWithAllocations =
  Prisma.ReceivableInstallmentGetPayload<{
    include: {
      allocations: true;
    };
  }>;

export type ReceivableInstallmentDueAlert =
  Prisma.ReceivableInstallmentGetPayload<{
    include: {
      tags: { include: { tag: true } };
      receivable: {
        select: {
          id: true;
          customer: { select: { id: true; name: true } };
          category: { select: { name: true } };
          tags: { include: { tag: true } };
        };
      };
    };
  }>;

export interface CreateReceivableInstallmentData {
  receivableId: string;
  organizationId: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: Prisma.Decimal;
  receivedAmount?: Prisma.Decimal;
  dueDate: Date;
  status?: AccountStatus;
  notes?: string | null;
}

export interface UpdateReceivableInstallmentData {
  installmentNumber?: number;
  totalInstallments?: number;
  amount?: Prisma.Decimal;
  receivedAmount?: Prisma.Decimal;
  dueDate?: Date;
  status?: AccountStatus;
  notes?: string | null;
}

@Injectable()
export class ReceivableInstallmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    id: string,
    tx?: TransactionContext
  ): Promise<ReceivableInstallment | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findUnique({ where: { id } });
  }

  async findByIdsInOrganization(
    ids: string[],
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableInstallmentBalanceSummary[]> {
    if (ids.length === 0) {
      return [];
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findMany({
      where: {
        id: { in: ids },
        receivable: { organizationId },
      },
      select: {
        id: true,
        installmentNumber: true,
        amount: true,
        receivedAmount: true,
      },
    });
  }

  async findByReceivableId(
    receivableId: string,
    options?: { orderBy?: 'installmentNumber' | 'dueDate' },
    tx?: TransactionContext
  ): Promise<ReceivableInstallment[]> {
    const db = resolveDbClient(this.prisma, tx);
    const orderBy =
      options?.orderBy === 'dueDate'
        ? { dueDate: 'asc' as const }
        : { installmentNumber: 'asc' as const };

    return db.receivableInstallment.findMany({
      where: { receivableId },
      orderBy,
    });
  }

  async findByReceivableIdWithAllocations(
    receivableId: string,
    tx?: TransactionContext
  ): Promise<ReceivableInstallmentWithAllocations[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findMany({
      where: { receivableId },
      orderBy: { installmentNumber: 'asc' },
      include: {
        allocations: true,
      },
    });
  }

  async findByReceivableAndNumbers(
    receivableId: string,
    installmentNumbers: number[],
    tx?: TransactionContext
  ): Promise<ReceivableInstallment[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findMany({
      where: {
        receivableId,
        installmentNumber: { in: installmentNumbers },
      },
    });
  }

  async findUnpaidByReceivableIds(
    receivableIds: string[],
    tx?: TransactionContext
  ): Promise<ReceivableInstallmentUnpaidProjection[]> {
    if (receivableIds.length === 0) {
      return [];
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findMany({
      where: {
        receivableId: { in: receivableIds },
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
      },
      select: {
        receivableId: true,
        dueDate: true,
        amount: true,
        receivedAmount: true,
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async findFirstUnpaidByReceivableId(
    receivableId: string,
    tx?: TransactionContext
  ): Promise<Pick<
    ReceivableInstallment,
    'dueDate' | 'amount' | 'receivedAmount'
  > | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findFirst({
      where: {
        receivableId,
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
      },
      orderBy: { dueDate: 'asc' },
      select: {
        dueDate: true,
        amount: true,
        receivedAmount: true,
      },
    });
  }

  async findDueAlerts(
    organizationId: string,
    dueDateRange: { gte?: Date; lte: Date },
    tx?: TransactionContext
  ): Promise<ReceivableInstallmentDueAlert[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.findMany({
      where: {
        organizationId,
        status: { in: [AccountStatus.PENDING, AccountStatus.PARTIAL] },
        dueDate: dueDateRange,
      },
      include: {
        tags: { include: { tag: true } },
        receivable: {
          select: {
            id: true,
            customer: { select: { id: true, name: true } },
            category: { select: { name: true } },
            tags: { include: { tag: true } },
          },
        },
      },
    });
  }

  async countEligibleFutureWithoutReminderByReceivableIds(
    organizationId: string,
    userId: string,
    receivableIds: string[],
    minDueDate: Date,
    tx?: TransactionContext
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (receivableIds.length === 0) return counts;

    const db = resolveDbClient(this.prisma, tx);
    const rows = await db.receivableInstallment.groupBy({
      by: ['receivableId'],
      where: {
        organizationId,
        receivableId: { in: receivableIds },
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
      counts.set(row.receivableId, row._count._all);
    }

    return counts;
  }

  async createMany(
    data: CreateReceivableInstallmentData[],
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.createMany({ data });
  }

  async update(
    id: string,
    data: UpdateReceivableInstallmentData,
    tx?: TransactionContext
  ): Promise<ReceivableInstallment> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.update({
      where: { id },
      data,
    });
  }

  async updateTotalInstallmentsByReceivable(
    receivableId: string,
    totalInstallments: number,
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.updateMany({
      where: { receivableId },
      data: { totalInstallments },
    });
  }

  async delete(
    id: string,
    tx?: TransactionContext
  ): Promise<ReceivableInstallment> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.delete({ where: { id } });
  }

  async deleteByReceivableId(
    receivableId: string,
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.receivableInstallment.deleteMany({ where: { receivableId } });
  }

  async replaceTags(
    installmentId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.receivableInstallmentTag.deleteMany({
      where: { receivableInstallmentId: installmentId },
    });

    if (tagIds.length > 0) {
      await db.receivableInstallmentTag.createMany({
        data: tagIds.map(tagId => ({
          receivableInstallmentId: installmentId,
          tagId,
        })),
      });
    }
  }
}
