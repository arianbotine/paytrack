import { Injectable } from '@nestjs/common';
import { RefreshSession } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface CreateRefreshSessionData {
  id?: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
}

@Injectable()
export class RefreshSessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: CreateRefreshSessionData,
    tx?: TransactionContext
  ): Promise<RefreshSession> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.refreshSession.create({ data });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Sessão de refresh');
    }
  }

  async findByTokenHash(
    tokenHash: string,
    tx?: TransactionContext
  ): Promise<RefreshSession | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.refreshSession.findUnique({
      where: { tokenHash },
    });
  }

  /**
   * Marca atomicamente uma sessão ativa como rotacionada/revogada apenas se ainda
   * não tiver sido revogada nem substituída, impedindo corrida dupla de rotação.
   */
  async markRotatedAtomically(
    id: string,
    replacedBySessionId: string,
    revokedAt: Date = new Date(),
    tx?: TransactionContext
  ): Promise<boolean> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.refreshSession.updateMany({
      where: {
        id,
        revokedAt: null,
        replacedBySessionId: null,
      },
      data: {
        revokedAt,
        replacedBySessionId,
      },
    });
    return result.count === 1;
  }

  async revokeByTokenHash(
    tokenHash: string,
    revokedAt: Date = new Date(),
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.refreshSession.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: { revokedAt },
    });
    return result.count;
  }

  async revokeFamily(
    familyId: string,
    revokedAt: Date = new Date(),
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.refreshSession.updateMany({
      where: {
        familyId,
        revokedAt: null,
      },
      data: { revokedAt },
    });
    return result.count;
  }

  async revokeAllForUser(
    userId: string,
    revokedAt: Date = new Date(),
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.refreshSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt },
    });
    return result.count;
  }
}
