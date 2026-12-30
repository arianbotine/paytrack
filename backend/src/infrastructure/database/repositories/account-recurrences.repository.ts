import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  AccountRecurrence,
  AccountStatus,
  AppointmentSeriesBillingMode,
  Prisma,
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceStatus,
} from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

export interface CreateAccountRecurrenceData {
  organizationId: string;
  accountType: RecurrenceAccountType;
  vendorId?: string | null;
  customerId?: string | null;
  categoryId?: string | null;
  amount: number;
  notes?: string | null;
  frequency: RecurrenceFrequency;
  endType: RecurrenceEndType;
  endMonth?: number | null;
  endYear?: number | null;
  maxOccurrences?: number | null;
  anchorDay: number;
  startDueDate: Date;
  generatedCount: number;
  lastGeneratedDueDate: Date | null;
  nextOccurrenceDate: Date | null;
  appointmentSeriesId?: string | null;
  tagIds?: string[];
}

export interface MaterializeOccurrenceInput {
  recurrenceId: string;
  organizationId: string;
  accountType: RecurrenceAccountType;
  vendorId?: string | null;
  customerId?: string | null;
  categoryId?: string | null;
  amount: number | Prisma.Decimal;
  notes?: string | null;
  tagIds: string[];
  occurrenceIndex: number;
  dueDate: Date;
}

export interface RecurrenceSeriesStats {
  totalGeneratedCount: number;
  paidCount: number;
  pendingCount: number;
  futurePendingCount: number;
}

export interface RecurrenceOccurrenceForCalendar {
  accountId: string;
  installmentId: string;
  installmentNumber: number;
  totalInstallments: number;
  occurrenceIndex: number | null;
  amount: number;
  settledAmount: number;
  dueDate: Date;
  status: AccountStatus;
  notes: string | null;
  counterpartyName: string;
  categoryName: string | null;
}

const RECURRENCE_WITH_TAGS_INCLUDE = {
  tags: {
    select: { tagId: true },
  },
} satisfies Prisma.AccountRecurrenceInclude;

export type AccountRecurrenceWithTags = Prisma.AccountRecurrenceGetPayload<{
  include: typeof RECURRENCE_WITH_TAGS_INCLUDE;
}>;

