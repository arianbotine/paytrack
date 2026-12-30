import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceStatus,
} from '../../../infrastructure/database/prisma-client';
import { RecurrenceScheduleCalculator } from '../domain/recurrence-schedule.calculator';
import { CancelRecurrenceUseCase } from './cancel-recurrence.use-case';
import { CreateRecurrenceUseCase } from './create-recurrence.use-case';
import { DeleteRecurrenceUseCase } from './delete-recurrence.use-case';

describe('Recurrences Use Cases', () => {
  const calculator = new RecurrenceScheduleCalculator();

  function makeMocks(repoOverrides: Record<string, unknown> = {}) {
    const repo = {
      create: vi.fn().mockResolvedValue({
        id: 'rec-1',
        organizationId: 'org-1',
        status: RecurrenceStatus.ACTIVE,
        tags: [],
      }),
      findById: vi.fn().mockResolvedValue(null),
      lockSeriesRow: vi.fn().mockResolvedValue(undefined),
      createMaterializedOccurrencesBatch: vi.fn(
        async (inputs: unknown[]) => inputs.length
      ),
      markCancelledAndRemoveFuturePending: vi.fn().mockResolvedValue({
        recurrence: { id: 'rec-1', status: RecurrenceStatus.CANCELLED },
        removedFutureCount: 4,
      }),
      countSettledAccounts: vi.fn().mockResolvedValue(0),
      deleteSeriesAndAccounts: vi.fn().mockResolvedValue(6),
      ...repoOverrides,
    };

    const ownershipValidator = {
      ensureVendorBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCategoryBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureTagsBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };

    const txManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
      runBatch: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };

    return { repo, ownershipValidator, txManager };
  }

  describe('CreateRecurrenceUseCase', () => {
    it('cria série mensal com término definido e materializa todas as ocorrências', async () => {
      const { repo, ownershipValidator, txManager } = makeMocks();
      const useCase = new CreateRecurrenceUseCase(
        repo as never,
        ownershipValidator as never,
        txManager as never,
        calculator
      );

      const result = await useCase.execute({
        organizationId: 'org-1',
        accountType: RecurrenceAccountType.PAYABLE,
        vendorId: 'vendor-1',
        amount: 250.5,
        firstDueDate: '2027-01-10',
        recurrence: {
          frequency: RecurrenceFrequency.MONTHLY,
          endType: RecurrenceEndType.OCCURRENCE_COUNT,
          maxOccurrences: 4,
        },
      });

      expect(result.generatedCount).toBe(4);
      expect(txManager.runBatch).toHaveBeenCalledTimes(1);
      expect(repo.createMaterializedOccurrencesBatch).toHaveBeenCalledTimes(1);
      expect(
        repo.createMaterializedOccurrencesBatch.mock.calls[0][0]
      ).toHaveLength(4);
      expect(ownershipValidator.ensureVendorBelongsToOrg).toHaveBeenCalledWith(
        'org-1',
        'vendor-1',
        expect.anything()
      );
    });

    it('rejeita UNTIL_MONTH anterior ao primeiro vencimento', async () => {
      const { repo, ownershipValidator, txManager } = makeMocks();
      const useCase = new CreateRecurrenceUseCase(
        repo as never,
        ownershipValidator as never,
        txManager as never,
        calculator
      );

      await expect(
        useCase.execute({
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.RECEIVABLE,
          customerId: 'cust-1',
          amount: 100,
          firstDueDate: '2027-06-10',
          recurrence: {
            frequency: RecurrenceFrequency.MONTHLY,
            endType: RecurrenceEndType.UNTIL_MONTH,
            endMonth: 5,
            endYear: 2027,
          },
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('CancelRecurrenceUseCase', () => {
    it('cancela série ativa e remove futuras pendentes', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
      });
      const useCase = new CancelRecurrenceUseCase(
        repo as never,
        txManager as never
      );

      const result = await useCase.execute('rec-1', 'org-1');

      expect(result.removedFutureCount).toBe(4);
      expect(repo.markCancelledAndRemoveFuturePending).toHaveBeenCalledTimes(1);
    });

    it('rejeita cancelamento quando série já foi cancelada (irreversível)', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.CANCELLED,
        }),
      });
      const useCase = new CancelRecurrenceUseCase(
        repo as never,
        txManager as never
      );

      await expect(useCase.execute('rec-1', 'org-1')).rejects.toThrow(
        ConflictException
      );
    });

    it('retorna NotFoundException para série de outra organização', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue(null),
      });
      const useCase = new CancelRecurrenceUseCase(
        repo as never,
        txManager as never
      );

      await expect(useCase.execute('rec-1', 'org-other')).rejects.toThrow(
        NotFoundException
      );
    });

    it('captura eventos futuros do Google Calendar e remove assinaturas ao cancelar série', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
      });
      const eventsRepo = {
        findFuturePendingEventsByRecurrenceId: vi.fn().mockResolvedValue([
          { userId: 'user-1', googleEventId: 'g-evt-1' },
          { userId: 'user-2', googleEventId: 'g-evt-2' },
        ]),
      };
      const subscriptionsRepo = {
        deleteByRecurrenceId: vi.fn().mockResolvedValue(2),
      };
      const calendarSync = {
        deleteCapturedEvents: vi.fn().mockResolvedValue(undefined),
      };

      const useCase = new CancelRecurrenceUseCase(
        repo as never,
        txManager as never,
        eventsRepo as never,
        subscriptionsRepo as never,
        calendarSync as never
      );

      await useCase.execute('rec-1', 'org-1');

      expect(subscriptionsRepo.deleteByRecurrenceId).toHaveBeenCalledWith(
        'org-1',
        'rec-1',
        expect.anything()
      );
      expect(calendarSync.deleteCapturedEvents).toHaveBeenCalledWith([
        { userId: 'user-1', googleEventId: 'g-evt-1' },
        { userId: 'user-2', googleEventId: 'g-evt-2' },
      ]);
    });
  });

  describe('DeleteRecurrenceUseCase', () => {
    it('exclui série e todas as contas quando não há pagamentos vinculados', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
        countSettledAccounts: vi.fn().mockResolvedValue(0),
      });
      const useCase = new DeleteRecurrenceUseCase(
        repo as never,
        txManager as never
      );

      const result = await useCase.execute('rec-1', 'org-1');

      expect(result).toEqual({ id: 'rec-1', deletedAccountsCount: 6 });
    });

    it('bloqueia exclusão geral com 409 Conflict quando existem contas pagas ou parciais', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
        countSettledAccounts: vi.fn().mockResolvedValue(2),
      });
      const useCase = new DeleteRecurrenceUseCase(
        repo as never,
        txManager as never
      );

      await expect(useCase.execute('rec-1', 'org-1')).rejects.toThrow(
        ConflictException
      );
      expect(repo.deleteSeriesAndAccounts).not.toHaveBeenCalled();
    });

    it('captura e remove eventos do Google Calendar ao excluir série inteira', async () => {
      const { repo, txManager } = makeMocks({
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
        countSettledAccounts: vi.fn().mockResolvedValue(0),
      });
      const eventsRepo = {
        findEventsByRecurrenceId: vi
          .fn()
          .mockResolvedValue([{ userId: 'user-1', googleEventId: 'g-all-1' }]),
      };
      const calendarSync = {
        deleteCapturedEvents: vi.fn().mockResolvedValue(undefined),
      };

      const useCase = new DeleteRecurrenceUseCase(
        repo as never,
        txManager as never,
        eventsRepo as never,
        calendarSync as never
      );

      await useCase.execute('rec-1', 'org-1');

      expect(calendarSync.deleteCapturedEvents).toHaveBeenCalledWith([
        { userId: 'user-1', googleEventId: 'g-all-1' },
      ]);
    });
  });
});
