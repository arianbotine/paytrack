import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBatchContextKey,
  centsToAmount,
  sumBatchAmountCents,
  toggleBatchSelection,
  type BatchSelectableItem,
} from './batchSelection.ts';

const itemA: BatchSelectableItem = {
  accountId: 'acc-1',
  installmentId: 'inst-1',
  installmentNumber: 1,
  totalInstallments: 2,
  counterpartyName: 'Fornecedor A',
  dueDate: '2026-12-20',
  remainingAmount: 100.1,
};

const itemB: BatchSelectableItem = {
  accountId: 'acc-2',
  installmentId: 'inst-2',
  installmentNumber: 1,
  totalInstallments: 1,
  counterpartyName: 'Fornecedor B',
  dueDate: '2026-12-21',
  remainingAmount: 200.2,
};

describe('batchSelection utilities', () => {
  it('sums decimal amounts in integer cents without float drift', () => {
    const cents = sumBatchAmountCents([itemA, itemB]);
    assert.equal(cents, 30030);
    assert.equal(centsToAmount(cents), 300.3);
  });

  it('toggles items into and out of the selection map', () => {
    let selected = new Map<string, BatchSelectableItem>();
    selected = toggleBatchSelection(selected, itemA);
    assert.equal(selected.size, 1);
    assert.equal(selected.has('inst-1'), true);

    selected = toggleBatchSelection(selected, itemB);
    assert.equal(selected.size, 2);

    selected = toggleBatchSelection(selected, itemA);
    assert.equal(selected.size, 1);
    assert.equal(selected.has('inst-1'), false);
  });

  it('changes context key when organization, filter, search or sorting changes', () => {
    const base = buildBatchContextKey({
      organizationId: 'org-1',
      status: ['PENDING'],
      tagIds: [],
      installmentTagIds: [],
      search: 'energia',
      sortBy: 'amount',
      sortOrder: 'desc',
    });

    const otherOrg = buildBatchContextKey({
      organizationId: 'org-2',
      status: ['PENDING'],
      tagIds: [],
      installmentTagIds: [],
      search: 'energia',
      sortBy: 'amount',
      sortOrder: 'desc',
    });

    const otherSearch = buildBatchContextKey({
      organizationId: 'org-1',
      status: ['PENDING'],
      tagIds: [],
      installmentTagIds: [],
      search: 'agua',
      sortBy: 'amount',
      sortOrder: 'desc',
    });

    assert.notEqual(base, otherOrg);
    assert.notEqual(base, otherSearch);
  });
});
