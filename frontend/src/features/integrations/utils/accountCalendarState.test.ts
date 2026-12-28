import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveRecurrenceCalendarState } from './accountCalendarState.ts';
import type { GoogleCalendarStatusResponse } from '../services/integrationsService.ts';

const activeStatus: GoogleCalendarStatusResponse = {
  configured: true,
  connected: true,
  status: 'ACTIVE',
  googleEmail: 'user@gmail.com',
  calendarName: 'PayTrack — Vencimentos',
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
