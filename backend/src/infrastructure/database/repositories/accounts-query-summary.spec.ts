import { Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/dto/account.dto';
import { PayablesRepository } from './payables.repository';
import { ReceivablesRepository } from './receivables.repository';

describe('Accounts repositories query, sorting and summary', () => {
  describe('PayablesRepository.findPaginated', () => {
    it('computes decimal-safe summary scoped by organizationId and applies search', async () => {
      const payableFindMany = vi.fn().mockResolvedValue([]);
      const payableCount = vi.fn().mockResolvedValue(2);
      const payableAggregate = vi.fn().mockResolvedValue({
        _sum: {
          amount: new Prisma.Decimal('100.10'),
          paidAmount: new Prisma.Decimal('40.05'),
        },
      });
      const installmentFindMany = vi.fn().mockResolvedValue([
        {
          payableId: 'p-1',
          amount: new Prisma.Decimal('30.10'),
          paidAmount: new Prisma.Decimal('10.05'),
        },
        {
          payableId: 'p-1',
          amount: new Prisma.Decimal('20.00'),
          paidAmount: new Prisma.Decimal('0.00'),
        },
        {
          payableId: 'p-2',
          amount: new Prisma.Decimal('10.00'),
          paidAmount: new Prisma.Decimal('10.00'),
        },
      ]);

      const prisma = {
        payable: {
          findMany: payableFindMany,
          count: payableCount,
          aggregate: payableAggregate,
        },
        payableInstallment: {
          findMany: installmentFindMany,
        },
      } as unknown as PrismaService;

      const repo = new PayablesRepository(prisma);
      const result = await repo.findPaginated('org-1', {
        search: '  Energia  ',
        sortBy: AccountSortBy.AMOUNT,
        sortOrder: AccountSortOrder.ASC,
        skip: 0,
        take: 20,
      });

      expect(result.summary).toEqual({
        totalAmount: 100.1,
        settledAmount: 40.05,
        pendingAmount: 60.05,
        overdueAmount: 40.05,
        overdueCount: 1,
      });

      const expectedWhere = expect.objectContaining({
        organizationId: 'org-1',
        OR: [
          { vendor: { name: { contains: 'Energia', mode: 'insensitive' } } },
          { notes: { contains: 'Energia', mode: 'insensitive' } },
          { category: { name: { contains: 'Energia', mode: 'insensitive' } } },
        ],
      });

      expect(payableFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expectedWhere,
          orderBy: [{ amount: 'asc' }, { createdAt: 'desc' }],
        })
      );
      expect(payableCount).toHaveBeenCalledWith({ where: expectedWhere });
      expect(payableAggregate).toHaveBeenCalledWith({
        where: expectedWhere,
        _sum: { amount: true, paidAmount: true },
      });
      expect(installmentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ payable: expectedWhere }),
        })
      );
    });

    it('sorts by nextDueDate keeping unpaid accounts before settled ones', async () => {
      const candidates = [
        {
          id: 'paid',
          createdAt: new Date('2026-01-10T00:00:00.000Z'),
          installments: [],
        },
        {
          id: 'later',
          createdAt: new Date('2026-01-05T00:00:00.000Z'),
          installments: [{ dueDate: new Date('2026-03-01T00:00:00.000Z') }],
        },
        {
          id: 'sooner',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          installments: [{ dueDate: new Date('2026-02-01T00:00:00.000Z') }],
        },
      ];

      const payableFindMany = vi
        .fn()
        .mockResolvedValueOnce(candidates)
        .mockResolvedValueOnce([
          { id: 'later' },
          { id: 'paid' },
          { id: 'sooner' },
        ]);

      const prisma = {
        payable: {
          findMany: payableFindMany,
          count: vi.fn().mockResolvedValue(3),
          aggregate: vi.fn().mockResolvedValue({
            _sum: { amount: null, paidAmount: null },
          }),
        },
        payableInstallment: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      } as unknown as PrismaService;

      const repo = new PayablesRepository(prisma);
      const result = await repo.findPaginated('org-1', {
        sortBy: AccountSortBy.NEXT_DUE_DATE,
        sortOrder: AccountSortOrder.ASC,
        skip: 0,
        take: 10,
      });

      expect(result.data.map(item => item.id)).toEqual([
        'sooner',
        'later',
        'paid',
      ]);
    });
  });

  describe('ReceivablesRepository.findPaginated', () => {
    it('computes decimal-safe summary scoped by organizationId and applies search', async () => {
      const receivableFindMany = vi.fn().mockResolvedValue([]);
      const receivableCount = vi.fn().mockResolvedValue(1);
      const receivableAggregate = vi.fn().mockResolvedValue({
        _sum: {
          amount: new Prisma.Decimal('250.30'),
          receivedAmount: new Prisma.Decimal('50.10'),
        },
      });
      const installmentFindMany = vi.fn().mockResolvedValue([
        {
          receivableId: 'r-1',
          amount: new Prisma.Decimal('100.20'),
          receivedAmount: new Prisma.Decimal('0.10'),
        },
      ]);

      const prisma = {
        receivable: {
          findMany: receivableFindMany,
          count: receivableCount,
          aggregate: receivableAggregate,
        },
        receivableInstallment: {
          findMany: installmentFindMany,
        },
      } as unknown as PrismaService;

      const repo = new ReceivablesRepository(prisma);
      const result = await repo.findPaginated('org-2', {
        search: 'Cliente Beta',
        sortBy: AccountSortBy.COUNTERPARTY,
        sortOrder: AccountSortOrder.DESC,
      });

      expect(result.summary).toEqual({
        totalAmount: 250.3,
        settledAmount: 50.1,
        pendingAmount: 200.2,
        overdueAmount: 100.1,
        overdueCount: 1,
      });

      expect(receivableFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: 'org-2' }),
          orderBy: [{ customer: { name: 'desc' } }, { createdAt: 'desc' }],
        })
      );
    });
  });
});
