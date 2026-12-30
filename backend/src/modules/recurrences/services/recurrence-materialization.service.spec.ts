import { describe, expect, it, vi } from 'vitest';
import {
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceStatus,
} from '../../../infrastructure/database/prisma-client';
import { RecurrenceScheduleCalculator } from '../domain/recurrence-schedule.calculator';
import { RecurrenceMaterializationService } from './recurrence-materialization.service';

describe('RecurrenceMaterializationService', () => {
  const calculator = new RecurrenceScheduleCalculator();

  function createService(repoOverrides: Record<string, unknown> = {}) {
    const repo = {
      findDueIndefiniteSeries: vi.fn().mockResolvedValue([]),
      lockSeriesRow: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue(null),
      createMaterializedOccurrencesBatch: vi.fn(
        async (inputs: unknown[]) => inputs.length
      ),
      updateGenerationPointers: vi.fn().mockResolvedValue({}),
      ...repoOverrides,
    };

    const txManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
      runBatch: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };

    const service = new RecurrenceMaterializationService(
      repo as never,
      txManager as never,
      calculator
    );

    return { service, repo, txManager };
  }

  it('retorna zero imediatamente quando não há séries contínuas defasadas', async () => {
    const { service, txManager } = createService();
    const result = await service.ensureUpToDate('org-1', {
      referenceDate: new Date('2027-01-10T00:00:00.000Z'),
    });

    expect(result).toEqual({ generatedCount: 0, updatedSeriesCount: 0 });
    expect(txManager.run).not.toHaveBeenCalled();
  });

  it('materializa ocorrências faltantes até o horizonte e atualiza ponteiros', async () => {
    const activeSeries = {
      id: 'rec-1',
      organizationId: 'org-1',
      accountType: RecurrenceAccountType.PAYABLE,
      vendorId: 'vendor-1',
      customerId: null,
      categoryId: 'cat-1',
      amount: 1200,
      notes: 'Aluguel',
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: 10,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: 6,
      lastGeneratedDueDate: new Date('2027-06-10T00:00:00.000Z'),
      nextOccurrenceDate: new Date('2027-07-10T00:00:00.000Z'),
      tags: [{ tagId: 'tag-1' }],
    };

    const { service, repo } = createService({
      findDueIndefiniteSeries: vi.fn().mockResolvedValue([activeSeries]),
      findById: vi.fn().mockResolvedValue(activeSeries),
    });

    const result = await service.ensureUpToDate('org-1', {
      accountType: RecurrenceAccountType.PAYABLE,
      referenceDate: new Date('2027-03-15T00:00:00.000Z'),
    });

    expect(result).toEqual({ generatedCount: 3, updatedSeriesCount: 1 });
    expect(repo.lockSeriesRow).toHaveBeenCalledWith(
      'rec-1',
      'org-1',
      expect.anything()
    );
    expect(repo.createMaterializedOccurrencesBatch).toHaveBeenCalledTimes(1);
    expect(
      repo.createMaterializedOccurrencesBatch.mock.calls[0][0]
    ).toHaveLength(3);
    expect(repo.updateGenerationPointers).toHaveBeenCalledWith(
      'rec-1',
      'org-1',
      expect.objectContaining({
        generatedCount: 9,
      }),
      expect.anything()
    );
  });

  it('ignora séries canceladas após adquirir lock (idempotência concorrente)', async () => {
    const candidate = {
      id: 'rec-cancelled',
      organizationId: 'org-1',
      status: RecurrenceStatus.ACTIVE,
      endType: RecurrenceEndType.INDEFINITE,
      nextOccurrenceDate: new Date('2027-04-10T00:00:00.000Z'),
      tags: [],
    };

    const { service, repo } = createService({
      findDueIndefiniteSeries: vi.fn().mockResolvedValue([candidate]),
      findById: vi.fn().mockResolvedValue({
        ...candidate,
        status: RecurrenceStatus.CANCELLED,
      }),
    });

    const result = await service.ensureUpToDate('org-1', {
      referenceDate: new Date('2027-01-10T00:00:00.000Z'),
    });

    expect(result).toEqual({ generatedCount: 0, updatedSeriesCount: 0 });
    expect(repo.createMaterializedOccurrencesBatch).not.toHaveBeenCalled();
  });

  it('não falha nem contabiliza duplicidade quando constraint única rejeita ocorrência concorrente', async () => {
    const activeSeries = {
      id: 'rec-2',
      organizationId: 'org-1',
      accountType: RecurrenceAccountType.RECEIVABLE,
      vendorId: null,
      customerId: 'cust-1',
      categoryId: null,
      amount: 500,
      notes: null,
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: 10,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: 1,
      lastGeneratedDueDate: new Date('2027-01-10T00:00:00.000Z'),
      nextOccurrenceDate: new Date('2027-02-10T00:00:00.000Z'),
      tags: [],
    };

    const { service } = createService({
      findDueIndefiniteSeries: vi.fn().mockResolvedValue([activeSeries]),
      findById: vi.fn().mockResolvedValue(activeSeries),
      createMaterializedOccurrencesBatch: vi.fn().mockResolvedValue(0),
    });

    const result = await service.ensureUpToDate('org-1', {
      referenceDate: new Date('2027-01-10T00:00:00.000Z'),
    });

    expect(result).toEqual({ generatedCount: 0, updatedSeriesCount: 0 });
  });

  it('dispara propagação assíncrona no Google Calendar quando novas ocorrências são materializadas', async () => {
    const activeSeries = {
      id: 'rec-cal-1',
      organizationId: 'org-1',
      accountType: RecurrenceAccountType.PAYABLE,
      vendorId: 'vendor-1',
      customerId: null,
      categoryId: null,
      amount: 300,
      notes: null,
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: 10,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: 1,
      lastGeneratedDueDate: new Date('2027-01-10T00:00:00.000Z'),
      nextOccurrenceDate: new Date('2027-02-10T00:00:00.000Z'),
      tags: [],
    };

    const repo = {
      findDueIndefiniteSeries: vi.fn().mockResolvedValue([activeSeries]),
      lockSeriesRow: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue(activeSeries),
      createMaterializedOccurrencesBatch: vi.fn(
        async (inputs: unknown[]) => inputs.length
      ),
      updateGenerationPointers: vi.fn().mockResolvedValue(activeSeries),
    };
    const txManager = {
      run: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
      runBatch: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
    };
    const calendarReminderSync = {
      propagateNewRecurrenceOccurrences: vi.fn().mockResolvedValue(undefined),
    };

    const service = new RecurrenceMaterializationService(
      repo as never,
      txManager as never,
      new RecurrenceScheduleCalculator(),
      calendarReminderSync as never
    );

    const result = await service.ensureUpToDate('org-1', {
      referenceDate: new Date('2027-01-10T00:00:00.000Z'),
    });

    expect(result.generatedCount).toBeGreaterThan(0);
    expect(
      calendarReminderSync.propagateNewRecurrenceOccurrences
    ).toHaveBeenCalledWith('org-1', 'rec-cal-1');
  });
});
