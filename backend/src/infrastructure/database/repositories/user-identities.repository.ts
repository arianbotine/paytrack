import { Injectable } from '@nestjs/common';
import { AuthProvider, Prisma, UserIdentity } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';
import { USER_ACTIVE_ORGANIZATIONS_INCLUDE } from './users.repository';

const USER_IDENTITY_WITH_USER_INCLUDE = {
  user: {
    include: USER_ACTIVE_ORGANIZATIONS_INCLUDE,
  },
} as const;

export type UserIdentityWithUser = Prisma.UserIdentityGetPayload<{
  include: typeof USER_IDENTITY_WITH_USER_INCLUDE;
}>;

export interface CreateUserIdentityData {
  userId: string;
  provider: AuthProvider;
  providerAccountId: string;
  providerEmail?: string | null;
}

@Injectable()
export class UserIdentitiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByProviderAccount(
    provider: AuthProvider,
    providerAccountId: string,
    tx?: TransactionContext
  ): Promise<UserIdentityWithUser | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userIdentity.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
      include: USER_IDENTITY_WITH_USER_INCLUDE,
    });
  }

  async findByUserId(
    userId: string,
    tx?: TransactionContext
  ): Promise<UserIdentity[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userIdentity.findMany({
      where: { userId },
    });
  }

  async create(
    data: CreateUserIdentityData,
    tx?: TransactionContext
  ): Promise<UserIdentity> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userIdentity.create({ data });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Identidade externa');
    }
  }

  async updateProviderEmail(
    id: string,
    providerEmail: string,
    tx?: TransactionContext
  ): Promise<UserIdentity> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userIdentity.update({
        where: { id },
        data: { providerEmail },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Identidade externa');
    }
  }
}
