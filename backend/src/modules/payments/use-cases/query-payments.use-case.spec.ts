import { describe, expect, it, vi } from 'vitest';
import { Decimal } from '../../../infrastructure/database/prisma-client';
import { PaymentsRepository } from '../../../infrastructure/database';
import { ListPaymentsUseCase } from './query-payments.use-case';

describe('ListPaymentsUseCase', () => {
  const organizationId = 'org-123';

  function createUseCase() {
    const findPaginated = vi.fn();
    const repository = {
      findPaginated,
    } as unknown as PaymentsRepository;

    return {
      useCase: new ListPaymentsUseCase(repository),
      findPaginated,
    };
  }

  it('forwards search, sortBy, sortOrder and filters scoped to organizationId', async () => {
    const { useCase, findPaginated } = createUseCase();
    findPaginated.mockResolvedValue({
      data: [
        {
          id: 'pay-1',
          organizationId,
          amount: new Decimal('150.75'),
          paymentMethod: 'PIX',
          paymentDate: new Date('2026-12-10T14:30:00.000Z'),
          createdAt: new Date('2026-12-12T10:00:00.000Z'),
          allocations: [],
        },
      ],
      total: 1,
      summary: {
        totalPayables: new Decimal('150.75'),
        totalReceivables: new Decimal('400.25'),
        netBalance: new Decimal('249.50'),
        payableCount: 1,
        receivableCount: 2,
      },
    });

    const result = await useCase.execute(organizationId, {
      search: 'PIX 999',
      type: 'payable',
      vendorId: 'vendor-1',
      customerId: 'customer-1',
      sortBy: 'createdAt',
      sortOrder: 'desc',
      skip: 0,
      take: 20,
    });

    expect(findPaginated).toHaveBeenCalledWith(organizationId, {
      paymentMethod: undefined,
      type: 'payable',
      vendorId: 'vendor-1',
      customerId: 'customer-1',
      paymentDateFrom: undefined,
      paymentDateTo: undefined,
      search: 'PIX 999',
      sortBy: 'createdAt',
      sortOrder: 'desc',
      skip: 0,
      take: 20,
    });

    expect(result).toEqual({
      data: [
        expect.objectContaining({
          id: 'pay-1',
          amount: 150.75,
          method: 'PIX',
          paymentMethod: undefined,
        }),
      ],
      total: 1,
      summary: {
        totalPayables: 150.75,
        totalReceivables: 400.25,
        netBalance: 249.5,
        payableCount: 1,
        receivableCount: 2,
      },
    });
  });

  it('rounds summary decimals accurately to currency precision', async () => {
    const { useCase, findPaginated } = createUseCase();
    findPaginated.mockResolvedValue({
      data: [],
      total: 0,
      summary: {
        totalPayables: new Decimal('10.10'),
        totalReceivables: new Decimal('30.30'),
        netBalance: new Decimal('20.20'),
        payableCount: 1,
        receivableCount: 2,
      },
    });

    const result = await useCase.execute(organizationId, {});

    expect(result.summary).toEqual({
      totalPayables: 10.1,
      totalReceivables: 30.3,
      netBalance: 20.2,
      payableCount: 1,
      receivableCount: 2,
    });
  });
});
