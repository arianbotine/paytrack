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

/**
 * Coordena transações atômicas envolvendo um ou mais repositories sem expor `Prisma.TransactionClient`.
 */
@Injectable()
export class TransactionManager {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(
    callback: (tx: TransactionContext) => Promise<T>,
    options?: TransactionOptions
  ): Promise<T> {
    if (options) {
      return this.prisma.$transaction(
        tx => callback(tx as unknown as TransactionContext),
        options
      );
    }

    return this.prisma.$transaction(tx =>
      callback(tx as unknown as TransactionContext)
    );
  }
}
