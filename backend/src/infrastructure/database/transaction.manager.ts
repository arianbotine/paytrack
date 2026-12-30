import { Injectable } from '@nestjs/common';
import { Prisma } from './prisma-client';
import { PrismaService } from './prisma.service';
import {
  TransactionContext,
  TransactionOptions,
} from './types/transaction.types';

export type DatabaseClient = PrismaService | Prisma.TransactionClient;

/**
 * Resolve o cliente Prisma executável para um método de repository a partir de um contexto transacional opaco.
 */
export function resolveDbClient(
  prisma: PrismaService,
  tx?: TransactionContext
): DatabaseClient {
  return (tx as unknown as Prisma.TransactionClient) ?? prisma;
}

const DEFAULT_TX_MAX_WAIT_MS = 5_000;
const DEFAULT_TX_TIMEOUT_MS = 10_000;
const DEFAULT_BATCH_TX_MAX_WAIT_MS = 8_000;
const DEFAULT_BATCH_TX_TIMEOUT_MS = 20_000;

function parsePositiveInt(
  rawValue: string | undefined,
  fallback: number
): number {
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveDefaultOptions(): Required<TransactionOptions> {
  return {
    maxWait: parsePositiveInt(
      process.env.DB_TX_MAX_WAIT_MS,
      DEFAULT_TX_MAX_WAIT_MS
    ),
    timeout: parsePositiveInt(
      process.env.DB_TX_TIMEOUT_MS,
      DEFAULT_TX_TIMEOUT_MS
    ),
  };
}

function resolveBatchOptions(): Required<TransactionOptions> {
  return {
    maxWait: parsePositiveInt(
      process.env.DB_BATCH_TX_MAX_WAIT_MS,
      DEFAULT_BATCH_TX_MAX_WAIT_MS
    ),
    timeout: parsePositiveInt(
      process.env.DB_BATCH_TX_TIMEOUT_MS,
      DEFAULT_BATCH_TX_TIMEOUT_MS
    ),
  };
}

/**
 * Coordena transações atômicas envolvendo um ou mais repositories sem expor `Prisma.TransactionClient`.
 *
 * Aplica limites configuráveis via ambiente para tolerar latência entre aplicação e banco
 * (por exemplo, hospedagem cross-region ou scale-to-zero).
 */
@Injectable()
export class TransactionManager {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(
    callback: (tx: TransactionContext) => Promise<T>,
    options?: TransactionOptions
  ): Promise<T> {
    const defaults = resolveDefaultOptions();
    const resolvedOptions: Required<TransactionOptions> = {
      maxWait: options?.maxWait ?? defaults.maxWait,
      timeout: options?.timeout ?? defaults.timeout,
    };

    return this.prisma.$transaction(
      tx => callback(tx as unknown as TransactionContext),
      resolvedOptions
    );
  }

  /**
   * Executa uma transação em lote com limites de espera e duração ampliados via ambiente
   * (`DB_BATCH_TX_MAX_WAIT_MS` e `DB_BATCH_TX_TIMEOUT_MS`), mantendo teto abaixo do timeout HTTP.
   */
  async runBatch<T>(
    callback: (tx: TransactionContext) => Promise<T>,
    options?: TransactionOptions
  ): Promise<T> {
    const defaults = resolveBatchOptions();
    return this.run(callback, {
      maxWait: options?.maxWait ?? defaults.maxWait,
      timeout: options?.timeout ?? defaults.timeout,
    });
  }
}
