import { describe, expect, it, vi } from 'vitest';
import { PaymentMethod, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { PaymentsRepository } from './payments.repository';

describe('PaymentsRepository.findPaginated', () => {
  const organizationId = 'org-tenant-1';

  function createRepository() {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn();
    const aggregate = vi.fn();

    const prisma = {
      payment: { findMany, count },
      paymentAllocation: { aggregate },
    } as unknown as PrismaService;

    return {
      repository: new PaymentsRepository(prisma),
      findMany,
      count,
      aggregate,
    };
  }

  it('composes type, vendorId, customerId and search in AND without overwriting while scoping organizationId', async () => {
    const { repository, findMany, count, aggregate } = createRepository();
    count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2);
    aggregate
      .mockResolvedValueOnce({ _sum: { amount: new Prisma.Decimal('250.55') } })
      .mockResolvedValueOnce({
        _sum: { amount: new Prisma.Decimal('600.00') },
      });

    const result = await repository.findPaginated(organizationId, {
      type: 'payable',
      vendorId: 'vendor-1',
      customerId: 'customer-1',
      paymentMethod: [PaymentMethod.PIX],
      search: '  Comprovante 42  ',
      sortBy: 'createdAt',
      sortOrder: 'desc',
      skip: 20,
      take: 20,
    });

    const calledWhere = findMany.mock.calls[0][0].where;
    expect(calledWhere.organizationId).toBe(organizationId);
    expect(calledWhere.paymentMethod).toEqual({ in: [PaymentMethod.PIX] });
    expect(calledWhere.AND).toHaveLength(4);
    expect(calledWhere.AND[0]).toEqual({
      allocations: { some: { payableInstallmentId: { not: null } } },
    });
    expect(calledWhere.AND[1]).toEqual({
      allocations: {
        some: { payableInstallment: { payable: { vendorId: 'vendor-1' } } },
      },
    });
    expect(calledWhere.AND[2]).toEqual({
      allocations: {
        some: {
          receivableInstallment: { receivable: { customerId: 'customer-1' } },
        },
      },
    });
    expect(calledWhere.AND[3]).toEqual({
      OR: [
        { reference: { contains: 'Comprovante 42', mode: 'insensitive' } },
        { notes: { contains: 'Comprovante 42', mode: 'insensitive' } },
        {
          allocations: {
            some: {
              payableInstallment: {
                payable: {
                  vendor: {
                    name: { contains: 'Comprovante 42', mode: 'insensitive' },
                  },
                },
              },
            },
          },
        },
        {
          allocations: {
            some: {
              receivableInstallment: {
                receivable: {
                  customer: {
                    name: { contains: 'Comprovante 42', mode: 'insensitive' },
                  },
                },
              },
            },
          },
        },
      ],
    });

    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { createdAt: 'desc' },
      { id: 'desc' },
    ]);
    expect(result.summary.totalPayables.toFixed(2)).toBe('250.55');
    expect(result.summary.totalReceivables.toFixed(2)).toBe('600.00');
    expect(result.summary.netBalance.toFixed(2)).toBe('349.45');
    expect(result.summary.payableCount).toBe(3);
    expect(result.summary.receivableCount).toBe(2);
    expect(result.total).toBe(5);
  });

  it('uses paymentDate desc with createdAt desc tie-breaker by default and zeroes null aggregates', async () => {
    const { repository, findMany, count, aggregate } = createRepository();
    count.mockResolvedValue(0);
    aggregate.mockResolvedValue({ _sum: { amount: null } });

    const result = await repository.findPaginated(organizationId, {});

    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { paymentDate: 'desc' },
      { createdAt: 'desc' },
    ]);
    expect(findMany.mock.calls[0][0].where).toEqual({ organizationId });
    expect(result.summary.totalPayables.toFixed(2)).toBe('0.00');
    expect(result.summary.totalReceivables.toFixed(2)).toBe('0.00');
    expect(result.summary.netBalance.toFixed(2)).toBe('0.00');
  });
});
