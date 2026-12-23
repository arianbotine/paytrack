import type {
  CalendarReminderSummary,
  GoogleCalendarStatusResponse,
} from '../services/integrationsService';

export interface AccountInstallmentCalendarInput {
  id: string;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  isOverdue?: boolean;
  calendarReminder?: CalendarReminderSummary;
}

export type AccountCalendarStateKind =
  | 'hidden'
  | 'synced'
  | 'partial'
  | 'error'
  | 'reauth_required'
  | 'available'
  | 'ineligible';

export interface AccountCalendarState {
  kind: AccountCalendarStateKind;
  eligibleCount: number;
  syncedCount: number;
  failedCount: number;
  reauthCount: number;
  skippedPaidCount: number;
  skippedOverdueCount: number;
  alreadyLinkedCount: number;
  canSchedule: boolean;
}

/**
 * Deriva o estado agregado da integração do Google Calendar no nível da conta
 * para o usuário autenticado usando os dados de parcela já retornados pela API.
 */
export function deriveAccountCalendarState(
  installments: readonly AccountInstallmentCalendarInput[],
  calendarStatus?: GoogleCalendarStatusResponse
): AccountCalendarState {
  const empty: AccountCalendarState = {
    kind: 'hidden',
    eligibleCount: 0,
    syncedCount: 0,
    failedCount: 0,
    reauthCount: 0,
    skippedPaidCount: 0,
    skippedOverdueCount: 0,
    alreadyLinkedCount: 0,
    canSchedule: false,
  };

  if (
    !calendarStatus ||
    !calendarStatus.configured ||
    calendarStatus.status === 'DISCONNECTED'
  ) {
    return empty;
  }

  let eligibleCount = 0;
  let syncedCount = 0;
  let failedCount = 0;
  let reauthCount = 0;
  let skippedPaidCount = 0;
  let skippedOverdueCount = 0;
  let alreadyLinkedCount = 0;

  for (const inst of installments) {
    const reminder = inst.calendarReminder;
    if (reminder) {
      alreadyLinkedCount += 1;
      if (reminder.syncStatus === 'SYNCED') syncedCount += 1;
      else if (reminder.syncStatus === 'FAILED') failedCount += 1;
      else if (reminder.syncStatus === 'REAUTH_REQUIRED') reauthCount += 1;
    }

    if (inst.status === 'PAID') {
      skippedPaidCount += 1;
      continue;
    }
    if (reminder) {
      continue;
    }
    if (inst.isOverdue) {
      skippedOverdueCount += 1;
      continue;
    }
    eligibleCount += 1;
  }

  const isActive = calendarStatus.status === 'ACTIVE';

  if (reauthCount > 0) {
    return {
      kind: 'reauth_required',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      canSchedule: false,
    };
  }

  if (failedCount > 0) {
    return {
      kind: 'error',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      canSchedule: isActive && eligibleCount > 0,
    };
  }

  if (alreadyLinkedCount > 0 && eligibleCount > 0) {
    return {
      kind: 'partial',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      canSchedule: isActive,
    };
  }

  if (alreadyLinkedCount > 0 && eligibleCount === 0) {
    return {
      kind: 'synced',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      canSchedule: false,
    };
  }

  if (isActive && eligibleCount > 0) {
    return {
      kind: 'available',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      canSchedule: true,
    };
  }

  return {
    kind: 'ineligible',
    eligibleCount,
    syncedCount,
    failedCount,
    reauthCount,
    skippedPaidCount,
    skippedOverdueCount,
    alreadyLinkedCount,
    canSchedule: false,
  };
}
