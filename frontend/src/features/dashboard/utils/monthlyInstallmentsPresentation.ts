import {
  buildAccountNavigationUrl,
  formatInstallmentBadge,
  formatRelativeDueLabel,
} from '@/features/notifications/utils/alertPresentation';
import type { MonthlyInstallmentItem } from '../types/monthlyInstallments';

export interface GroupedMonthlyInstallments {
  overdue: MonthlyInstallmentItem[];
  dueToday: MonthlyInstallmentItem[];
  upcoming: MonthlyInstallmentItem[];
}

export function formatMonthlyCountLabel(count: number): string {
  if (count <= 0) return 'Nenhuma parcela';
  if (count === 1) return '1 parcela';
  return `${count} parcelas`;
}

export function groupMonthlyInstallments(
  items: MonthlyInstallmentItem[]
): GroupedMonthlyInstallments {
  const overdue: MonthlyInstallmentItem[] = [];
  const dueToday: MonthlyInstallmentItem[] = [];
  const upcoming: MonthlyInstallmentItem[] = [];

  for (const item of items) {
    if (item.daysUntilDue < 0) {
      overdue.push(item);
    } else if (item.daysUntilDue === 0) {
      dueToday.push(item);
    } else {
      upcoming.push(item);
    }
  }

  return { overdue, dueToday, upcoming };
}

export function filterMonthlyInstallments(
  items: MonthlyInstallmentItem[],
  searchQuery: string
): MonthlyInstallmentItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) return items;

  return items.filter(item => {
    if (item.counterpartyName.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    if (item.categoryName?.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    return item.tags.some(tag =>
      tag.name.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function sumMonthlyPendingAmount(
  items: MonthlyInstallmentItem[]
): number {
  const cents = items.reduce(
    (acc, item) => acc + Math.round(item.pendingAmount * 100),
    0
  );
  return cents / 100;
}

export {
  buildAccountNavigationUrl,
  formatInstallmentBadge,
  formatRelativeDueLabel,
};
