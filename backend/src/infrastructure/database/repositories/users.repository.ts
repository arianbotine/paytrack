import { Injectable } from '@nestjs/common';
import { Prisma, User, UserRole } from '../prisma-client';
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
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const USER_ACTIVE_ORGANIZATIONS_INCLUDE = {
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
    lastLoginAt: true;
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

export interface AuthSessionState {
  id: string;
  isActive: boolean;
  isSystemAdmin: boolean;
  organizationMembership: {
    isActive: boolean;
    role: UserRole;
    organization: {
      isActive: boolean;
    };
  } | null;
}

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
      orderBy: [
        { lastLoginAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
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

  async updateLastOrganization(
    id: string,
    lastOrganizationId: string | null,
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.user.update({
      where: { id },
      data: { lastOrganizationId },
    });
  }

  async countActiveSystemAdmins(tx?: TransactionContext): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.user.count({
      where: {
        isSystemAdmin: true,
        isActive: true,
      },
    });
  }

  async findAuthSessionState(
    userId: string,
    organizationId?: string,
    tx?: TransactionContext
  ): Promise<AuthSessionState | null> {
    const db = resolveDbClient(this.prisma, tx);

    if (!organizationId) {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          isActive: true,
          isSystemAdmin: true,
        },
      });

      if (!user) {
        return null;
      }

      return {
        ...user,
        organizationMembership: null,
      };
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isActive: true,
        isSystemAdmin: true,
        organizations: {
          where: { organizationId },
          select: {
            isActive: true,
            role: true,
            organization: {
              select: {
                isActive: true,
              },
            },
          },
          take: 1,
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      id: user.id,
      isActive: user.isActive,
      isSystemAdmin: user.isSystemAdmin,
      organizationMembership: user.organizations[0] ?? null,
    };
  }

  async delete(userId: string, tx?: TransactionContext): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      await db.user.delete({ where: { id: userId } });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Usuário');
    }
  }
}
