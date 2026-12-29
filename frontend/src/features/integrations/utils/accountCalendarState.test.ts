import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deriveAccountCalendarState,
  deriveRecurrenceCalendarState,
  getAccountCalendarMenuAction,
  getAccountCalendarRemoveAction,
  getRecurrenceCalendarMenuAction,
} from './accountCalendarState.ts';
import type { GoogleCalendarStatusResponse } from '../services/integrationsService.ts';

const activeStatus: GoogleCalendarStatusResponse = {
  configured: true,
  connected: true,
  status: 'ACTIVE',
  googleEmail: 'user@gmail.com',
  calendarName: 'PayTrack — Vencimentos',
  calendarColor: null,
  timeZone: 'America/Sao_Paulo',
  defaultReminderHour: '09:00',
  defaultOffsetsMinutes: [1440],
  defaultMethod: 'POPUP',
  autoEnableOnCreate: false,
  lastError: null,
};

const subscription = {
  id: 'sub-1',
  recurrenceId: 'rec-1',
  reminderHour: '09:00',
  offsetsMinutes: [1440],
  method: 'POPUP' as const,
  createdAt: '2026-12-28T00:00:00.000Z',
  updatedAt: '2026-12-28T00:00:00.000Z',
};

describe('deriveRecurrenceCalendarState', () => {
  it('retorna hidden quando Google Calendar está desconectado', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      { ...activeStatus, connected: false, status: 'DISCONNECTED' }
    );

    assert.equal(state.kind, 'hidden');
    assert.equal(state.canSubscribe, false);
  });

  it('permite inscrição quando série está ACTIVE e usuário está conectado', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [
        { id: 'i1', status: 'PAID', isOverdue: false },
        { id: 'i2', status: 'PENDING', isOverdue: false },
      ],
      activeStatus
    );

    assert.equal(state.kind, 'unsubscribed');
    assert.equal(state.canSubscribe, true);
    assert.equal(state.eligibleFutureCount, 1);
  });

  it('retorna hidden para série CANCELLED sem assinatura nem alertas', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'CANCELLED', calendarSubscription: null },
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      activeStatus
    );

    assert.equal(state.kind, 'hidden');
    assert.equal(state.canSubscribe, false);
  });

  it('retorna synced quando inscrito e todas as futuras estão sincronizadas', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: subscription },
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
      ],
      activeStatus
    );

    assert.equal(state.kind, 'synced');
    assert.equal(state.canUnsubscribe, true);
    assert.equal(state.canSyncPending, false);
  });

  it('retorna error e habilita sincronizar pendentes quando há ocorrência FAILED', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: subscription },
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'FAILED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: 'Rate limit',
          },
        },
      ],
      activeStatus
    );

    assert.equal(state.kind, 'error');
    assert.equal(state.failedCount, 1);
    assert.equal(state.canSyncPending, true);
    assert.equal(state.canUnsubscribe, true);
  });
});

