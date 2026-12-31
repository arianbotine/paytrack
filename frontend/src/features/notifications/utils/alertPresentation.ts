import type { DueAlertItem } from '../types';

export type AlertTypeFilter = 'ALL' | 'PAYABLE' | 'RECEIVABLE';

export type AlertCalendarFilter = 'ALL' | 'PENDING_CALENDAR';

export type AlertUrgencyGroup = 'overdue' | 'dueToday' | 'upcoming';

export type BadgeUrgencyColor = 'error' | 'warning' | 'primary';

export interface CalendarAlertSummary {
  syncedCount: number;
  pendingCount: number;
  failedCount: number;
  reauthCount: number;
  overdueCount: number;
  eligibleAccountCount: number;
}

export interface CalendarSyncAccountItem {
  key: string;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  accountId: string;
  counterpartyName: string;
  nextDueDate: string;
  nextDaysUntilDue: number;
  pendingAmount: number;
  installmentNumber: number;
  totalInstallments: number;
  eligibleFutureInstallmentsCount: number;
  alertCountInWindow: number;
}

export interface GroupedDueAlerts {
  overdue: DueAlertItem[];
  dueToday: DueAlertItem[];
  upcoming: DueAlertItem[];
}

export interface AlertSummaryTotals {
  overdueTotal: number;
  dueTodayTotal: number;
  upcomingTotal: number;
  payableCount: number;
  receivableCount: number;
}

export function getAlertUrgencyGroup(alert: DueAlertItem): AlertUrgencyGroup {
  if (alert.daysUntilDue < 0) return 'overdue';
  if (alert.daysUntilDue === 0) return 'dueToday';
  return 'upcoming';
}

export function groupDueAlerts(alerts: DueAlertItem[]): GroupedDueAlerts {
  const overdue: DueAlertItem[] = [];
  const dueToday: DueAlertItem[] = [];
  const upcoming: DueAlertItem[] = [];

  for (const alert of alerts) {
    const group = getAlertUrgencyGroup(alert);
    if (group === 'overdue') {
      overdue.push(alert);
    } else if (group === 'dueToday') {
      dueToday.push(alert);
    } else {
      upcoming.push(alert);
    }
  }

  return { overdue, dueToday, upcoming };
}

export function sumPendingAmount(alerts: DueAlertItem[]): number {
  const cents = alerts.reduce(
    (acc, item) => acc + Math.round(item.pendingAmount * 100),
    0
  );
  return cents / 100;
}

export function computeAlertSummary(
  alerts: DueAlertItem[]
): AlertSummaryTotals {
  const grouped = groupDueAlerts(alerts);
  let payableCount = 0;
  let receivableCount = 0;

  for (const alert of alerts) {
    if (alert.accountType === 'PAYABLE') {
      payableCount += 1;
    } else {
      receivableCount += 1;
    }
  }

  return {
    overdueTotal: sumPendingAmount(grouped.overdue),
    dueTodayTotal: sumPendingAmount(grouped.dueToday),
    upcomingTotal: sumPendingAmount(grouped.upcoming),
    payableCount,
    receivableCount,
  };
}

export function getBadgeUrgencyColor(
  alerts: DueAlertItem[]
): BadgeUrgencyColor {
  if (alerts.some(item => item.daysUntilDue < 0)) return 'error';
  if (alerts.some(item => item.daysUntilDue === 0)) return 'warning';
  return 'primary';
}

export function formatRelativeDueLabel(daysUntilDue: number): string {
  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return overdueDays === 1
      ? 'Atrasada há 1 dia'
      : `Atrasada há ${overdueDays}d`;
  }
  if (daysUntilDue === 0) return 'Vence hoje';
  if (daysUntilDue === 1) return 'Vence amanhã';
  return `Em ${daysUntilDue} dias`;
}

export function formatInstallmentBadge(
  installmentNumber: number,
  totalInstallments: number
): string {
  if (totalInstallments <= 1) return 'Única';
  return `Parc. ${installmentNumber}/${totalInstallments}`;
}

export function isAlertEligibleForCalendarSync(alert: DueAlertItem): boolean {
  return alert.daysUntilDue >= 0 && !alert.calendarReminder;
}

