import { Injectable } from '@nestjs/common';
import { Prisma, User } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  name: true,
  isSystemAdmin: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const USER_ACTIVE_ORGANIZATIONS_INCLUDE = {
  organizations: {
    where: { isActive: true },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          isActive: true,
        },
      },
    },
  },
} as const;

export type PublicUser = Prisma.UserGetPayload<{
  select: typeof USER_PUBLIC_SELECT;
}>;

export type UserWithActiveOrganizations = Prisma.UserGetPayload<{
  include: typeof USER_ACTIVE_ORGANIZATIONS_INCLUDE;
}>;

export type UserWithOrganizationsSummary = Prisma.UserGetPayload<{
  select: {
    id: true;
    email: true;
    name: true;
    isSystemAdmin: true;
    isActive: true;
    createdAt: true;
    updatedAt: true;
    organizations: {
      include: {
        organization: {
          select: {
            id: true;
            name: true;
          };
        };
      };
    };
  };
}>;

export interface CreateUserData {
  email: string;
  password?: string | null;
  name: string;
  isSystemAdmin?: boolean;
  isActive?: boolean;
}

export interface UpdateUserData {
  email?: string;
  name?: string;
  password?: string | null;
  isActive?: boolean;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string, tx?: TransactionContext): Promise<User | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findUnique({ where: { id } });
  }

  async findByEmail(
    email: string,
    tx?: TransactionContext
  ): Promise<User | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findUnique({ where: { email } });
  }

  async findByEmailExcludingId(
    email: string,
    excludeId: string,
    tx?: TransactionContext
  ): Promise<User | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findFirst({
      where: {
        email,
        NOT: { id: excludeId },
      },
    });
  }

  async findByEmailWithActiveOrganizations(
    email: string,
    tx?: TransactionContext
  ): Promise<UserWithActiveOrganizations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findUnique({
      where: { email },
      include: USER_ACTIVE_ORGANIZATIONS_INCLUDE,
    });
  }

  async findByIdWithActiveOrganizations(
    id: string,
    tx?: TransactionContext
  ): Promise<UserWithActiveOrganizations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findUnique({
      where: { id },
      include: USER_ACTIVE_ORGANIZATIONS_INCLUDE,
    });
  }

  async findAllWithOrganizations(
    tx?: TransactionContext
  ): Promise<UserWithOrganizationsSummary[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.findMany({
      select: {
        ...USER_PUBLIC_SELECT,
        organizations: {
          include: {
            organization: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(
    data: CreateUserData,
    tx?: TransactionContext
  ): Promise<PublicUser> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.user.create({
        data,
        select: USER_PUBLIC_SELECT,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Usuário');
    }
  }

  async update(
    id: string,
    data: UpdateUserData,
    tx?: TransactionContext
  ): Promise<PublicUser> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.user.update({
        where: { id },
        data,
        select: USER_PUBLIC_SELECT,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Usuário');
    }
  }

  async updatePassword(
    id: string,
    hashedPassword: string,
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      await db.user.update({
        where: { id },
        data: { password: hashedPassword },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Usuário');
    }
  }

  async updateLastLogin(
    id: string,
    lastLoginAt: Date = new Date(),
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.user.update({
      where: { id },
      data: { lastLoginAt },
    });
  }
}
