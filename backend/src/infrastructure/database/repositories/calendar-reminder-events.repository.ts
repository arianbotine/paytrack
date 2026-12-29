import { Injectable } from '@nestjs/common';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarReminderEvent,
  CalendarReminderMethod,
  CalendarSyncStatus,
  Prisma,
  RecurrenceAccountType,
} from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

const CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE = {
  organization: {
    select: { id: true, name: true },
  },
  payableInstallment: {
    include: {
      payable: {
        include: {
          vendor: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
        },
      },
    },
  },
  receivableInstallment: {
    include: {
      receivable: {
        include: {
          customer: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
        },
      },
    },
  },
} as const;

export type CalendarReminderEventWithContext =
  Prisma.CalendarReminderEventGetPayload<{
    include: typeof CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE;
  }>;

export interface CreateCalendarReminderEventData {
  organizationId: string;
  userId: string;
  accountType: CalendarAccountType;
  payableInstallmentId?: string | null;
  receivableInstallmentId?: string | null;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  syncStatus?: CalendarSyncStatus;
}

export interface UpdateCalendarReminderSyncData {
  googleEventId?: string | null;
  syncStatus: CalendarSyncStatus;
  lastError?: string | null;
  lastSyncedAt?: Date | null;
}

@Injectable()
export class CalendarReminderEventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: CreateCalendarReminderEventData,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.calendarReminderEvent.create({
        data: {
          organizationId: data.organizationId,
          userId: data.userId,
          accountType: data.accountType,
          payableInstallmentId: data.payableInstallmentId ?? null,
          receivableInstallmentId: data.receivableInstallmentId ?? null,
          reminderHour: data.reminderHour,
          offsetsMinutes: data.offsetsMinutes,
          method: data.method,
          syncStatus: data.syncStatus ?? CalendarSyncStatus.PENDING,
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Lembrete do Google Calendar');
    }
  }

  async findByIdForUserAndOrg(
    id: string,
    userId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findFirst({
      where: { id, userId, organizationId },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async findByPayableInstallmentIds(
    organizationId: string,
    payableInstallmentIds: string[],
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext[]> {
    if (payableInstallmentIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        payableInstallmentId: { in: payableInstallmentIds },
      },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async findByReceivableInstallmentIds(
    organizationId: string,
    receivableInstallmentIds: string[],
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext[]> {
    if (receivableInstallmentIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        receivableInstallmentId: { in: receivableInstallmentIds },
      },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async findByPayableId(
    organizationId: string,
    payableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        payableInstallment: { payableId },
      },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async findByReceivableId(
    organizationId: string,
    receivableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        receivableInstallment: { receivableId },
      },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async findLatestTemplateForPayableUser(
    organizationId: string,
    userId: string,
    payableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findFirst({
      where: {
        organizationId,
        userId,
        payableInstallment: { payableId },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findLatestTemplateForReceivableUser(
    organizationId: string,
    userId: string,
    receivableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findFirst({
      where: {
        organizationId,
        userId,
        receivableInstallment: { receivableId },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Retorna o vínculo mais recente de cada usuário distinto que acompanha a conta a pagar.
   */
  async findLatestTemplatesForPayableAllUsers(
    organizationId: string,
    payableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        payableInstallment: {
          payableId,
          status: { not: AccountStatus.PAID },
        },
      },
      orderBy: { createdAt: 'desc' },
      distinct: ['userId'],
    });
  }

  /**
   * Retorna o vínculo mais recente de cada usuário distinto que acompanha a conta a receber.
   */
  async findLatestTemplatesForReceivableAllUsers(
    organizationId: string,
    receivableId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        receivableInstallment: {
          receivableId,
          status: { not: AccountStatus.PAID },
        },
      },
      orderBy: { createdAt: 'desc' },
      distinct: ['userId'],
    });
  }

  async findSyncedFutureEventsForUser(
    userId: string,
    referenceDate: Date,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        userId,
        googleEventId: { not: null },
        OR: [
          {
            payableInstallment: {
              dueDate: { gte: referenceDate },
              status: { not: 'PAID' },
            },
          },
          {
            receivableInstallment: {
              dueDate: { gte: referenceDate },
              status: { not: 'PAID' },
            },
          },
        ],
      },
    });
  }

  async findByUserAndPayableInstallments(
    organizationId: string,
    userId: string,
    payableInstallmentIds: string[],
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    if (payableInstallmentIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        userId,
        payableInstallmentId: { in: payableInstallmentIds },
      },
    });
  }

  async findByUserAndReceivableInstallments(
    organizationId: string,
    userId: string,
    receivableInstallmentIds: string[],
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    if (receivableInstallmentIds.length === 0) return [];
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        userId,
        receivableInstallmentId: { in: receivableInstallmentIds },
      },
    });
  }

  async updateSyncState(
    id: string,
    data: UpdateCalendarReminderSyncData,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.calendarReminderEvent.update({
        where: { id },
        data: {
          ...(data.googleEventId !== undefined
            ? { googleEventId: data.googleEventId }
            : {}),
          syncStatus: data.syncStatus,
          ...(data.lastError !== undefined
            ? { lastError: data.lastError }
            : {}),
          ...(data.lastSyncedAt !== undefined
            ? { lastSyncedAt: data.lastSyncedAt }
            : {}),
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Lembrete do Google Calendar');
    }
  }

  async findAllWithContextByUserId(
    userId: string,
    tx?: TransactionContext
  ): Promise<CalendarReminderEventWithContext[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: { userId },
      include: CALENDAR_REMINDER_WITH_INSTALLMENTS_INCLUDE,
    });
  }

  async deleteByIds(ids: string[], tx?: TransactionContext): Promise<void> {
    if (ids.length === 0) return;
    const db = resolveDbClient(this.prisma, tx);
    await db.calendarReminderEvent.deleteMany({
      where: { id: { in: ids } },
    });
  }

  async deleteByUserId(userId: string, tx?: TransactionContext): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.calendarReminderEvent.deleteMany({
      where: { userId },
    });
  }

  /**
   * Captura vínculos de eventos do Google Calendar pertencentes a todas as
   * ocorrências de uma série recorrente (todos os usuários).
   */
  async findEventsByRecurrenceId(
    organizationId: string,
    recurrenceId: string,
    accountType: RecurrenceAccountType,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        ...(accountType === RecurrenceAccountType.PAYABLE
          ? { payableInstallment: { payable: { recurrenceId } } }
          : { receivableInstallment: { receivable: { recurrenceId } } }),
      },
    });
  }

  /**
   * Captura vínculos de eventos das ocorrências futuras pendentes que serão
   * removidas no cancelamento irreversível da série (todos os usuários).
   */
  async findFuturePendingEventsByRecurrenceId(
    organizationId: string,
    recurrenceId: string,
    accountType: RecurrenceAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        ...(accountType === RecurrenceAccountType.PAYABLE
          ? {
              payableInstallment: {
                dueDate: { gt: todayDate },
                status: AccountStatus.PENDING,
                allocations: { none: {} },
                payable: {
                  recurrenceId,
                  status: AccountStatus.PENDING,
                },
              },
            }
          : {
              receivableInstallment: {
                dueDate: { gt: todayDate },
                status: AccountStatus.PENDING,
                allocations: { none: {} },
                receivable: {
                  recurrenceId,
                  status: AccountStatus.PENDING,
                },
              },
            }),
      },
    });
  }

  /**
   * Busca vínculos de um usuário específicos às parcelas futuras em aberto
   * (`dueDate >= todayDate` e `status != PAID`) de uma conta única ou parcelada.
   */
  async findFutureOpenEventsForUserByAccountId(
    organizationId: string,
    userId: string,
    accountId: string,
    accountType: CalendarAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        userId,
        ...(accountType === CalendarAccountType.PAYABLE
          ? {
              payableInstallment: {
                payableId: accountId,
                dueDate: { gte: todayDate },
                status: { not: AccountStatus.PAID },
              },
            }
          : {
              receivableInstallment: {
                receivableId: accountId,
                dueDate: { gte: todayDate },
                status: { not: AccountStatus.PAID },
              },
            }),
      },
    });
  }

  /**
   * Busca vínculos de um usuário específicos às ocorrências futuras em aberto
   * (`dueDate >= todayDate` e `status != PAID`) de uma série recorrente.
   */
  async findFutureOpenEventsForUserByRecurrenceId(
    organizationId: string,
    userId: string,
    recurrenceId: string,
    accountType: RecurrenceAccountType,
    todayDate: Date,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        userId,
        ...(accountType === RecurrenceAccountType.PAYABLE
          ? {
              payableInstallment: {
                dueDate: { gte: todayDate },
                status: { not: AccountStatus.PAID },
                payable: { recurrenceId },
              },
            }
          : {
              receivableInstallment: {
                dueDate: { gte: todayDate },
                status: { not: AccountStatus.PAID },
                receivable: { recurrenceId },
              },
            }),
      },
    });
  }

  async findByUserAndRecurrenceId(
    organizationId: string,
    userId: string,
    recurrenceId: string,
    accountType: RecurrenceAccountType,
    tx?: TransactionContext
  ): Promise<CalendarReminderEvent[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.calendarReminderEvent.findMany({
      where: {
        organizationId,
        userId,
        ...(accountType === RecurrenceAccountType.PAYABLE
          ? { payableInstallment: { payable: { recurrenceId } } }
          : { receivableInstallment: { receivable: { recurrenceId } } }),
      },
    });
  }
}
