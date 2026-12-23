import type { Mock } from 'vitest';
import {
  AccountStatus,
  Decimal,
} from '../../../infrastructure/database/prisma-client';
import { DateRangeCalculator } from '../domain';
import { DashboardRepository } from '../repositories';
import { GetMonthlyInstallmentsUseCase } from './get-monthly-installments.use-case';

describe('GetMonthlyInstallmentsUseCase', () => {
  let repository: {
    getOpenPayableInstallmentsByPeriod: Mock;
    getOpenReceivableInstallmentsByPeriod: Mock;
  };
  let dateRangeCalculator: {
    getTodayUTC: Mock;
    getStartOfCurrentMonth: Mock;
    getEndOfCurrentMonth: Mock;
  };
  let useCase: GetMonthlyInstallmentsUseCase;

  const todayUTC = new Date('2026-12-22T00:00:00.000Z');
  const startOfMonth = new Date('2026-12-01T00:00:00.000Z');
  const endOfMonth = new Date('2026-12-31T23:59:59.000Z');

  beforeEach(() => {
    repository = {
      getOpenPayableInstallmentsByPeriod: vi.fn(),
      getOpenReceivableInstallmentsByPeriod: vi.fn(),
    };
    dateRangeCalculator = {
      getTodayUTC: vi.fn().mockReturnValue(todayUTC),
      getStartOfCurrentMonth: vi.fn().mockReturnValue(startOfMonth),
      getEndOfCurrentMonth: vi.fn().mockReturnValue(endOfMonth),
    };

    useCase = new GetMonthlyInstallmentsUseCase(
      repository as unknown as DashboardRepository,
      dateRangeCalculator as unknown as DateRangeCalculator
    );
  });

  it('deve listar parcelas a pagar em aberto com soma reconciliada, dias até vencimento e tags sem duplicatas', async () => {
    repository.getOpenPayableInstallmentsByPeriod.mockResolvedValue([
      {
        id: 'inst-1',
        installmentNumber: 2,
        totalInstallments: 6,
        dueDate: new Date('2026-12-19T00:00:00.000Z'),
        amount: new Decimal('450.25'),
        paidAmount: new Decimal('100.25'),
        status: AccountStatus.PARTIAL,
        tags: [
          { tag: { id: 'tag-1', name: 'Fixo', color: '#2563eb' } },
          { tag: { id: 'tag-2', name: 'Urgente', color: '#dc2626' } },
        ],
        payable: {
          id: 'pay-1',
          vendor: { id: 'vendor-1', name: 'Energia Sul' },
          category: { id: 'cat-1', name: 'Utilidades', color: '#0ea5e9' },
          tags: [{ tag: { id: 'tag-1', name: 'Fixo', color: '#2563eb' } }],
        },
      },
      {
        id: 'inst-2',
        installmentNumber: 1,
        totalInstallments: 1,
        dueDate: new Date('2026-12-22T00:00:00.000Z'),
        amount: new Decimal('1200.00'),
        paidAmount: new Decimal('0.00'),
        status: AccountStatus.PENDING,
        tags: [],
        payable: {
          id: 'pay-2',
          vendor: { id: 'vendor-2', name: 'Aluguel Comercial' },
          category: null,
          tags: [],
        },
      },
    ]);

    const result = await useCase.execute('org-a', 'PAYABLE');

    expect(repository.getOpenPayableInstallmentsByPeriod).toHaveBeenCalledWith(
      'org-a',
      startOfMonth,
      endOfMonth
    );
    expect(result.type).toBe('PAYABLE');
    expect(result.count).toBe(2);
    expect(result.totalPendingAmount).toBe(1550);
    expect(result.items[0]).toEqual({
      installmentId: 'inst-1',
      accountId: 'pay-1',
      accountType: 'PAYABLE',
      counterpartyId: 'vendor-1',
      counterpartyName: 'Energia Sul',
      installmentNumber: 2,
      totalInstallments: 6,
      dueDate: '2026-12-19T00:00:00.000Z',
      daysUntilDue: -3,
      status: 'PARTIAL',
      amount: 450.25,
      settledAmount: 100.25,
      pendingAmount: 350,
      categoryName: 'Utilidades',
      categoryColor: '#0ea5e9',
      tags: [
        { id: 'tag-1', name: 'Fixo', color: '#2563eb' },
        { id: 'tag-2', name: 'Urgente', color: '#dc2626' },
      ],
    });
    expect(result.items[1].daysUntilDue).toBe(0);
    expect(result.items[1].pendingAmount).toBe(1200);
  });

  it('deve consultar parcelas a receber respeitando o organizationId informado', async () => {
    repository.getOpenReceivableInstallmentsByPeriod.mockResolvedValue([
      {
        id: 'rec-inst-1',
        installmentNumber: 1,
        totalInstallments: 3,
        dueDate: new Date('2026-12-27T00:00:00.000Z'),
        amount: new Decimal('900.40'),
        receivedAmount: new Decimal('0.00'),
        status: AccountStatus.PENDING,
        tags: [],
        receivable: {
          id: 'rec-1',
          customer: { id: 'cust-1', name: 'Cliente Alfa' },
          category: { id: 'cat-2', name: 'Mensalidade', color: '#16a34a' },
          tags: [],
        },
      },
    ]);

    const result = await useCase.execute('org-b', 'RECEIVABLE');

    expect(
      repository.getOpenReceivableInstallmentsByPeriod
    ).toHaveBeenCalledWith('org-b', startOfMonth, endOfMonth);
    expect(result.type).toBe('RECEIVABLE');
    expect(result.count).toBe(1);
    expect(result.totalPendingAmount).toBe(900.4);
    expect(result.items[0].counterpartyId).toBe('cust-1');
    expect(result.items[0].daysUntilDue).toBe(5);
  });
});
