import { Injectable } from '@nestjs/common';
import { InviteCodePurpose, Prisma, UserRole } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

const inviteCodeRelationsInclude = {
  organization: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  usedBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

export type OrganizationInviteCodeWithRelations =
  Prisma.OrganizationInviteCodeGetPayload<{
    include: typeof inviteCodeRelationsInclude;
  }>;

export interface CreateOrganizationInviteCodeData {
  organizationId?: string | null;
  code: string;
  purpose?: InviteCodePurpose;
  role: UserRole;
  initialMaxUsers?: number | null;
  expiresAt: Date;
  createdById?: string | null;
}

@Injectable()
export class OrganizationInviteCodesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tenta persistir um novo código de acesso, retornando `null` em caso de colisão de chave única (`P2002`).
   */
  async tryCreate(
    data: CreateOrganizationInviteCodeData,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.organizationInviteCode.create({
        data,
        include: inviteCodeRelationsInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      PrismaErrorHandler.handleError(error, 'Código de acesso');
    }
  }

  async findAllByOrganization(
    organizationId: string,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organizationInviteCode.findMany({
      where: { organizationId },
      include: inviteCodeRelationsInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findAll(
    filter?: { organizationId?: string; purpose?: InviteCodePurpose },
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations[]> {
    const db = resolveDbClient(this.prisma, tx);
    const where: Prisma.OrganizationInviteCodeWhereInput = {};
    if (filter?.organizationId) {
      where.organizationId = filter.organizationId;
    }
    if (filter?.purpose) {
      where.purpose = filter.purpose;
    }
    return db.organizationInviteCode.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      include: inviteCodeRelationsInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async countActiveByOrganization(
    organizationId: string,
    now: Date = new Date(),
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organizationInviteCode.count({
      where: {
        organizationId,
        purpose: InviteCodePurpose.JOIN_ORGANIZATION,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
  }

  async findById(
    id: string,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organizationInviteCode.findUnique({
      where: { id },
      include: inviteCodeRelationsInclude,
    });
  }

  async findByIdAndOrganization(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organizationInviteCode.findFirst({
      where: { id, organizationId },
      include: inviteCodeRelationsInclude,
    });
  }

  async findByCode(
    code: string,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.organizationInviteCode.findUnique({
      where: { code },
      include: inviteCodeRelationsInclude,
    });
  }

  async markRevoked(
    id: string,
    revokedAt: Date,
    tx?: TransactionContext
  ): Promise<OrganizationInviteCodeWithRelations> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.organizationInviteCode.update({
        where: { id },
        data: { revokedAt },
        include: inviteCodeRelationsInclude,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, 'Código de acesso');
    }
  }

  async consumeAtomically(
    id: string,
    userId: string,
    now: Date,
    tx?: TransactionContext,
    assignedOrganizationId?: string
  ): Promise<boolean> {
    const db = resolveDbClient(this.prisma, tx);
    const result = await db.organizationInviteCode.updateMany({
      where: {
        id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        usedAt: now,
        usedById: userId,
        ...(assignedOrganizationId
          ? { organizationId: assignedOrganizationId }
          : {}),
      },
    });
    return result.count === 1;
  }
}
