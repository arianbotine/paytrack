import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { RecurrenceCalendarSubscriptionSummary } from '../../features/integrations/services/integrationsService';

export type RecurrenceFrequency =
  | 'WEEKLY'
  | 'BIWEEKLY'
  | 'MONTHLY'
  | 'BIMONTHLY'
  | 'QUARTERLY'
  | 'SEMIANNUAL'
  | 'ANNUAL';

export type RecurrenceEndType =
  | 'INDEFINITE'
  | 'END_OF_YEAR'
  | 'UNTIL_MONTH'
  | 'OCCURRENCE_COUNT';

export type RecurrenceStatus = 'ACTIVE' | 'CANCELLED';

export interface RecurrenceInput {
  frequency: RecurrenceFrequency;
  endType: RecurrenceEndType;
  endMonth?: number;
  endYear?: number;
  maxOccurrences?: number;
}

export interface RecurrenceSeriesStats {
  totalGeneratedCount: number;
  paidCount: number;
  pendingCount: number;
  futurePendingCount: number;
}

export interface AccountRecurrenceSummary {
  id: string;
  frequency: RecurrenceFrequency;
  endType: RecurrenceEndType;
  endMonth?: number | null;
  endYear?: number | null;
  maxOccurrences?: number | null;
  anchorDay: number;
  startDueDate: string;
  status: RecurrenceStatus;
  cancelledAt?: string | null;
  generatedCount: number;
  lastGeneratedDueDate?: string | null;
  nextOccurrenceDate?: string | null;
  stats?: RecurrenceSeriesStats;
  calendarSubscription?: RecurrenceCalendarSubscriptionSummary | null;
  appointmentSeriesId?: string | null;
  appointmentSeries?: {
    id: string;
    weekdays: number[];
    startTime: string;
    durationMinutes: number;
    startDate: string;
    endDate?: string | null;
    plannedOccurrences: number;
    billingMode: string;
  } | null;
}

export interface RecurrenceSyncInfo {
  generatedCount: number;
  updatedSeriesCount: number;
}

export const RECURRENCE_FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quinzenal',
  MONTHLY: 'Mensal',
  BIMONTHLY: 'Bimestral',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
};

export const QUICK_RECURRENCE_FREQUENCIES: readonly RecurrenceFrequency[] = [
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
  'ANNUAL',
] as const;

export const SECONDARY_RECURRENCE_FREQUENCIES: readonly RecurrenceFrequency[] =
  ['BIMONTHLY', 'QUARTERLY', 'SEMIANNUAL'] as const;

export const MONTH_OPTIONS = [
  { value: 1, label: 'Janeiro', short: 'Jan' },
  { value: 2, label: 'Fevereiro', short: 'Fev' },
  { value: 3, label: 'Março', short: 'Mar' },
  { value: 4, label: 'Abril', short: 'Abr' },
  { value: 5, label: 'Maio', short: 'Mai' },
  { value: 6, label: 'Junho', short: 'Jun' },
  { value: 7, label: 'Julho', short: 'Jul' },
  { value: 8, label: 'Agosto', short: 'Ago' },
  { value: 9, label: 'Setembro', short: 'Set' },
  { value: 10, label: 'Outubro', short: 'Out' },
  { value: 11, label: 'Novembro', short: 'Nov' },
  { value: 12, label: 'Dezembro', short: 'Dez' },
] as const;

const MAX_PREVIEW_OCCURRENCES = 120;
const INDEFINITE_WINDOW_MONTHS = 6;

function parseDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