describe('getAccountCalendarMenuAction', () => {
  it('retorna null quando integração não está configurada', () => {
    const status = { ...activeStatus, configured: false, status: 'DISCONNECTED' as const };
    const state = deriveAccountCalendarState([], status);
    assert.equal(getAccountCalendarMenuAction(state, status), null);
  });

  it('retorna ação de conectar quando DISCONNECTED', () => {
    const status = { ...activeStatus, connected: false, status: 'DISCONNECTED' as const };
    const state = deriveAccountCalendarState(
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      status
    );
    const action = getAccountCalendarMenuAction(state, status);
    assert.deepEqual(action, {
      label: 'Conectar Google Calendar',
      helperText: 'Conecte sua conta para receber lembretes',
      disabled: false,
      action: 'connect',
      color: 'action',
    });
  });

  it('retorna ação de reconectar quando conexão está REAUTH_REQUIRED', () => {
    const status = { ...activeStatus, status: 'REAUTH_REQUIRED' as const };
    const state = deriveAccountCalendarState(
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      status
    );
    const action = getAccountCalendarMenuAction(state, status);
    assert.equal(action?.action, 'reconnect');
    assert.equal(action?.disabled, false);
    assert.equal(action?.color, 'warning');
  });

  it('retorna ação de agendar quando disponível', () => {
    const state = deriveAccountCalendarState(
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      activeStatus
    );
    const action = getAccountCalendarMenuAction(state, activeStatus);
    assert.equal(action?.action, 'schedule');
    assert.equal(action?.label, 'Adicionar ao Google Calendar');
    assert.equal(action?.disabled, false);
  });

  it('retorna resumo de sincronizadas e elegíveis quando parcial', () => {
    const state = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
        { id: 'i2', status: 'PENDING', isOverdue: false },
      ],
      activeStatus
    );
    const action = getAccountCalendarMenuAction(state, activeStatus);
    assert.equal(action?.action, 'schedule');
    assert.equal(action?.label, 'Sincronizar parcelas restantes');
    assert.equal(action?.helperText, '1 na agenda · 1 futura elegível');
  });

  it('retorna ação ativa de remoção quando todas as futuras já estão na agenda', () => {
    const state = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
      ],
      activeStatus
    );
    assert.equal(state.kind, 'synced');
    assert.equal(state.canRemove, true);
    assert.equal(state.removableCount, 1);

    const action = getAccountCalendarMenuAction(state, activeStatus);
    assert.equal(action?.disabled, false);
    assert.equal(action?.action, 'remove');
    assert.equal(action?.label, 'Remover do Google Calendar');
    assert.equal(action?.helperText, 'Remove 1 lembrete futuro da sua agenda');
  });

  it('separa vínculos históricos (pagos ou vencidos) de futuros removíveis', () => {
    const historicalWithEligible = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PAID',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
        { id: 'i2', status: 'PENDING', isOverdue: false },
      ],
      activeStatus
    );
    assert.equal(historicalWithEligible.kind, 'available');
    assert.equal(historicalWithEligible.canRemove, false);
    assert.equal(historicalWithEligible.removableCount, 0);
    assert.equal(
      getAccountCalendarRemoveAction(historicalWithEligible, activeStatus),
      null
    );

    const historicalOnly = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PAID',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
        {
          id: 'i2',
          status: 'PENDING',
          isOverdue: true,
          calendarReminder: {
            id: 'r2',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
      ],
      activeStatus
    );
    assert.equal(historicalOnly.kind, 'ineligible');
    assert.equal(historicalOnly.canRemove, false);
    assert.equal(
      getAccountCalendarRemoveAction(historicalOnly, activeStatus),
      null
    );
  });

  it('habilita remoção secundária em partial, error e reauth_required com futuros vinculados', () => {
    const partialState = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
        {
          id: 'i2',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r2',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        },
        { id: 'i3', status: 'PENDING', isOverdue: false },
      ],
      activeStatus
    );
    const partialRemove = getAccountCalendarRemoveAction(
      partialState,
      activeStatus
    );
    assert.equal(partialRemove?.action, 'remove');
    assert.equal(
      partialRemove?.helperText,
      'Remove 2 lembretes futuros da sua agenda'
    );

    const reauthStatus = { ...activeStatus, status: 'REAUTH_REQUIRED' as const };
    const reauthState = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'REAUTH_REQUIRED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: 'expired',
          },
        },
      ],
      reauthStatus
    );
    assert.equal(reauthState.canRemove, true);
    assert.equal(
      getAccountCalendarRemoveAction(reauthState, reauthStatus)?.action,
      'remove'
    );
  });

  it('retorna erro desabilitado quando não há parcelas elegíveis para agendar', () => {
    const state = deriveAccountCalendarState(
      [
        {
          id: 'i1',
          status: 'PENDING',
          isOverdue: false,
          calendarReminder: {
            id: 'r1',
            syncStatus: 'FAILED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: 'timeout',
          },
        },
      ],
      activeStatus
    );
    const action = getAccountCalendarMenuAction(state, activeStatus);
    assert.equal(action?.disabled, true);
    assert.equal(action?.helperText, '1 lembrete com falha. Expanda para reenviar');
  });

  it('explica corretamente contas inelegíveis (pagas, vencidas e mistas)', () => {
    const onlyPaid = deriveAccountCalendarState(
      [{ id: 'i1', status: 'PAID', isOverdue: false }],
      activeStatus
    );
    assert.equal(
      getAccountCalendarMenuAction(onlyPaid, activeStatus)?.helperText,
      'Todas as parcelas já estão quitadas'
    );

    const onlyOverdue = deriveAccountCalendarState(
      [{ id: 'i1', status: 'PENDING', isOverdue: true }],
      activeStatus
    );
    assert.equal(
      getAccountCalendarMenuAction(onlyOverdue, activeStatus)?.helperText,
      'Apenas parcelas a vencer podem ser adicionadas'
    );

    const mixed = deriveAccountCalendarState(
      [
        { id: 'i1', status: 'PAID', isOverdue: false },
        { id: 'i2', status: 'PENDING', isOverdue: true },
        { id: 'i3', status: 'PARTIAL', isOverdue: true },
      ],
      activeStatus
    );
    assert.equal(
      getAccountCalendarMenuAction(mixed, activeStatus)?.helperText,
      'Nenhuma parcela futura (1 paga, 2 vencidas)'
    );
  });
});

describe('getRecurrenceCalendarMenuAction', () => {
  it('retorna null quando não configurado ou quando já inscrito', () => {
    const unconfigured = { ...activeStatus, configured: false, status: 'DISCONNECTED' as const };
    const stateUnconf = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [],
      unconfigured
    );
    assert.equal(
      getRecurrenceCalendarMenuAction(stateUnconf, 'ACTIVE', unconfigured),
      null
    );

    const stateSub = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: subscription },
      [],
      activeStatus
    );
    assert.equal(
      getRecurrenceCalendarMenuAction(stateSub, 'ACTIVE', activeStatus),
      null
    );
  });

  it('exibe conectar/reconectar quando conexão não está ativa', () => {
    const disconnected = { ...activeStatus, connected: false, status: 'DISCONNECTED' as const };
    const stateDisc = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [],
      disconnected
    );
    assert.equal(
      getRecurrenceCalendarMenuAction(stateDisc, 'ACTIVE', disconnected)?.action,
      'connect'
    );

    const reauth = { ...activeStatus, status: 'REAUTH_REQUIRED' as const };
    const stateReauth = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [],
      reauth
    );
    assert.equal(
      getRecurrenceCalendarMenuAction(stateReauth, 'ACTIVE', reauth)?.action,
      'reconnect'
    );
  });

  it('desabilita série CANCELLED com explicação clara', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'CANCELLED', calendarSubscription: null },
      [],
      activeStatus
    );
    const action = getRecurrenceCalendarMenuAction(state, 'CANCELLED', activeStatus);
    assert.equal(action?.disabled, true);
    assert.equal(action?.action, 'none');
    assert.equal(action?.helperText, 'Séries canceladas não aceitam novos lembretes');
  });

  it('habilita inscrição quando série ACTIVE e conexão ACTIVE', () => {
    const state = deriveRecurrenceCalendarState(
      { status: 'ACTIVE', calendarSubscription: null },
      [{ id: 'i1', status: 'PENDING', isOverdue: false }],
      activeStatus
    );
    const action = getRecurrenceCalendarMenuAction(state, 'ACTIVE', activeStatus);
    assert.equal(action?.disabled, false);
    assert.equal(action?.action, 'subscribe');
  });
});