@Injectable()
export class AccountRecurrencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: CreateAccountRecurrenceData,
    tx?: TransactionContext
  ): Promise<AccountRecurrenceWithTags> {
    const db = resolveDbClient(this.prisma, tx);
    return db.accountRecurrence.create({
      data: {
        organizationId: data.organizationId,
        accountType: data.accountType,
        vendorId: data.vendorId ?? null,
        customerId: data.customerId ?? null,
        categoryId: data.categoryId ?? null,
        amount: data.amount,
        notes: data.notes ?? null,
        frequency: data.frequency,
        endType: data.endType,
        endMonth: data.endMonth ?? null,
        endYear: data.endYear ?? null,
        maxOccurrences: data.maxOccurrences ?? null,
        anchorDay: data.anchorDay,
        startDueDate: data.startDueDate,
        status: RecurrenceStatus.ACTIVE,
        generatedCount: data.generatedCount,
        lastGeneratedDueDate: data.lastGeneratedDueDate,
        nextOccurrenceDate: data.nextOccurrenceDate,
        appointmentSeriesId: data.appointmentSeriesId ?? null,
        tags:
          data.tagIds && data.tagIds.length > 0
            ? {
                create: data.tagIds.map(tagId => ({ tagId })),
              }
            : undefined,
      },
      include: RECURRENCE_WITH_TAGS_INCLUDE,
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

  async findById(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<AccountRecurrenceWithTags | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.accountRecurrence.findFirst({
      where: { id, organizationId },
      include: RECURRENCE_WITH_TAGS_INCLUDE,
    });
  }

  async findDueIndefiniteSeries(
    organizationId: string,
    horizonDate: Date,
    accountType?: RecurrenceAccountType,
    tx?: TransactionContext
  ): Promise<AccountRecurrenceWithTags[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.accountRecurrence.findMany({
      where: {
        organizationId,
        status: RecurrenceStatus.ACTIVE,
        endType: RecurrenceEndType.INDEFINITE,
        ...(accountType ? { accountType } : {}),
        nextOccurrenceDate: {
          not: null,
          lte: horizonDate,
        },
      },
      include: RECURRENCE_WITH_TAGS_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Adquire lock exclusivo na linha da série dentro da transação ativa para
   * evitar geração concorrente duplicada em requisições simultâneas.
   */
  async lockSeriesRow(
    id: string,
    organizationId: string,
    tx: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.$queryRaw`
      SELECT id FROM account_recurrences
      WHERE id = ${id} AND organization_id = ${organizationId}
      FOR UPDATE
    `;
  }

  async createMaterializedOccurrence(
    input: MaterializeOccurrenceInput,
    tx?: TransactionContext
  ): Promise<boolean> {
    const db = resolveDbClient(this.prisma, tx);
    const amountValue = Number(input.amount);

    try {
      if (input.accountType === RecurrenceAccountType.PAYABLE) {
        if (!input.vendorId) return false;
        await db.payable.create({
          data: {
            organizationId: input.organizationId,
            vendorId: input.vendorId,
            categoryId: input.categoryId ?? null,
            amount: amountValue,
            notes: input.notes ?? null,
            totalInstallments: 1,
            recurrenceId: input.recurrenceId,
            recurrenceOccurrenceIndex: input.occurrenceIndex,
            tags:
              input.tagIds.length > 0
                ? { create: input.tagIds.map(tagId => ({ tagId })) }
                : undefined,
            installments: {
              create: [
                {
                  organizationId: input.organizationId,
                  installmentNumber: 1,
                  totalInstallments: 1,
                  amount: amountValue,
                  dueDate: input.dueDate,
                },
              ],
            },
          },
        });
        return true;
      }

      if (!input.customerId) return false;
      await db.receivable.create({
        data: {
          organizationId: input.organizationId,
          customerId: input.customerId,
          categoryId: input.categoryId ?? null,
          amount: amountValue,
          notes: input.notes ?? null,
          totalInstallments: 1,
          recurrenceId: input.recurrenceId,
          recurrenceOccurrenceIndex: input.occurrenceIndex,
          tags:
            input.tagIds.length > 0
              ? { create: input.tagIds.map(tagId => ({ tagId })) }
              : undefined,
          installments: {
            create: [
              {
                organizationId: input.organizationId,
                installmentNumber: 1,
                totalInstallments: 1,
                amount: amountValue,
                dueDate: input.dueDate,
              },
            ],
          },
        },
      });
      return true;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Materializa múltiplas ocorrências de parcela única em lote com UUIDs pré-gerados e
   * `skipDuplicates: true`, preservando idempotência sob concorrência e reduzindo
   * round-trips de `O(N)` para `O(1)` dentro da transação.
   */
  async createMaterializedOccurrencesBatch(
    inputs: MaterializeOccurrenceInput[],
    tx?: TransactionContext
  ): Promise<number> {
    if (inputs.length === 0) {
      return 0;
    }

    const db = resolveDbClient(this.prisma, tx);
    const first = inputs[0];
    const recurrenceId = first.recurrenceId;
    const organizationId = first.organizationId;

    if (first.accountType === RecurrenceAccountType.PAYABLE) {
      const validInputs = inputs.filter(input => Boolean(input.vendorId));
      if (validInputs.length === 0) {
        return 0;
      }

      const planned = validInputs.map(input => ({
        id: randomUUID(),
        input,
      }));

      const createdPayables = await db.payable.createMany({
        data: planned.map(({ id, input }) => ({
          id,
          organizationId: input.organizationId,
          vendorId: input.vendorId!,
          categoryId: input.categoryId ?? null,
          amount: Number(input.amount),
          notes: input.notes ?? null,
          totalInstallments: 1,
          recurrenceId: input.recurrenceId,
          recurrenceOccurrenceIndex: input.occurrenceIndex,
        })),
        skipDuplicates: true,
      });

      if (createdPayables.count === 0) {
        return 0;
      }

      let createdRows: Array<{ id: string; input: MaterializeOccurrenceInput }>;
      if (createdPayables.count === planned.length) {
        createdRows = planned;
      } else {
        const persisted = await db.payable.findMany({
          where: {
            organizationId,
            recurrenceId,
            id: { in: planned.map(p => p.id) },
          },
          select: { id: true },
        });
        const persistedIds = new Set(persisted.map(row => row.id));
        createdRows = planned.filter(row => persistedIds.has(row.id));
      }

      await db.payableInstallment.createMany({
        data: createdRows.map(({ id, input }) => ({
          organizationId: input.organizationId,
          payableId: id,
          installmentNumber: 1,
          totalInstallments: 1,
          amount: Number(input.amount),
          dueDate: input.dueDate,
        })),
        skipDuplicates: true,
      });

      const tagRows = createdRows.flatMap(({ id, input }) =>
        input.tagIds.map(tagId => ({ payableId: id, tagId }))
      );
      if (tagRows.length > 0) {
        await db.payableTag.createMany({
          data: tagRows,
          skipDuplicates: true,
        });
      }

      return createdPayables.count;
    }

    const validInputs = inputs.filter(input => Boolean(input.customerId));
    if (validInputs.length === 0) {
      return 0;
    }

    const planned = validInputs.map(input => ({
      id: randomUUID(),
      input,
    }));

    const createdReceivables = await db.receivable.createMany({
      data: planned.map(({ id, input }) => ({
        id,
        organizationId: input.organizationId,
        customerId: input.customerId!,
        categoryId: input.categoryId ?? null,
        amount: Number(input.amount),
        notes: input.notes ?? null,
        totalInstallments: 1,
        recurrenceId: input.recurrenceId,
        recurrenceOccurrenceIndex: input.occurrenceIndex,
      })),
      skipDuplicates: true,
    });

    if (createdReceivables.count === 0) {
      return 0;
    }

    let createdRows: Array<{ id: string; input: MaterializeOccurrenceInput }>;
    if (createdReceivables.count === planned.length) {
      createdRows = planned;
    } else {
      const persisted = await db.receivable.findMany({
        where: {
          organizationId,
          recurrenceId,
          id: { in: planned.map(p => p.id) },
        },
        select: { id: true },
      });
      const persistedIds = new Set(persisted.map(row => row.id));
      createdRows = planned.filter(row => persistedIds.has(row.id));
    }

    await db.receivableInstallment.createMany({
      data: createdRows.map(({ id, input }) => ({
        organizationId: input.organizationId,
        receivableId: id,
        installmentNumber: 1,
        totalInstallments: 1,
        amount: Number(input.amount),
        dueDate: input.dueDate,
      })),
      skipDuplicates: true,
    });

    const tagRows = createdRows.flatMap(({ id, input }) =>
      input.tagIds.map(tagId => ({ receivableId: id, tagId }))
    );
    if (tagRows.length > 0) {
      await db.receivableTag.createMany({
        data: tagRows,
        skipDuplicates: true,
      });
    }

    return createdReceivables.count;
  }

  async updateGenerationPointers(
    id: string,
    organizationId: string,
    data: {
      generatedCount: number;
      lastGeneratedDueDate: Date | null;
      nextOccurrenceDate: Date | null;
    },
    tx?: TransactionContext
  ): Promise<AccountRecurrence> {
    const db = resolveDbClient(this.prisma, tx);
    return db.accountRecurrence.update({
      where: { id, organizationId },
      data: {
        generatedCount: data.generatedCount,
        lastGeneratedDueDate: data.lastGeneratedDueDate,
        nextOccurrenceDate: data.nextOccurrenceDate,
      },
    });
  }

  async markCancelledAndRemoveFuturePending(
    id: string,
    organizationId: string,
    accountType: RecurrenceAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<{ recurrence: AccountRecurrence; removedFutureCount: number }> {
    const db = resolveDbClient(this.prisma, tx);

    let removedFutureCount = 0;
    if (accountType === RecurrenceAccountType.PAYABLE) {
      const deleted = await db.payable.deleteMany({
        where: {
          organizationId,
          recurrenceId: id,
          status: AccountStatus.PENDING,
          installments: {
            every: {
              dueDate: { gt: todayDate },
              status: AccountStatus.PENDING,
              allocations: { none: {} },
            },
          },
        },
      });
      removedFutureCount = deleted.count;
    } else {
      const deleted = await db.receivable.deleteMany({
        where: {
          organizationId,
          recurrenceId: id,
          status: AccountStatus.PENDING,
          installments: {
            every: {
              dueDate: { gt: todayDate },
              status: AccountStatus.PENDING,
              allocations: { none: {} },
            },
          },
        },
      });
      removedFutureCount = deleted.count;
    }

    const recurrence = await db.accountRecurrence.update({
      where: { id, organizationId },
      data: {
        status: RecurrenceStatus.CANCELLED,
        cancelledAt: new Date(),
        nextOccurrenceDate: null,
      },
    });

    return { recurrence, removedFutureCount };
  }

  async countSettledAccounts(
    id: string,
    organizationId: string,
    accountType: RecurrenceAccountType,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);

    if (accountType === RecurrenceAccountType.PAYABLE) {
      return db.payable.count({
        where: {
          organizationId,
          recurrenceId: id,
          OR: [
            { status: { not: AccountStatus.PENDING } },
            { installments: { some: { allocations: { some: {} } } } },
          ],
        },
      });
    }

    return db.receivable.count({
      where: {
        organizationId,
        recurrenceId: id,
        OR: [
          { status: { not: AccountStatus.PENDING } },
          { installments: { some: { allocations: { some: {} } } } },
        ],
      },
    });
  }

  async deleteSeriesAndAccounts(
    id: string,
    organizationId: string,
    accountType: RecurrenceAccountType,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);

    const deletedAccounts =
      accountType === RecurrenceAccountType.PAYABLE
        ? await db.payable.deleteMany({
            where: { organizationId, recurrenceId: id },
          })
        : await db.receivable.deleteMany({
            where: { organizationId, recurrenceId: id },
          });

    await db.accountRecurrence.delete({
      where: { id, organizationId },
    });

    return deletedAccounts.count;
  }

  async getSeriesStatsMap(
    organizationId: string,
    recurrenceIds: string[],
    accountType: RecurrenceAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<Map<string, RecurrenceSeriesStats>> {
    const statsMap = new Map<string, RecurrenceSeriesStats>();
    if (recurrenceIds.length === 0) return statsMap;

    const db = resolveDbClient(this.prisma, tx);
    const rows =
      accountType === RecurrenceAccountType.PAYABLE
        ? await db.payable.findMany({
            where: { organizationId, recurrenceId: { in: recurrenceIds } },
            select: {
              recurrenceId: true,
              status: true,
              installments: {
                select: { dueDate: true, status: true },
                take: 1,
              },
            },
          })
        : await db.receivable.findMany({
            where: { organizationId, recurrenceId: { in: recurrenceIds } },
            select: {
              recurrenceId: true,
              status: true,
              installments: {
                select: { dueDate: true, status: true },
                take: 1,
              },
            },
          });

    for (const id of recurrenceIds) {
      statsMap.set(id, {
        totalGeneratedCount: 0,
        paidCount: 0,
        pendingCount: 0,
        futurePendingCount: 0,
      });
    }

    for (const row of rows) {
      if (!row.recurrenceId) continue;
      const entry = statsMap.get(row.recurrenceId);
      if (!entry) continue;

      entry.totalGeneratedCount += 1;
      if (row.status === AccountStatus.PAID) {
        entry.paidCount += 1;
      } else {
        entry.pendingCount += 1;
        const firstInst = row.installments[0];
        if (
          row.status === AccountStatus.PENDING &&
          firstInst &&
          firstInst.dueDate.getTime() > todayDate.getTime()
        ) {
          entry.futurePendingCount += 1;
        }
      }
    }

    return statsMap;
  }

  async findFutureOpenOccurrencesForCalendar(
    organizationId: string,
    recurrenceId: string,
    accountType: RecurrenceAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<RecurrenceOccurrenceForCalendar[]> {
    const db = resolveDbClient(this.prisma, tx);

    if (accountType === RecurrenceAccountType.PAYABLE) {
      const rows = await db.payable.findMany({
        where: {
          organizationId,
          recurrenceId,
          status: { not: AccountStatus.PAID },
          installments: {
            some: {
              dueDate: { gte: todayDate },
              status: { not: AccountStatus.PAID },
            },
          },
        },
        include: {
          vendor: { select: { name: true } },
          category: { select: { name: true } },
          installments: {
            where: {
              dueDate: { gte: todayDate },
              status: { not: AccountStatus.PAID },
            },
            orderBy: { dueDate: 'asc' },
          },
        },
        orderBy: { recurrenceOccurrenceIndex: 'asc' },
      });

      return rows.flatMap(row =>
        row.installments.map(inst => ({
          accountId: row.id,
          installmentId: inst.id,
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          occurrenceIndex: row.recurrenceOccurrenceIndex ?? null,
          amount: Number(inst.amount),
          settledAmount: Number(inst.paidAmount),
          dueDate: inst.dueDate,
          status: inst.status,
          notes: inst.notes ?? row.notes ?? null,
          counterpartyName: row.vendor.name,
          categoryName: row.category?.name ?? null,
        }))
      );
    }

    const rows = await db.receivable.findMany({
      where: {
        organizationId,
        recurrenceId,
        status: { not: AccountStatus.PAID },
        installments: {
          some: {
            dueDate: { gte: todayDate },
            status: { not: AccountStatus.PAID },
          },
        },
      },
      include: {
        customer: { select: { name: true } },
        category: { select: { name: true } },
        installments: {
          where: {
            dueDate: { gte: todayDate },
            status: { not: AccountStatus.PAID },
          },
          orderBy: { dueDate: 'asc' },
        },
      },
      orderBy: { recurrenceOccurrenceIndex: 'asc' },
    });

    return rows.flatMap(row =>
      row.installments.map(inst => ({
        accountId: row.id,
        installmentId: inst.id,
        installmentNumber: inst.installmentNumber,
        totalInstallments: inst.totalInstallments,
        occurrenceIndex: row.recurrenceOccurrenceIndex ?? null,
        amount: Number(inst.amount),
        settledAmount: Number(inst.receivedAmount),
        dueDate: inst.dueDate,
        status: inst.status,
        notes: inst.notes ?? row.notes ?? null,
        counterpartyName: row.customer.name,
        categoryName: row.category?.name ?? null,
      }))
    );
  }

  async findRecurrenceIdsByInstallmentIds(
    organizationId: string,
    accountType: RecurrenceAccountType,
    installmentIds: string[],
    tx?: TransactionContext
  ): Promise<string[]> {
    if (installmentIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);

    if (accountType === RecurrenceAccountType.PAYABLE) {
      const rows = await db.payableInstallment.findMany({
        where: {
          organizationId,
          id: { in: installmentIds },
          payable: { recurrenceId: { not: null } },
        },
        select: { payable: { select: { recurrenceId: true } } },
      });
      return Array.from(
        new Set(
          rows
            .map(row => row.payable.recurrenceId)
            .filter((id): id is string => Boolean(id))
        )
      );
    }

    const rows = await db.receivableInstallment.findMany({
      where: {
        organizationId,
        id: { in: installmentIds },
        receivable: { recurrenceId: { not: null } },
      },
      select: { receivable: { select: { recurrenceId: true } } },
    });
    return Array.from(
      new Set(
        rows
          .map(row => row.receivable.recurrenceId)
          .filter((id): id is string => Boolean(id))
      )
    );
  }
}
