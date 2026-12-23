import type { DueAlertItem } from '../types';

export type AlertTypeFilter = 'ALL' | 'PAYABLE' | 'RECEIVABLE';

export type AlertUrgencyGroup = 'overdue' | 'dueToday' | 'upcoming';

export type BadgeUrgencyColor = 'error' | 'warning' | 'primary';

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

export function filterDueAlerts(
  alerts: DueAlertItem[],
  typeFilter: AlertTypeFilter,
  searchQuery: string
): DueAlertItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return alerts.filter(alert => {
    if (typeFilter !== 'ALL' && alert.accountType !== typeFilter) {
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
