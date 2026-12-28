import type {
  CalendarReminderSummary,
  GoogleCalendarStatusResponse,
  RecurrenceCalendarSubscriptionSummary,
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

export type RecurrenceCalendarStateKind =
  | 'hidden'
  | 'unsubscribed'
  | 'synced'
  | 'pending'
  | 'error'
  | 'reauth_required';

export interface RecurrenceCalendarState {
  kind: RecurrenceCalendarStateKind;
  isSubscribed: boolean;
  eligibleFutureCount: number;
  syncedCount: number;
  pendingCount: number;
  failedCount: number;
  reauthCount: number;
  missingCount: number;
  canSubscribe: boolean;
  canSyncPending: boolean;
  canUnsubscribe: boolean;
}

/**
 * Deriva o estado da inscrição do usuário no Google Calendar para uma série
 * recorrente a partir do resumo da série e das ocorrências carregadas.
 */
export function deriveRecurrenceCalendarState(
  recurrence: {
    status: 'ACTIVE' | 'CANCELLED';
    calendarSubscription?: RecurrenceCalendarSubscriptionSummary | null;
  },
  installments: readonly AccountInstallmentCalendarInput[],
  calendarStatus?: GoogleCalendarStatusResponse
): RecurrenceCalendarState {
  const hidden: RecurrenceCalendarState = {
    kind: 'hidden',
    isSubscribed: false,
    eligibleFutureCount: 0,
    syncedCount: 0,
    pendingCount: 0,
    failedCount: 0,
    reauthCount: 0,
    missingCount: 0,
    canSubscribe: false,
    canSyncPending: false,
    canUnsubscribe: false,
  };

  if (
    !calendarStatus ||
    !calendarStatus.configured ||
    calendarStatus.status === 'DISCONNECTED'
  ) {
    return hidden;
  }

  const isSubscribed = Boolean(recurrence.calendarSubscription);
  const isActiveSeries = recurrence.status === 'ACTIVE';
  const isActiveConnection = calendarStatus.status === 'ACTIVE';

  let eligibleFutureCount = 0;
  let syncedCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let reauthCount = 0;
  let missingCount = 0;

  for (const inst of installments) {
    const reminder = inst.calendarReminder;
    const isFutureOpen = inst.status !== 'PAID' && !inst.isOverdue;

    if (reminder) {
      if (reminder.syncStatus === 'SYNCED') syncedCount += 1;
      else if (reminder.syncStatus === 'PENDING') pendingCount += 1;
      else if (reminder.syncStatus === 'FAILED') failedCount += 1;
      else if (reminder.syncStatus === 'REAUTH_REQUIRED') reauthCount += 1;
    }

    if (isFutureOpen) {
      eligibleFutureCount += 1;
      if (!reminder) {
        missingCount += 1;
      }
    }
  }

  const hasUnsyncedFuture =
    failedCount > 0 || pendingCount > 0 || missingCount > 0;

  if (reauthCount > 0 || (isSubscribed && calendarStatus.status === 'REAUTH_REQUIRED')) {
    return {
      kind: 'reauth_required',
      isSubscribed,
      eligibleFutureCount,
      syncedCount,
      pendingCount,
      failedCount,
      reauthCount,
      missingCount,
      canSubscribe: false,
      canSyncPending: false,
      canUnsubscribe: isSubscribed,
    };
  }

  if (failedCount > 0) {
    return {
      kind: 'error',
      isSubscribed,
      eligibleFutureCount,
      syncedCount,
      pendingCount,
      failedCount,
      reauthCount,
      missingCount,
      canSubscribe: !isSubscribed && isActiveSeries && isActiveConnection,
      canSyncPending: isSubscribed && isActiveSeries && isActiveConnection,
      canUnsubscribe: isSubscribed,
    };
  }

  if (isSubscribed) {
    return {
      kind: pendingCount > 0 || missingCount > 0 ? 'pending' : 'synced',
      isSubscribed: true,
      eligibleFutureCount,
      syncedCount,
      pendingCount,
      failedCount,
      reauthCount,
      missingCount,
      canSubscribe: false,
      canSyncPending: isActiveSeries && isActiveConnection && hasUnsyncedFuture,
      canUnsubscribe: true,
    };
  }

  if (isActiveSeries && isActiveConnection) {
    return {
      kind: 'unsubscribed',
      isSubscribed: false,
      eligibleFutureCount,
      syncedCount,
      pendingCount,
      failedCount,
      reauthCount,
      missingCount,
      canSubscribe: true,
      canSyncPending: false,
      canUnsubscribe: false,
    };
  }

  return hidden;
}
