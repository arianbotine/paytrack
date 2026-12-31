import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeCalendarAlertSummary,
  deduplicateEligibleAccountsForCalendarSync,
  filterDueAlerts,
  isAlertEligibleForCalendarSync,
} from './alertPresentation.ts';
import type { DueAlertItem } from '../types/index.ts';

function buildAlert(overrides: Partial<DueAlertItem> = {}): DueAlertItem {
  return {
    notificationId: 'PAYABLE:inst-1:2026-12-31',
    accountType: 'PAYABLE',
    installmentId: 'inst-1',
    accountId: 'acc-1',
    counterpartyId: 'cp-1',
    counterpartyName: 'Fornecedor Teste',
    categoryName: 'Serviços',
    tags: [],
    dueDate: '2026-12-31',
    daysUntilDue: 0,
    isOverdue: false,
    pendingAmount: 250,
    amount: 250,
    paidAmount: 0,
    receivedAmount: null,
    installmentNumber: 1,
    totalInstallments: 1,
    status: 'PENDING',
    calendarReminder: null,
    accountEligibleFutureInstallmentsCount: 1,
    ...overrides,
  };
}

describe('alertPresentation — Google Calendar helpers', () => {
  it('identifica elegibilidade apenas para alertas de hoje ou futuros sem vínculo', () => {
    assert.equal(
      isAlertEligibleForCalendarSync(
        buildAlert({ daysUntilDue: -1, isOverdue: true })
      ),
      false
    );
    assert.equal(
      isAlertEligibleForCalendarSync(buildAlert({ daysUntilDue: 0 })),
      true
    );
    assert.equal(
      isAlertEligibleForCalendarSync(buildAlert({ daysUntilDue: 5 })),
      true
    );
    assert.equal(
      isAlertEligibleForCalendarSync(
        buildAlert({
          daysUntilDue: 2,
          calendarReminder: {
            id: 'rem-1',
            syncStatus: 'SYNCED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: null,
          },
        })
      ),
      false
    );
    assert.equal(
      isAlertEligibleForCalendarSync(
        buildAlert({
          daysUntilDue: 2,
          calendarReminder: {
            id: 'rem-2',
            syncStatus: 'FAILED',
            reminderHour: '09:00',
            offsetsMinutes: [1440],
            method: 'POPUP',
            lastError: 'Erro',
          },
        })
      ),
      false
    );
  });

  it('calcula resumo de sincronizados, pendentes, falhas, vencidos e contas únicas elegíveis', () => {
    const alerts: DueAlertItem[] = [
      buildAlert({
        notificationId: '1',
        accountId: 'acc-1',
        installmentId: 'i-1',
        daysUntilDue: -2,
        isOverdue: true,
        calendarReminder: null,
      }),
      buildAlert({
        notificationId: '2',
        accountId: 'acc-2',
        installmentId: 'i-2',
        daysUntilDue: 0,
        calendarReminder: {
          id: 'rem-1',
          syncStatus: 'SYNCED',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: 'POPUP',
          lastError: null,
        },
      }),
      buildAlert({
        notificationId: '3',
        accountId: 'acc-3',
        installmentId: 'i-3',
        daysUntilDue: 1,
        calendarReminder: null,
      }),
      buildAlert({
        notificationId: '4',
        accountId: 'acc-3',
        installmentId: 'i-4',
        daysUntilDue: 4,
        calendarReminder: null,
      }),
      buildAlert({
        notificationId: '5',
        accountType: 'RECEIVABLE',
        accountId: 'rec-1',
        installmentId: 'r-1',
        daysUntilDue: 2,
        calendarReminder: {
          id: 'rem-2',
          syncStatus: 'FAILED',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: 'POPUP',
          lastError: 'Timeout',
        },
      }),
    ];

    assert.deepEqual(computeCalendarAlertSummary(alerts), {
      syncedCount: 1,
      pendingCount: 2,
      failedCount: 1,
      reauthCount: 0,
      overdueCount: 1,
      eligibleAccountCount: 1,
    });
  });

  it('deduplica contas elegíveis para lote misto mantendo o vencimento mais próximo e o maior count', () => {
    const alerts: DueAlertItem[] = [
      buildAlert({
        notificationId: 'p-later',
        accountType: 'PAYABLE',
        accountId: 'pay-1',
        counterpartyName: 'Aluguel',
        dueDate: '2027-01-10',
        daysUntilDue: 10,
        installmentNumber: 4,
        totalInstallments: 12,
        accountEligibleFutureInstallmentsCount: 8,
      }),
      buildAlert({
        notificationId: 'p-earlier',
        accountType: 'PAYABLE',
        accountId: 'pay-1',
        counterpartyName: 'Aluguel',
        dueDate: '2027-01-02',
        daysUntilDue: 2,
        installmentNumber: 3,
        totalInstallments: 12,
        accountEligibleFutureInstallmentsCount: 10,
      }),
      buildAlert({
        notificationId: 'r-same-id',
        accountType: 'RECEIVABLE',
        accountId: 'pay-1',
        counterpartyName: 'Cliente XYZ',
        dueDate: '2027-01-05',
        daysUntilDue: 5,
        paidAmount: null,
        receivedAmount: 0,
        accountEligibleFutureInstallmentsCount: 1,
      }),
      buildAlert({
        notificationId: 'overdue-ignored',
        accountId: 'pay-9',
        daysUntilDue: -1,
        isOverdue: true,
      }),
    ];

    const deduped = deduplicateEligibleAccountsForCalendarSync(alerts);
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0].key, 'PAYABLE:pay-1');
    assert.equal(deduped[0].nextDueDate, '2027-01-02');
    assert.equal(deduped[0].installmentNumber, 3);
    assert.equal(deduped[0].eligibleFutureInstallmentsCount, 10);
    assert.equal(deduped[0].alertCountInWindow, 2);
    assert.equal(deduped[1].key, 'RECEIVABLE:pay-1');
    assert.equal(deduped[1].eligibleFutureInstallmentsCount, 1);
  });

  it('filtra apenas alertas pendentes de agenda quando calendarFilter=PENDING_CALENDAR', () => {
    const alerts: DueAlertItem[] = [
      buildAlert({
        notificationId: '1',
        accountId: 'acc-1',
        daysUntilDue: 0,
        counterpartyName: 'Alpha',
      }),
      buildAlert({
        notificationId: '2',
        accountId: 'acc-2',
        daysUntilDue: -1,
        isOverdue: true,
        counterpartyName: 'Beta',
      }),
      buildAlert({
        notificationId: '3',
        accountId: 'acc-3',
        daysUntilDue: 2,
        counterpartyName: 'Gamma',
        calendarReminder: {
          id: 'rem-1',
          syncStatus: 'SYNCED',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: 'POPUP',
          lastError: null,
        },
      }),
    ];

    const pendingOnly = filterDueAlerts(alerts, 'ALL', '', 'PENDING_CALENDAR');
    assert.equal(pendingOnly.length, 1);
    assert.equal(pendingOnly[0].counterpartyName, 'Alpha');
  });
});