function getLastDayOfMonthUtc(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function addMonthsClampedUtc(
  date: Date,
  months: number,
  anchorDay: number
): Date {
  const totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const clampedDay = Math.min(
    anchorDay,
    getLastDayOfMonthUtc(targetYear, targetMonth)
  );
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
}

function advanceDateUtc(
  date: Date,
  frequency: RecurrenceFrequency,
  anchorDay: number
): Date {
  switch (frequency) {
    case 'WEEKLY':
      return new Date(
        Date.UTC(
          date.getUTCFullYear(),
          date.getUTCMonth(),
          date.getUTCDate() + 7
        )
      );
    case 'BIWEEKLY':
      return new Date(
        Date.UTC(
          date.getUTCFullYear(),
          date.getUTCMonth(),
          date.getUTCDate() + 14
        )
      );
    case 'MONTHLY':
      return addMonthsClampedUtc(date, 1, anchorDay);
    case 'BIMONTHLY':
      return addMonthsClampedUtc(date, 2, anchorDay);
    case 'QUARTERLY':
      return addMonthsClampedUtc(date, 3, anchorDay);
    case 'SEMIANNUAL':
      return addMonthsClampedUtc(date, 6, anchorDay);
    case 'ANNUAL':
      return addMonthsClampedUtc(date, 12, anchorDay);
  }
}

function formatUtcDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateRecurrencePreviewDates(
  firstDueDate: string,
  recurrence: RecurrenceInput,
  referenceDate: Date = new Date()
): string[] {
  const parts = parseDateParts(firstDueDate);
  if (!parts) return [];

  const start = new Date(Date.UTC(parts.year, parts.month, parts.day));
  const anchorDay = parts.day;

  if (recurrence.endType === 'OCCURRENCE_COUNT') {
    const count = Math.max(
      1,
      Math.min(recurrence.maxOccurrences || 1, MAX_PREVIEW_OCCURRENCES)
    );
    const dates: string[] = [];
    let cursor = start;
    for (let i = 0; i < count; i++) {
      dates.push(formatUtcDateIso(cursor));
      cursor = advanceDateUtc(cursor, recurrence.frequency, anchorDay);
    }
    return dates;
  }

  let cutoff: Date;
  if (recurrence.endType === 'END_OF_YEAR') {
    cutoff = new Date(Date.UTC(start.getUTCFullYear(), 11, 31));
  } else if (
    recurrence.endType === 'UNTIL_MONTH' &&
    recurrence.endMonth &&
    recurrence.endYear
  ) {
    const monthIdx = recurrence.endMonth - 1;
    cutoff = new Date(
      Date.UTC(
        recurrence.endYear,
        monthIdx,
        getLastDayOfMonthUtc(recurrence.endYear, monthIdx)
      )
    );
  } else {
    const refUtc = new Date(
      Date.UTC(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate()
      )
    );
    const horizonAnchor = start.getTime() > refUtc.getTime() ? start : refUtc;
    cutoff = addMonthsClampedUtc(
      horizonAnchor,
      INDEFINITE_WINDOW_MONTHS,
      horizonAnchor.getUTCDate()
    );
  }

  const dates: string[] = [];
  let cursor = start;
  while (
    cursor.getTime() <= cutoff.getTime() &&
    dates.length < MAX_PREVIEW_OCCURRENCES
  ) {
    dates.push(formatUtcDateIso(cursor));
    cursor = advanceDateUtc(cursor, recurrence.frequency, anchorDay);
  }

  if (dates.length === 0) {
    dates.push(formatUtcDateIso(start));
  }

  return dates;
}

export function formatShortMonthYear(dateStr?: string | null): string {
  if (!dateStr) return '';
  try {
    const iso = dateStr.slice(0, 10);
    const formatted = format(parseISO(iso), 'MMM/yyyy', { locale: ptBR });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return '';
  }
}

export function formatRecurrenceHorizonLabel(
  recurrence: AccountRecurrenceSummary
): string {
  if (recurrence.status === 'CANCELLED') {
    return 'Encerrada';
  }
  if (recurrence.endType === 'INDEFINITE') {
    const until = formatShortMonthYear(recurrence.lastGeneratedDueDate);
    return until ? `Contínua (até ${until})` : 'Contínua';
  }
  if (recurrence.endType === 'END_OF_YEAR') {
    const until = formatShortMonthYear(recurrence.lastGeneratedDueDate);
    return until ? `Até ${until}` : 'Até o fim do ano';
  }
  if (
    recurrence.endType === 'UNTIL_MONTH' &&
    recurrence.endMonth &&
    recurrence.endYear
  ) {
    const month = MONTH_OPTIONS.find(m => m.value === recurrence.endMonth);
    return month ? `Até ${month.short}/${recurrence.endYear}` : 'Prazo definido';
  }
  if (recurrence.endType === 'OCCURRENCE_COUNT' && recurrence.maxOccurrences) {
    return `${recurrence.maxOccurrences} ocorrências`;
  }
  return '';
}

export interface GroupableAccount {
  id: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  nextUnpaidDueDate: string | null;
  recurrence?: AccountRecurrenceSummary | null;
  recurrenceOccurrenceIndex?: number | null;
}

export type AccountListEntry<TAccount extends GroupableAccount> =
  | {
      kind: 'single';
      key: string;
      account: TAccount;
    }
  | {
      kind: 'recurrence';
      key: string;
      recurrenceId: string;
      recurrence: AccountRecurrenceSummary;
      accounts: TAccount[];
      representative: TAccount;
      nextOpenAccount: TAccount | null;
      paidInView: number;
      pendingInView: number;
    };

export function groupAccountsByRecurrence<TAccount extends GroupableAccount>(
  accounts: TAccount[]
): AccountListEntry<TAccount>[] {
  const entries: AccountListEntry<TAccount>[] = [];
  const groupIndexByRecurrenceId = new Map<string, number>();

  for (const account of accounts) {
    const rec = account.recurrence;
    if (!rec) {
      entries.push({
        kind: 'single',
        key: account.id,
        account,
      });
      continue;
    }

    const existingIndex = groupIndexByRecurrenceId.get(rec.id);
    if (existingIndex === undefined) {
      groupIndexByRecurrenceId.set(rec.id, entries.length);
      entries.push({
        kind: 'recurrence',
        key: `recurrence:${rec.id}`,
        recurrenceId: rec.id,
        recurrence: rec,
        accounts: [account],
        representative: account,
        nextOpenAccount: account.status !== 'PAID' ? account : null,
        paidInView: account.status === 'PAID' ? 1 : 0,
        pendingInView: account.status !== 'PAID' ? 1 : 0,
      });
    } else {
      const group = entries[existingIndex];
      if (group.kind === 'recurrence') {
        group.accounts.push(account);
        if (account.status === 'PAID') {
          group.paidInView += 1;
        } else {
          group.pendingInView += 1;
          if (!group.nextOpenAccount) {
            group.nextOpenAccount = account;
          }
        }
      }
    }
  }

  for (const entry of entries) {
    if (entry.kind !== 'recurrence') continue;
    entry.accounts.sort((a, b) => {
      const idxA = a.recurrenceOccurrenceIndex ?? Number.MAX_SAFE_INTEGER;
      const idxB = b.recurrenceOccurrenceIndex ?? Number.MAX_SAFE_INTEGER;
      return idxA - idxB;
    });
    const nextOpen =
      entry.accounts.find(acc => acc.status !== 'PAID') ?? null;
    entry.nextOpenAccount = nextOpen;
    entry.representative = nextOpen ?? entry.accounts[0];
  }

  return entries;
}
