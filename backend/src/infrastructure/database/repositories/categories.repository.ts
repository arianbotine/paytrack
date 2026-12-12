import { Injectable } from '@nestjs/common';
import { Category, CategoryType, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { DatabaseClient, resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import {
  BaseTenantRepository,
  TenantModelDelegate,
} from './base-tenant.repository';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface CategoryCreateData {
  name: string;
  type: CategoryType;
  color?: string | null;
  description?: string | null;
}

export interface CategoryUpdateData extends Partial<CategoryCreateData> {
  isActive?: boolean;
}

export type CategoryWithUsageCount = Prisma.CategoryGetPayload<{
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
export class CategoriesRepository extends BaseTenantRepository<
  Category,
  CategoryCreateData,
  CategoryUpdateData
> {
  constructor(prisma: PrismaService) {
    super(prisma, 'Categoria', true, { name: 'asc' });
  }

  protected getDelegate(
    client: DatabaseClient
  ): TenantModelDelegate<Category> {
    return client.category as unknown as TenantModelDelegate<Category>;
  }

  async findAllWithUsageCount(
    organizationId: string,
    includeInactive = false,
    type?: CategoryType,
    tx?: TransactionContext
  ): Promise<CategoryWithUsageCount[]> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      const where: Prisma.CategoryWhereInput = { organizationId };

      if (type) {
        where.type = type;
      }

      if (!includeInactive) {
        where.isActive = true;
      }

      return await db.category.findMany({
        where,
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

  async findByNameAndType(
    organizationId: string,
    name: string,
    type: CategoryType,
    excludeId?: string,
    tx?: TransactionContext
  ): Promise<Category | null> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      return await db.category.findFirst({
        where: {
          organizationId,
          name: name.toUpperCase(),
          type,
          ...(excludeId ? { NOT: { id: excludeId } } : {}),
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }
}
