import type { Mock } from 'vitest';
import { Prisma } from './prisma-client';
import { PrismaService } from './prisma.service';
import { TransactionManager, resolveDbClient } from './transaction.manager';
import { TransactionContext } from './types/transaction.types';

describe('TransactionManager', () => {
  let prismaMock: { $transaction: Mock };
  let transactionManager: TransactionManager;

  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.DB_TX_MAX_WAIT_MS;
    delete process.env.DB_TX_TIMEOUT_MS;
    delete process.env.DB_BATCH_TX_MAX_WAIT_MS;
    delete process.env.DB_BATCH_TX_TIMEOUT_MS;

    prismaMock = {
      $transaction: vi.fn(),
    };
    transactionManager = new TransactionManager(
      prismaMock as unknown as PrismaService
    );
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('executes callback inside a Prisma transaction with default resilient options', async () => {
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
    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 5000,
      timeout: 10000,
    });
    expect(capturedTx).toBe(fakeTxClient);
  });

  it('reads default and batch transaction limits from environment variables', async () => {
    process.env.DB_TX_MAX_WAIT_MS = '6000';
    process.env.DB_TX_TIMEOUT_MS = '12000';
    process.env.DB_BATCH_TX_MAX_WAIT_MS = '9000';
    process.env.DB_BATCH_TX_TIMEOUT_MS = '22000';

    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        fn({} as unknown as Prisma.TransactionClient)
    );

    await transactionManager.run(async () => 'default');
    expect(prismaMock.$transaction).toHaveBeenLastCalledWith(
      expect.any(Function),
      { maxWait: 6000, timeout: 12000 }
    );

    await transactionManager.runBatch(async () => 'batch');
    expect(prismaMock.$transaction).toHaveBeenLastCalledWith(
      expect.any(Function),
      { maxWait: 9000, timeout: 22000 }
    );
  });

  it('applies batch defaults on runBatch when env vars are unset', async () => {
    prismaMock.$transaction.mockImplementation(
      async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
        fn({} as unknown as Prisma.TransactionClient)
    );

    await transactionManager.runBatch(async () => 'ok');

    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 8000,
      timeout: 20000,
    });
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
