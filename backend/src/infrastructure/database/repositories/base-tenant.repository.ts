import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { DatabaseClient, resolveDbClient } from '../transaction.manager';
import {
  RepositoryOrderBy,
  TenantEntityRepository,
} from '../types/base-repository.types';
import { TransactionContext } from '../types/transaction.types';
import { PrismaErrorHandler } from '../../../shared/utils/prisma-error-handler';

export interface TenantModelDelegate<TModel> {
  findMany(args: {
    where?: Record<string, unknown>;
    orderBy?: RepositoryOrderBy;
  }): Promise<TModel[]>;
  findFirst(args: {
    where?: Record<string, unknown>;
  }): Promise<TModel | null>;
  create(args: { data: Record<string, unknown> }): Promise<TModel>;
  update(args: {
    where: { id: string };
    data: Record<string, unknown>;
  }): Promise<TModel>;
  delete(args: { where: { id: string } }): Promise<TModel>;
}

/**
 * Base compartilhada para repositories de entidades multi-tenant com operações CRUD padrão,
 * isolamento explícito por `organizationId` e tradução centralizada de erros Prisma.
 */
export abstract class BaseTenantRepository<
  TModel,
  TCreateInput extends object,
  TUpdateInput extends object,
> implements TenantEntityRepository<TModel, TCreateInput, TUpdateInput>
{
  constructor(
    protected readonly prisma: PrismaService,
    protected readonly entityDisplayName: string,
    public readonly supportsSoftDelete: boolean,
    protected readonly defaultOrderBy: RepositoryOrderBy = {
      createdAt: 'desc',
    }
  ) {}

  protected abstract getDelegate(
    client: DatabaseClient
  ): TenantModelDelegate<TModel>;

  async findAll(
    organizationId: string,
    includeInactive = false,
    tx?: TransactionContext
  ): Promise<TModel[]> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      const where: Record<string, unknown> = { organizationId };

      if (!includeInactive && this.supportsSoftDelete) {
        where.isActive = true;
      }

      return await this.getDelegate(db).findMany({
        where,
        orderBy: this.defaultOrderBy,
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async findById(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<TModel | null> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      return await this.getDelegate(db).findFirst({
        where: { id, organizationId },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async create(
    organizationId: string,
    data: TCreateInput,
    tx?: TransactionContext
  ): Promise<TModel> {
    try {
      const db = resolveDbClient(this.prisma, tx);
      return await this.getDelegate(db).create({
        data: {
          ...data,
          organizationId,
        },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async update(
    id: string,
    organizationId: string,
    data: TUpdateInput,
    tx?: TransactionContext
  ): Promise<TModel> {
    try {
      const existing = await this.findById(id, organizationId, tx);
      if (!existing) {
        throw new NotFoundException(
          `${this.entityDisplayName} não encontrado(a)`
        );
      }

      const db = resolveDbClient(this.prisma, tx);
      return await this.getDelegate(db).update({
        where: { id },
        data: { ...(data as Record<string, unknown>) },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async softDelete(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<TModel> {
    try {
      const existing = await this.findById(id, organizationId, tx);
      if (!existing) {
        throw new NotFoundException(
          `${this.entityDisplayName} não encontrado(a)`
        );
      }

      const db = resolveDbClient(this.prisma, tx);
      return await this.getDelegate(db).update({
        where: { id },
        data: { isActive: false },
      });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }

  async delete(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<void> {
    try {
      const existing = await this.findById(id, organizationId, tx);
      if (!existing) {
        throw new NotFoundException(
          `${this.entityDisplayName} não encontrado(a)`
        );
      }

      const db = resolveDbClient(this.prisma, tx);
      await this.getDelegate(db).delete({ where: { id } });
    } catch (error) {
      PrismaErrorHandler.handleError(error, this.entityDisplayName);
    }
  }
}
