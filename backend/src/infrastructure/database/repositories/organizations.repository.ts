import { ConflictException, Injectable } from '@nestjs/common';
import { Organization, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PRISMA_ERROR_CODES } from '../../../shared/constants';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface CreateOrganizationData {
  name: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  maxUsers?: number | null;
  notificationLeadDays?: number;
  notificationPollingSeconds?: number;
  showOverdueNotifications?: boolean;
  schedulingEnabled?: boolean;
  schedulingDefaultDurationMinutes?: number;
  schedulingTimeZone?: string;
}

export interface UpdateOrganizationData {
  name?: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
  maxUsers?: number | null;
  notificationLeadDays?: number;
  notificationPollingSeconds?: number;
  showOverdueNotifications?: boolean;
  schedulingEnabled?: boolean;
  schedulingDefaultDurationMinutes?: number;
  schedulingTimeZone?: string;
}

export type OrganizationSummary = {
  id: string;
  name: string;
  isActive: boolean;
  maxUsers: number | null;
};

export type ActiveOrganizationOption = {
  id: string;
  name: string;
};

export type OrganizationNotificationSettings = {
  notificationLeadDays: number;
  notificationPollingSeconds: number;
  showOverdueNotifications: boolean;
};

export type OrganizationWithCounts = Prisma.OrganizationGetPayload<{
  include: {
    _count: {
      select: {
        users: true;
        payables: true;
        receivables: true;
      };
    };
  };
}> & {
  activeUsersCount: number;
  activeCodesCount: number;
};

export type OrganizationWithUsers = Prisma.OrganizationGetPayload<{
  include: {
    users: {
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
      };
    };
  };
}>;

@Injectable()
export class OrganizationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    id: string,
    tx?: TransactionContext
  ): Promise<Organization | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findUnique({ where: { id } });
  }

  async findSummaryById(
    id: string,
    tx?: TransactionContext
  ): Promise<OrganizationSummary | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findUnique({
      where: { id },
      select: { id: true, name: true, isActive: true, maxUsers: true },
    });
  }

  /**
   * Adquire lock exclusivo (`FOR UPDATE`) na linha da organização dentro de uma transação
   * para serializar verificações concorrentes de cota de capacidade.
   */
  async lockSummaryForUpdate(
    id: string,
    tx: TransactionContext
  ): Promise<OrganizationSummary | null> {
    const db = resolveDbClient(this.prisma, tx);
    const rows = await db.$queryRaw<OrganizationSummary[]>`
      SELECT id, name, "isActive", max_users AS "maxUsers"
      FROM organizations
      WHERE id = ${id}
      FOR UPDATE
    `;
    return rows[0] ?? null;
  }

  async countActiveUsers(
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.userOrganization.count({
      where: {
        organizationId,
        isActive: true,
        user: { isActive: true },
      },
    });
  }

  async findNotificationSettingsOrThrow(
    id: string,
    tx?: TransactionContext
  ): Promise<OrganizationNotificationSettings> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findUniqueOrThrow({
      where: { id },
      select: {
        notificationLeadDays: true,
        notificationPollingSeconds: true,
        showOverdueNotifications: true,
      },
    });
  }

  async findByDocument(
    document: string,
    excludeId?: string,
    tx?: TransactionContext
  ): Promise<Organization | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findFirst({
      where: {
        document,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  async findAllWithCounts(
    tx?: TransactionContext
  ): Promise<OrganizationWithCounts[]> {
    const db = resolveDbClient(this.prisma, tx);
    const now = new Date();

    const [organizations, activeUserGroups, activeCodeGroups] =
      await Promise.all([
        db.organization.findMany({
          include: {
            _count: {
              select: {
                users: true,
                payables: true,
                receivables: true,
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
        db.userOrganization.groupBy({
          by: ['organizationId'],
          where: {
            isActive: true,
            user: { isActive: true },
          },
          _count: { _all: true },
        }),
        db.organizationInviteCode.groupBy({
          by: ['organizationId'],
          where: {
            organizationId: { not: null },
            purpose: 'JOIN_ORGANIZATION',
            usedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          _count: { _all: true },
        }),
      ]);

    const activeUsersMap = new Map(
      activeUserGroups.map(group => [group.organizationId, group._count._all])
    );
    const activeCodesMap = new Map(
      activeCodeGroups
        .filter(
          (
            group
          ): group is typeof group & { organizationId: string } =>
            group.organizationId !== null
        )
        .map(group => [group.organizationId, group._count._all])
    );

    return organizations.map(org => ({
      ...org,
      activeUsersCount: activeUsersMap.get(org.id) ?? 0,
      activeCodesCount: activeCodesMap.get(org.id) ?? 0,
    }));
  }

  async findAllActiveSummaries(
    tx?: TransactionContext
  ): Promise<ActiveOrganizationOption[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async findByIdWithUsers(
    id: string,
    tx?: TransactionContext
  ): Promise<OrganizationWithUsers | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organization.findUnique({
      where: { id },
      include: {
        users: {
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
          },
        },
      },
    });
  }

  async create(
    data: CreateOrganizationData,
    tx?: TransactionContext
  ): Promise<Organization> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.organization.create({
        data: {
          ...data,
          document: data.document || null,
        },
      });
    } catch (error) {
      if (this.isDocumentUniqueError(error)) {
        throw new ConflictException('CNPJ já cadastrado');
      }
      PrismaErrorHandler.handleError(error, 'Organização');
    }
  }

  async update(
    id: string,
    data: UpdateOrganizationData,
    tx?: TransactionContext
  ): Promise<Organization> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.organization.update({
        where: { id },
        data,
      });
    } catch (error) {
      if (this.isDocumentUniqueError(error)) {
        throw new ConflictException('CNPJ já cadastrado em outra organização');
      }
      PrismaErrorHandler.handleError(error, 'Organização');
    }
  }

  private isDocumentUniqueError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT &&
      PrismaErrorHandler.extractUniqueConstraintFields(error).includes(
        'document'
      )
    );
  }
}
