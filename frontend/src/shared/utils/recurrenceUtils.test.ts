import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateRecurrencePreviewDates,
  groupAccountsByRecurrence,
  type AccountRecurrenceSummary,
} from './recurrenceUtils.ts';

describe('recurrenceUtils', () => {
  it('gera prévia mensal até o fim do ano preservando dia 31', () => {
    const dates = generateRecurrencePreviewDates('2027-01-31', {
      frequency: 'MONTHLY',
      endType: 'END_OF_YEAR',
    });

    assert.equal(dates.length, 12);
    assert.equal(dates[1], '2027-02-28');
    assert.equal(dates[2], '2027-03-31');
    assert.equal(dates[11], '2027-12-31');
  });

  it('gera prévia quinzenal até mês específico', () => {
    const dates = generateRecurrencePreviewDates('2027-01-05', {
      frequency: 'BIWEEKLY',
      endType: 'UNTIL_MONTH',
      endMonth: 2,
      endYear: 2027,
    });

    assert.deepEqual(dates, [
      '2027-01-05',
      '2027-01-19',
      '2027-02-02',
      '2027-02-16',
    ]);
  });

  it('agrupa contas da mesma série recorrente mantendo contas avulsas separadas', () => {
    const recurrence: AccountRecurrenceSummary = {
      id: 'rec-1',
      frequency: 'MONTHLY',
      endType: 'END_OF_YEAR',
      anchorDay: 10,
      startDueDate: '2027-01-10',
      status: 'ACTIVE',
      generatedCount: 2,
      lastGeneratedDueDate: '2027-02-10',
    };

    const grouped = groupAccountsByRecurrence([
      {
        id: 'acc-1',
        amount: 500,
        status: 'PAID',
        nextUnpaidDueDate: null,
        recurrence,
        recurrenceOccurrenceIndex: 1,
      },
      {
        id: 'acc-single',
        amount: 120,
        status: 'PENDING',
        nextUnpaidDueDate: '2027-01-15',
      },
      {
        id: 'acc-2',
        amount: 500,
        status: 'PENDING',
        nextUnpaidDueDate: '2027-02-10',
        recurrence,
        recurrenceOccurrenceIndex: 2,
      },
    ]);

    assert.equal(grouped.length, 2);
    assert.equal(grouped[0].kind, 'recurrence');
    if (grouped[0].kind === 'recurrence') {
      assert.equal(grouped[0].accounts.length, 2);
      assert.equal(grouped[0].representative.id, 'acc-2');
      assert.equal(grouped[0].paidInView, 1);
      assert.equal(grouped[0].pendingInView, 1);
    }
    assert.equal(grouped[1].kind, 'single');
  });
});
