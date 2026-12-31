import { Injectable, Optional } from '@nestjs/common';
import {
  AccountStatus,
  CalendarReminderEvent,
  CalendarReminderMethod,
  CalendarSyncStatus,
} from '../../infrastructure/database/prisma-client';
import {
  CalendarReminderEventsRepository,
  GoogleCalendarConnectionsRepository,
  OrganizationsRepository,
  PayableInstallmentsRepository,
  ReceivableInstallmentsRepository,
} from '../../infrastructure/database';
import { RecurrenceMaterializationService } from '../recurrences';

const DEFAULT_LIMIT = 50;

interface TagDto {
  id: string;
  name: string;
  color: string | null;
}

export interface DueAlertCalendarReminder {
  id: string;
  syncStatus: CalendarSyncStatus;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  lastError: string | null;
}

export interface DueAlertItem {
  notificationId: string;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  installmentId: string;
  accountId: string;
  counterpartyId: string;
  counterpartyName: string;
  categoryName: string | null;
  tags: TagDto[];
  dueDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
  pendingAmount: number;
  amount: number;
  paidAmount: number | null;
  receivedAmount: number | null;
  installmentNumber: number;
  totalInstallments: number;
  status: AccountStatus;
  calendarReminder?: DueAlertCalendarReminder | null;
  accountEligibleFutureInstallmentsCount?: number;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository,
    @Optional()
    private readonly recurrenceMaterializationService?: RecurrenceMaterializationService,
    @Optional()
    private readonly googleCalendarConnectionsRepository?: GoogleCalendarConnectionsRepository,
    @Optional()
    private readonly calendarReminderEventsRepository?: CalendarReminderEventsRepository
  ) {}

  async getDueAlerts(
    organizationId: string,
    requestedLimit?: number,
    userId?: string
  ) {
    if (this.recurrenceMaterializationService) {
      await this.recurrenceMaterializationService.ensureUpToDate(
        organizationId
      );
    }

    const limit = Math.min(Math.max(requestedLimit || DEFAULT_LIMIT, 1), 200);

    const organization =
      await this.organizationsRepository.findNotificationSettingsOrThrow(
        organizationId
      );

    const today = this.getTodayUTC();
    const upcomingDeadline = this.addDaysUTC(
      today,
      organization.notificationLeadDays
    );

    const dueDateFilter = organization.showOverdueNotifications
      ? { lte: upcomingDeadline }
      : { gte: today, lte: upcomingDeadline };

    const [payableInstallments, receivableInstallments] = await Promise.all([
      this.payableInstallmentsRepository.findDueAlerts(
        organizationId,
        dueDateFilter
      ),
      this.receivableInstallmentsRepository.findDueAlerts(
        organizationId,
        dueDateFilter
      ),
    ]);

    const payableAlerts: DueAlertItem[] = payableInstallments.map(inst => {
      const dueDate = this.toDateOnly(inst.dueDate);
      const tags = this.mergeTags(inst.tags, inst.payable.tags);
      const pendingAmount = Number(inst.amount) - Number(inst.paidAmount);

      return {
        notificationId: `PAYABLE:${inst.id}:${dueDate}`,
        accountType: 'PAYABLE',
        installmentId: inst.id,
        accountId: inst.payable.id,
        counterpartyId: inst.payable.vendor.id,
        counterpartyName: inst.payable.vendor.name,
        categoryName: inst.payable.category?.name || null,
        tags,
        dueDate,
        daysUntilDue: this.diffInDaysUTC(today, inst.dueDate),
        isOverdue: inst.dueDate < today,
        pendingAmount,
        amount: Number(inst.amount),
        paidAmount: Number(inst.paidAmount),
        receivedAmount: null,
        installmentNumber: inst.installmentNumber,
        totalInstallments: inst.totalInstallments,
        status: inst.status,
      };
    });

    const receivableAlerts: DueAlertItem[] = receivableInstallments.map(
      inst => {
        const dueDate = this.toDateOnly(inst.dueDate);
        const tags = this.mergeTags(inst.tags, inst.receivable.tags);
        const pendingAmount = Number(inst.amount) - Number(inst.receivedAmount);

        return {
          notificationId: `RECEIVABLE:${inst.id}:${dueDate}`,
          accountType: 'RECEIVABLE',
          installmentId: inst.id,
          accountId: inst.receivable.id,
          counterpartyId: inst.receivable.customer.id,
          counterpartyName: inst.receivable.customer.name,
          categoryName: inst.receivable.category?.name || null,
          tags,
          dueDate,
          daysUntilDue: this.diffInDaysUTC(today, inst.dueDate),
          isOverdue: inst.dueDate < today,
          pendingAmount,
          amount: Number(inst.amount),
          paidAmount: null,
          receivedAmount: Number(inst.receivedAmount),
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          status: inst.status,
        };
      }
    );

    const sortedAlerts = [...payableAlerts, ...receivableAlerts].sort(
      (a, b) => {
        if (a.isOverdue !== b.isOverdue) {
          return a.isOverdue ? -1 : 1;
        }

        return a.dueDate.localeCompare(b.dueDate);
      }
    );

    const slicedAlerts = sortedAlerts.slice(0, limit);
    const data = await this.enrichWithCalendarStatus(
      organizationId,
      userId,
      today,
      slicedAlerts
    );

    return {
      data,
      total: sortedAlerts.length,
      settings: {
        notificationLeadDays: organization.notificationLeadDays,
        notificationPollingSeconds: organization.notificationPollingSeconds,
        showOverdueNotifications: organization.showOverdueNotifications,
      },
    };
  }

  private async enrichWithCalendarStatus(
    organizationId: string,
    userId: string | undefined,
    today: Date,
    alerts: DueAlertItem[]
  ): Promise<DueAlertItem[]> {
    if (
      !userId ||
      alerts.length === 0 ||
      !this.googleCalendarConnectionsRepository ||
      !this.calendarReminderEventsRepository
    ) {
      return alerts;
    }

    const connection =
      await this.googleCalendarConnectionsRepository.findByUserId(userId);
    if (!connection) {
      return alerts;
    }

    const payableInstallmentIds: string[] = [];
    const receivableInstallmentIds: string[] = [];
    const payableIds = new Set<string>();
    const receivableIds = new Set<string>();

    for (const alert of alerts) {
      if (alert.accountType === 'PAYABLE') {
        payableInstallmentIds.push(alert.installmentId);
        payableIds.add(alert.accountId);
      } else {
        receivableInstallmentIds.push(alert.installmentId);
        receivableIds.add(alert.accountId);
      }
    }

    const [
      payableReminders,
      receivableReminders,
      payableEligibleCounts,
      receivableEligibleCounts,
    ] = await Promise.all([
      this.calendarReminderEventsRepository.findByUserAndPayableInstallments(
        organizationId,
        userId,
        payableInstallmentIds
      ),
      this.calendarReminderEventsRepository.findByUserAndReceivableInstallments(
        organizationId,
        userId,
        receivableInstallmentIds
      ),
      this.payableInstallmentsRepository.countEligibleFutureWithoutReminderByPayableIds(
        organizationId,
        userId,
        Array.from(payableIds),
        today
      ),
      this.receivableInstallmentsRepository.countEligibleFutureWithoutReminderByReceivableIds(
        organizationId,
        userId,
        Array.from(receivableIds),
        today
      ),
    ]);

    const payableReminderMap = new Map<string, DueAlertCalendarReminder>();
    for (const reminder of payableReminders) {
      if (reminder.payableInstallmentId) {
        payableReminderMap.set(
          reminder.payableInstallmentId,
          this.toReminderDto(reminder)
        );
      }
    }

    const receivableReminderMap = new Map<string, DueAlertCalendarReminder>();
    for (const reminder of receivableReminders) {
      if (reminder.receivableInstallmentId) {
        receivableReminderMap.set(
          reminder.receivableInstallmentId,
          this.toReminderDto(reminder)
        );
      }
    }

    return alerts.map(alert => {
      if (alert.accountType === 'PAYABLE') {
        return {
          ...alert,
          calendarReminder: payableReminderMap.get(alert.installmentId) ?? null,
          accountEligibleFutureInstallmentsCount:
            payableEligibleCounts.get(alert.accountId) ?? 0,
        };
      }

      return {
        ...alert,
        calendarReminder:
          receivableReminderMap.get(alert.installmentId) ?? null,
        accountEligibleFutureInstallmentsCount:
          receivableEligibleCounts.get(alert.accountId) ?? 0,
      };
    });
  }

  private toReminderDto(
    reminder: CalendarReminderEvent
  ): DueAlertCalendarReminder {
    return {
      id: reminder.id,
      syncStatus: reminder.syncStatus,
      reminderHour: reminder.reminderHour,
      offsetsMinutes: reminder.offsetsMinutes,
      method: reminder.method,
      lastError: reminder.lastError ?? null,
    };
  }

  private getTodayUTC(): Date {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
  }

  private addDaysUTC(baseDate: Date, days: number): Date {
    const result = new Date(baseDate);
    result.setUTCDate(result.getUTCDate() + days);
    return result;
  }

  private toDateOnly(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  private diffInDaysUTC(start: Date, end: Date): number {
    const msPerDay = 24 * 60 * 60 * 1000;
    const startUTC = Date.UTC(
      start.getUTCFullYear(),
      start.getUTCMonth(),
      start.getUTCDate()
    );
    const endUTC = Date.UTC(
      end.getUTCFullYear(),
      end.getUTCMonth(),
      end.getUTCDate()
    );

    return Math.round((endUTC - startUTC) / msPerDay);
  }

  private mergeTags(
    installmentTags: Array<{
      tag: { id: string; name: string; color: string | null };
    }>,
    accountTags: Array<{
      tag: { id: string; name: string; color: string | null };
    }>
  ): TagDto[] {
    const unique = new Map<string, TagDto>();

    [...accountTags, ...installmentTags].forEach(({ tag }) => {
      unique.set(tag.id, {
        id: tag.id,
        name: tag.name,
        color: tag.color || null,
      });
    });

    return Array.from(unique.values());
  }
}
