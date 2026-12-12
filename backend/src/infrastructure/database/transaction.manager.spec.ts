import type { Mock } from 'vitest';
import { Prisma } from './prisma-client';
import { PrismaService } from './prisma.service';
import { TransactionManager, resolveDbClient } from './transaction.manager';
import { TransactionContext } from './types/transaction.types';

describe('TransactionManager', () => {
  let prismaMock: { $transaction: Mock };
  let transactionManager: TransactionManager;

  beforeEach(() => {
    prismaMock = {
      $transaction: vi.fn(),
    };
    transactionManager = new TransactionManager(
      prismaMock as unknown as PrismaService
    );
  });

  it('executes callback inside a Prisma transaction and returns its result', async () => {
    const fakeTxClient = {
      __isFakeTx: true,
    } as unknown as Prisma.TransactionClient;
    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        fn(fakeTxClient)
    );

    let capturedTx: TransactionContext | undefined;
    const result = await transactionManager.run(async tx => {
      capturedTx = tx;
      return 'completed';
    });

    expect(result).toBe('completed');
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(capturedTx).toBe(fakeTxClient);
  });

  it('forwards transaction options when provided', async () => {
    const fakeTxClient = {} as unknown as Prisma.TransactionClient;
    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        fn(fakeTxClient)
    );

    await transactionManager.run(async () => 42, {
      maxWait: 2000,
      timeout: 5000,
    });

    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 2000,
      timeout: 5000,
    });
  });

  it('propagates errors thrown inside callback so Prisma rolls back', async () => {
    const boom = new Error('falha de negócio');
    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        fn({} as unknown as Prisma.TransactionClient)
    );

    await expect(
      transactionManager.run(async () => {
        throw boom;
      })
    ).rejects.toThrow('falha de negócio');
  });

  describe('resolveDbClient', () => {
    it('returns the transaction client when TransactionContext is provided', () => {
      const fakePrisma = { __root: true } as unknown as PrismaService;
      const fakeTx = { __tx: true } as unknown as TransactionContext;

      expect(resolveDbClient(fakePrisma, fakeTx)).toBe(fakeTx);
    });

    it('falls back to PrismaService when TransactionContext is omitted', () => {
      const fakePrisma = { __root: true } as unknown as PrismaService;

      expect(resolveDbClient(fakePrisma)).toBe(fakePrisma);
      expect(resolveDbClient(fakePrisma, undefined)).toBe(fakePrisma);
    });
  });
});
