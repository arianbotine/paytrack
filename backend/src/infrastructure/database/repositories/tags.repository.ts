import { Injectable } from '@nestjs/common';
import { Prisma, Tag } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { DatabaseClient, resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import {
  BaseTenantRepository,
  TenantModelDelegate,
} from './base-tenant.repository';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface TagCreateData {
  name: string;
  color?: string | null;
}

export type TagUpdateData = Partial<TagCreateData>;

export type TagWithUsageCount = Prisma.TagGetPayload<{
  include: {
    _count: {
      select: {
        payables: true;
        receivables: true;
      };
    };
  };
}>;

@Injectable()
export class TagsRepository extends BaseTenantRepository<
  Tag,
  TagCreateData,
  TagUpdateData
> {
  constructor(prisma: PrismaService) {
    super(prisma, 'Tag', false, { name: 'asc' });
  }

  protected getDelegate(client: DatabaseClient): TenantModelDelegate<Tag> {
    return client.tag as unknown as TenantModelDelegate<Tag>;
  }

  async findAllWithUsageCount(
    organizationId: string,
    tx?: TransactionContext
  ): Promise<TagWithUsageCount[]> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      return await db.tag.findMany({
        where: { organizationId },
        orderBy: this.defaultOrderBy,
        include: {
          _count: {
            select: {
              payables: true,
              receivables: true,
            },
          },
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async findByName(
    organizationId: string,
    name: string,
    excludeId?: string,
    tx?: TransactionContext
  ): Promise<Tag | null> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      return await db.tag.findFirst({
        where: {
          organizationId,
          name: name.toUpperCase(),
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async countByIdsInOrganization(
    organizationId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<number> {
    if (tagIds.length === 0) {
      return 0;
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.tag.count({
      where: {
        organizationId,
        id: { in: tagIds },
      },
    });
  }
}
