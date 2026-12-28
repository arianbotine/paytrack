import { Injectable } from '@nestjs/common';
import {
  CalendarReminderMethod,
  Prisma,
  RecurrenceCalendarSubscription,
  RecurrenceStatus,
} from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface UpsertRecurrenceCalendarSubscriptionData {
  organizationId: string;
  recurrenceId: string;
  userId: string;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
}

const SUBSCRIPTION_WITH_RECURRENCE_INCLUDE = {
  recurrence: {
    select: {
      id: true,
      organizationId: true,
      accountType: true,
      status: true,
    },
  },
} as const;

export type RecurrenceCalendarSubscriptionWithRecurrence =
  Prisma.RecurrenceCalendarSubscriptionGetPayload<{
    include: typeof SUBSCRIPTION_WITH_RECURRENCE_INCLUDE;
  }>;

@Injectable()
export class RecurrenceCalendarSubscriptionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(
    data: UpsertRecurrenceCalendarSubscriptionData,
    tx?: TransactionContext
  ): Promise<RecurrenceCalendarSubscription> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.recurrenceCalendarSubscription.upsert({
        where: {
          recurrenceId_userId: {
            recurrenceId: data.recurrenceId,
            userId: data.userId,
          },
        },
        create: {
          organizationId: data.organizationId,
          recurrenceId: data.recurrenceId,
          userId: data.userId,
          reminderHour: data.reminderHour,
          offsetsMinutes: data.offsetsMinutes,
          method: data.method,
        },
        update: {
          reminderHour: data.reminderHour,
          offsetsMinutes: data.offsetsMinutes,
          method: data.method,
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(
        error,
        'Assinatura de lembrete de recorrência'
      );
    }
  }

  async findByRecurrenceAndUser(
    organizationId: string,
    recurrenceId: string,
    userId: string,
    tx?: TransactionContext
  ): Promise<RecurrenceCalendarSubscription | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.recurrenceCalendarSubscription.findFirst({
      where: { organizationId, recurrenceId, userId },
    });
  }

  async findByUserAndRecurrenceIds(
    organizationId: string,
    userId: string,
    recurrenceIds: string[],
    tx?: TransactionContext
  ): Promise<RecurrenceCalendarSubscription[]> {
    if (recurrenceIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.recurrenceCalendarSubscription.findMany({
      where: {
        organizationId,
        userId,
        recurrenceId: { in: recurrenceIds },
      },
    });
  }

  async findByRecurrenceId(
    organizationId: string,
    recurrenceId: string,
    tx?: TransactionContext
  ): Promise<RecurrenceCalendarSubscription[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.recurrenceCalendarSubscription.findMany({
      where: { organizationId, recurrenceId },
    });
  }

  async findActiveByUserId(
    userId: string,
    tx?: TransactionContext
  ): Promise<RecurrenceCalendarSubscriptionWithRecurrence[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.recurrenceCalendarSubscription.findMany({
      where: {
        userId,
        recurrence: {
          status: RecurrenceStatus.ACTIVE,
        },
      },
      include: SUBSCRIPTION_WITH_RECURRENCE_INCLUDE,
    });
  }

  async deleteByRecurrenceAndUser(
    organizationId: string,
    recurrenceId: string,
    userId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.recurrenceCalendarSubscription.deleteMany({
      where: { organizationId, recurrenceId, userId },
    });
    return result.count;
  }

  async deleteByRecurrenceId(
    organizationId: string,
    recurrenceId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.recurrenceCalendarSubscription.deleteMany({
      where: { organizationId, recurrenceId },
    });
    return result.count;
  }

  async deleteByUserId(userId: string, tx?: TransactionContext): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.recurrenceCalendarSubscription.deleteMany({
      where: { userId },
    });
  }
}
