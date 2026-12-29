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
  removableCount: number;
  canSchedule: boolean;
  canRemove: boolean;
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
    removableCount: 0,
    canSchedule: false,
    canRemove: false,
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
  let futureLinkedCount = 0;
  let removableCount = 0;

  for (const inst of installments) {
    const reminder = inst.calendarReminder;
    const isFutureOpen = inst.status !== 'PAID' && !inst.isOverdue;

    if (reminder) {
      alreadyLinkedCount += 1;
      if (isFutureOpen) {
        futureLinkedCount += 1;
        removableCount += 1;
      }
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
  const canRemove = removableCount > 0;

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
      removableCount,
      canSchedule: false,
      canRemove,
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
      removableCount,
      canSchedule: isActive && eligibleCount > 0,
      canRemove,
    };
  }

  if (futureLinkedCount > 0 && eligibleCount > 0) {
    return {
      kind: 'partial',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      removableCount,
      canSchedule: isActive,
      canRemove,
    };
  }

  if (futureLinkedCount > 0 && eligibleCount === 0) {
    return {
      kind: 'synced',
      eligibleCount,
      syncedCount,
      failedCount,
      reauthCount,
      skippedPaidCount,
      skippedOverdueCount,
      alreadyLinkedCount,
      removableCount,
      canSchedule: false,
      canRemove,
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
      removableCount,
      canSchedule: true,
      canRemove: false,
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
    removableCount,
    canSchedule: false,
    canRemove: false,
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

export type CalendarMenuActionKind =
  | 'schedule'
  | 'remove'
  | 'subscribe'
  | 'connect'
  | 'reconnect'
  | 'none';

export interface CalendarMenuAction {
  label: string;
  helperText?: string;
  disabled: boolean;
  action: CalendarMenuActionKind;
  color: 'primary' | 'warning' | 'action';
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

/**
 * Resolve a ação secundária (ou direta em `synced`) para remover os lembretes
 * futuros em aberto de uma conta do Google Calendar do usuário logado.
 */
export function getAccountCalendarRemoveAction(
  state: AccountCalendarState,
  calendarStatus?: GoogleCalendarStatusResponse
): CalendarMenuAction | null {
  if (
    !calendarStatus?.configured ||
    calendarStatus.status === 'DISCONNECTED' ||
    !state.canRemove ||
    state.removableCount <= 0
  ) {
    return null;
  }

  const count = state.removableCount;
  return {
    label: 'Remover do Google Calendar',
    helperText:
      count === 1
        ? 'Remove 1 lembrete futuro da sua agenda'
        : `Remove ${count} lembretes futuros da sua agenda`,
    disabled: false,
    action: 'remove',
    color: 'warning',
  };
}

/**
 * Resolve o item de menu do Google Calendar para uma conta comum, garantindo
 * isonomia de exibição sempre que a integração estiver configurada.
 */
export function getAccountCalendarMenuAction(
  state: AccountCalendarState,
  calendarStatus?: GoogleCalendarStatusResponse
): CalendarMenuAction | null {
  if (!calendarStatus?.configured) {
    return null;
  }

  if (calendarStatus.status === 'DISCONNECTED') {
    return {
      label: 'Conectar Google Calendar',
      helperText: 'Conecte sua conta para receber lembretes',
      disabled: false,
      action: 'connect',
      color: 'action',
    };
  }

  if (
    calendarStatus.status === 'REAUTH_REQUIRED' ||
    state.kind === 'reauth_required'
  ) {
    return {
      label: 'Reconectar Google Calendar',
      helperText: 'Sua conexão expirou; reconecte em Integrações',
      disabled: false,
      action: 'reconnect',
      color: 'warning',
    };
  }

  if (state.kind === 'available') {
    return {
      label: 'Adicionar ao Google Calendar',
      disabled: false,
      action: 'schedule',
      color: 'primary',
    };
  }

  if (state.kind === 'partial') {
    const synced = state.syncedCount;
    const eligible = state.eligibleCount;
    return {
      label: 'Sincronizar parcelas restantes',
      helperText: `${synced} na agenda · ${eligible} ${pluralize(eligible, 'futura elegível', 'futuras elegíveis')}`,
      disabled: false,
      action: 'schedule',
      color: 'primary',
    };
  }

  if (state.kind === 'error') {
    const failed = state.failedCount;
    const eligible = state.eligibleCount;
    if (state.canSchedule && eligible > 0) {
      return {
        label: 'Sincronizar parcelas restantes',
        helperText: `${failed} com falha · ${eligible} ${pluralize(eligible, 'futura elegível', 'futuras elegíveis')}`,
        disabled: false,
        action: 'schedule',
        color: 'warning',
      };
    }
    return {
      label: 'Google Calendar',
      helperText: `${failed} ${pluralize(failed, 'lembrete com falha', 'lembretes com falha')}. Expanda para reenviar`,
      disabled: true,
      action: 'none',
      color: 'warning',
    };
  }

  if (state.kind === 'synced') {
    const removeAction = getAccountCalendarRemoveAction(state, calendarStatus);
    if (removeAction) {
      return removeAction;
    }
    return {
      label: 'Google Calendar',
      helperText: 'Todas as parcelas futuras já estão na sua agenda',
      disabled: true,
      action: 'none',
      color: 'action',
    };
  }

  const paid = state.skippedPaidCount;
  const overdue = state.skippedOverdueCount;
  let helperText = 'Nenhuma parcela futura em aberto disponível';
  if (paid > 0 && overdue > 0) {
    helperText = `Nenhuma parcela futura (${paid} ${pluralize(paid, 'paga', 'pagas')}, ${overdue} ${pluralize(overdue, 'vencida', 'vencidas')})`;
  } else if (paid > 0) {
    helperText = 'Todas as parcelas já estão quitadas';
  } else if (overdue > 0) {
    helperText = 'Apenas parcelas a vencer podem ser adicionadas';
  }

  return {
    label: 'Adicionar ao Google Calendar',
    helperText,
    disabled: true,
    action: 'none',
    color: 'action',
  };
}

/**
 * Resolve o item principal de menu do Google Calendar para uma série recorrente
 * quando ainda não há inscrição ativa ou quando a conexão exige ação.
 */
export function getRecurrenceCalendarMenuAction(
  state: RecurrenceCalendarState,
  recurrenceStatus: 'ACTIVE' | 'CANCELLED',
  calendarStatus?: GoogleCalendarStatusResponse
): CalendarMenuAction | null {
  if (!calendarStatus?.configured) {
    return null;
  }

  if (state.isSubscribed) {
    return null;
  }

  if (calendarStatus.status === 'DISCONNECTED') {
    return {
      label: 'Conectar Google Calendar',
      helperText: 'Conecte sua conta para receber lembretes',
      disabled: false,
      action: 'connect',
      color: 'action',
    };
  }

  if (
    calendarStatus.status === 'REAUTH_REQUIRED' ||
    state.kind === 'reauth_required'
  ) {
    return {
      label: 'Reconectar Google Calendar',
      helperText: 'Sua conexão expirou; reconecte em Integrações',
      disabled: false,
      action: 'reconnect',
      color: 'warning',
    };
  }

  if (recurrenceStatus === 'CANCELLED') {
    return {
      label: 'Ativar lembretes no Google Calendar',
      helperText: 'Séries canceladas não aceitam novos lembretes',
      disabled: true,
      action: 'none',
      color: 'action',
    };
  }

  if (state.canSubscribe) {
    return {
      label: 'Ativar lembretes no Google Calendar',
      disabled: false,
      action: 'subscribe',
      color: 'primary',
    };
  }

  return null;
}
