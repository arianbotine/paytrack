import { Injectable } from '@nestjs/common';
import { Prisma, UserOrganization, UserRole } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export type OrganizationMemberWithUser = Prisma.UserOrganizationGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        email: true;
        name: true;
        isSystemAdmin: true;
        isActive: true;
        lastLoginAt: true;
        createdAt: true;
        updatedAt: true;
      };
    };
  };
}>;

export type UserOrganizationWithBasicUser = Prisma.UserOrganizationGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        email: true;
        name: true;
        isSystemAdmin: true;
        isActive: true;
        createdAt: true;
        updatedAt: true;
      };
    };
  };
}>;

export type UserOrganizationWithRelations = Prisma.UserOrganizationGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        email: true;
        name: true;
        isSystemAdmin: true;
        isActive: true;
      };
    };
    organization: {
      select: {
        id: true;
        name: true;
      };
    };
  };
}>;

export type UserOrganizationWithFullEntities =
  Prisma.UserOrganizationGetPayload<{
    include: {
      user: true;
      organization: true;
    };
  }>;

export interface CreateUserOrganizationData {
  userId: string;
  organizationId: string;
  role: UserRole;
}

export interface UpdateUserOrganizationData {
  role?: UserRole;
  isActive?: boolean;
}

@Injectable()
export class UserOrganizationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAllByOrganization(
    organizationId: string,
    tx?: TransactionContext
  ): Promise<OrganizationMemberWithUser[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userOrganization.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            isSystemAdmin: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { user: { name: 'asc' } },
    });
  }

  async findByUserAndOrganization(
    userId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<UserOrganization | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
    });
  }

  async findByUserAndOrganizationWithUser(
    userId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<UserOrganizationWithBasicUser | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userOrganization.findFirst({
      where: { userId, organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            isSystemAdmin: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
  }

  async findByUserAndOrganizationWithFullEntities(
    userId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<UserOrganizationWithFullEntities | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      include: {
        user: true,
        organization: true,
      },
    });
  }

  async create(
    data: CreateUserOrganizationData,
    tx?: TransactionContext
  ): Promise<UserOrganization> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userOrganization.create({ data });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Associação usuário-organização');
    }
  }

  async createWithRelations(
    data: CreateUserOrganizationData,
    tx?: TransactionContext
  ): Promise<UserOrganizationWithRelations> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userOrganization.create({
        data,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              isSystemAdmin: true,
              isActive: true,
            },
          },
          organization: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Associação usuário-organização');
    }
  }

  async updateMembership(
    userId: string,
    organizationId: string,
    data: UpdateUserOrganizationData,
    tx?: TransactionContext
  ): Promise<UserOrganization> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.userOrganization.update({
        where: {
          userId_organizationId: {
            userId,
            organizationId,
          },
        },
        data,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Associação usuário-organização');
    }
  }

  async updateRole(
    userId: string,
    organizationId: string,
    role: UserRole,
    tx?: TransactionContext
  ): Promise<UserOrganization> {
    return this.updateMembership(userId, organizationId, { role }, tx);
  }

  async delete(
    userId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      await db.userOrganization.delete({
        where: {
          userId_organizationId: {
            userId,
            organizationId,
          },
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Associação usuário-organização');
    }
  }
}