export function computeCalendarAlertSummary(
  alerts: DueAlertItem[]
): CalendarAlertSummary {
  let syncedCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let reauthCount = 0;
  let overdueCount = 0;
  const eligibleAccountKeys = new Set<string>();

  for (const alert of alerts) {
    if (alert.calendarReminder?.syncStatus === 'SYNCED') {
      syncedCount += 1;
    } else if (alert.calendarReminder?.syncStatus === 'FAILED') {
      failedCount += 1;
    } else if (alert.calendarReminder?.syncStatus === 'REAUTH_REQUIRED') {
      reauthCount += 1;
    } else if (isAlertEligibleForCalendarSync(alert)) {
      pendingCount += 1;
      eligibleAccountKeys.add(`${alert.accountType}:${alert.accountId}`);
    }

    if (alert.daysUntilDue < 0) {
      overdueCount += 1;
    }
  }

  return {
    syncedCount,
    pendingCount,
    failedCount,
    reauthCount,
    overdueCount,
    eligibleAccountCount: eligibleAccountKeys.size,
  };
}

export function deduplicateEligibleAccountsForCalendarSync(
  alerts: DueAlertItem[]
): CalendarSyncAccountItem[] {
  const accountMap = new Map<string, CalendarSyncAccountItem>();

  for (const alert of alerts) {
    if (!isAlertEligibleForCalendarSync(alert)) continue;

    const key = `${alert.accountType}:${alert.accountId}`;
    const existing = accountMap.get(key);
    const backendCount = alert.accountEligibleFutureInstallmentsCount ?? 0;

    if (!existing) {
      accountMap.set(key, {
        key,
        accountType: alert.accountType,
        accountId: alert.accountId,
        counterpartyName: alert.counterpartyName,
        nextDueDate: alert.dueDate,
        nextDaysUntilDue: alert.daysUntilDue,
        pendingAmount: alert.pendingAmount,
        installmentNumber: alert.installmentNumber,
        totalInstallments: alert.totalInstallments,
        eligibleFutureInstallmentsCount: Math.max(backendCount, 1),
        alertCountInWindow: 1,
      });
      continue;
    }

    existing.alertCountInWindow += 1;
    existing.eligibleFutureInstallmentsCount = Math.max(
      existing.eligibleFutureInstallmentsCount,
      backendCount,
      existing.alertCountInWindow
    );

    if (alert.dueDate < existing.nextDueDate) {
      existing.nextDueDate = alert.dueDate;
      existing.nextDaysUntilDue = alert.daysUntilDue;
      existing.pendingAmount = alert.pendingAmount;
      existing.installmentNumber = alert.installmentNumber;
      existing.totalInstallments = alert.totalInstallments;
    }
  }

  return Array.from(accountMap.values()).sort((a, b) =>
    a.nextDueDate.localeCompare(b.nextDueDate)
  );
}

export function filterDueAlerts(
  alerts: DueAlertItem[],
  typeFilter: AlertTypeFilter,
  searchQuery: string,
  calendarFilter: AlertCalendarFilter = 'ALL'
): DueAlertItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return alerts.filter(alert => {
    if (typeFilter !== 'ALL' && alert.accountType !== typeFilter) {
      return false;
    }

    if (
      calendarFilter === 'PENDING_CALENDAR' &&
      !isAlertEligibleForCalendarSync(alert)
    ) {
      return false;
    }

    if (!normalizedQuery) return true;

    if (alert.counterpartyName.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    if (alert.categoryName?.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    return alert.tags.some(tag =>
      tag.name.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function buildAccountNavigationUrl(
  alert: Pick<
    DueAlertItem,
    'accountType' | 'counterpartyId' | 'accountId' | 'installmentId'
  >
): string {
  const params = new URLSearchParams();

  if (alert.accountType === 'PAYABLE') {
    params.set('vendorId', alert.counterpartyId);
  } else {
    params.set('customerId', alert.counterpartyId);
  }

  params.set('accountId', alert.accountId);
  params.set('installmentId', alert.installmentId);

  const basePath =
    alert.accountType === 'PAYABLE' ? '/payables' : '/receivables';
  return `${basePath}?${params.toString()}`;
}
