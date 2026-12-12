import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { Mock } from 'vitest';

interface MockPoolInstance extends EventEmitter {
  config: Record<string, unknown>;
  end: Mock<() => Promise<void>>;
}

const { createdPools, MockPool, MockPrismaPg } = vi.hoisted(() => {
  const pools: MockPoolInstance[] = [];

  return {
    createdPools: pools,
    MockPool: vi.fn(function (this: unknown, config: Record<string, unknown>) {
      const instance = new EventEmitter() as MockPoolInstance;
      instance.config = config;
      instance.end = vi.fn().mockResolvedValue(undefined);
      pools.push(instance);
      return instance;
    }),
    MockPrismaPg: vi.fn(function (
      this: unknown,
      pool: unknown,
      options: unknown
    ) {
      return { pool, options };
    }),
  };
});

vi.mock('pg', () => ({
  Pool: MockPool,
}));

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: MockPrismaPg,
}));

import {
  buildPoolConfig,
  closeSharedPool,
  createPrismaAdapter,
  getSharedPool,
} from './prisma-adapter.factory';

describe('prisma-adapter.factory', () => {
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    await closeSharedPool();
    createdPools.length = 0;
    MockPool.mockClear();
    MockPrismaPg.mockClear();
    process.env = { ...originalEnv };
    delete process.env.DATABASE_CONNECTION_LIMIT;
    delete process.env.DATABASE_POOL_TIMEOUT;
    delete process.env.DATABASE_SSL;
  });

  afterAll(async () => {
    await closeSharedPool();
    process.env = originalEnv;
  });

  describe('buildPoolConfig', () => {
    it('deve aplicar os defaults otimizados para Free Tier quando variáveis não estão definidas', () => {
      const config = buildPoolConfig(
        'postgresql://user:pass@localhost:5433/paytrack?schema=public'
      );

      expect(config).toEqual({
        connectionString:
          'postgresql://user:pass@localhost:5433/paytrack?schema=public',
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 30_000,
      });
    });

    it('deve respeitar DATABASE_CONNECTION_LIMIT e DATABASE_POOL_TIMEOUT válidos', () => {
      process.env.DATABASE_CONNECTION_LIMIT = '8';
      process.env.DATABASE_POOL_TIMEOUT = '45';

      const config = buildPoolConfig(
        'postgresql://user:pass@localhost:5433/paytrack'
      );

      expect(config.max).toBe(8);
      expect(config.idleTimeoutMillis).toBe(30_000);
      expect(config.connectionTimeoutMillis).toBe(45_000);
    });

    it('deve usar defaults quando variáveis numéricas forem inválidas ou não positivas', () => {
      process.env.DATABASE_CONNECTION_LIMIT = '0';
      process.env.DATABASE_POOL_TIMEOUT = 'invalid';

      const config = buildPoolConfig(
        'postgresql://user:pass@localhost:5433/paytrack'
      );

      expect(config.max).toBe(5);
      expect(config.connectionTimeoutMillis).toBe(30_000);
    });

    it('deve ativar SSL estrito quando sslmode=require ou DATABASE_SSL=true', () => {
      const neonConfig = buildPoolConfig(
        'postgresql://user:pass@ep-test-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require'
      );
      expect(neonConfig.ssl).toEqual({ rejectUnauthorized: true });

      const disabledConfig = buildPoolConfig(
        'postgresql://user:pass@localhost:5433/paytrack?sslmode=disable'
      );
      expect(disabledConfig.ssl).toBeUndefined();

      process.env.DATABASE_SSL = 'true';
      const envSslConfig = buildPoolConfig(
        'postgresql://user:pass@localhost:5433/paytrack'
      );
      expect(envSslConfig.ssl).toEqual({ rejectUnauthorized: true });
    });
  });

  describe('getSharedPool e createPrismaAdapter', () => {
    it('deve lançar erro claro quando DATABASE_URL não está configurada', () => {
      delete process.env.DATABASE_URL;

      expect(() => getSharedPool()).toThrow(
        'DATABASE_URL não configurada para inicialização do pool PostgreSQL'
      );
    });

    it('deve reutilizar o mesmo pool para a mesma DATABASE_URL', () => {
      process.env.DATABASE_URL =
        'postgresql://user:pass@localhost:5433/paytrack?schema=public';

      const firstPool = getSharedPool();
      const secondPool = getSharedPool();
      createPrismaAdapter();

      expect(firstPool).toBe(secondPool);
      expect(MockPool).toHaveBeenCalledTimes(1);
      expect(MockPrismaPg).toHaveBeenCalledWith(firstPool, {
        schema: 'public',
      });
    });

    it('deve registrar listener de erro ocioso sem lançar exceção não tratada', () => {
      process.env.DATABASE_URL =
        'postgresql://user:pass@localhost:5433/paytrack';
      const warnSpy = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);

      getSharedPool();
      const activePool = createdPools[0];

      expect(() =>
        activePool.emit(
          'error',
          new Error('Connection terminated unexpectedly')
        )
      ).not.toThrow();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Connection terminated unexpectedly')
      );

      warnSpy.mockRestore();
    });

    it('deve encerrar o pool anterior e criar um novo quando DATABASE_URL mudar', () => {
      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5433/db_one';
      const poolOne = getSharedPool();

      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5433/db_two';
      const poolTwo = getSharedPool();

      expect(poolTwo).not.toBe(poolOne);
      expect(MockPool).toHaveBeenCalledTimes(2);
      expect(createdPools[0].end).toHaveBeenCalledTimes(1);
      expect(createdPools[1].config.connectionString).toBe(
        'postgresql://user:pass@localhost:5433/db_two'
      );
    });

    it('deve encerrar o pool compartilhado em closeSharedPool e permitir recriação limpa', async () => {
      process.env.DATABASE_URL =
        'postgresql://user:pass@localhost:5433/paytrack';
      const firstPool = getSharedPool();

      await closeSharedPool();

      expect(createdPools[0].end).toHaveBeenCalledTimes(1);

      const recreatedPool = getSharedPool();
      expect(recreatedPool).not.toBe(firstPool);
      expect(MockPool).toHaveBeenCalledTimes(2);
    });
  });
});
