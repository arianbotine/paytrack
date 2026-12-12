import { TransactionContext } from './transaction.types';

export type SortDirection = 'asc' | 'desc';

export type RepositoryOrderBy = Record<string, SortDirection>;

/**
 * Contrato comum para repositories de entidades multi-tenant consumidos por `BaseEntityService`.
 */
export interface TenantEntityRepository<TModel, TCreateInput, TUpdateInput> {
  readonly supportsSoftDelete: boolean;
  findAll(
    organizationId: string,
    includeInactive?: boolean,
    tx?: TransactionContext
  ): Promise<TModel[]>;
  findById(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<TModel | null>;
  create(
    organizationId: string,
    data: TCreateInput,
    tx?: TransactionContext
  ): Promise<TModel>;
  update(
    id: string,
    organizationId: string,
    data: TUpdateInput,
    tx?: TransactionContext
  ): Promise<TModel>;
  softDelete(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<TModel>;
  delete(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<void>;
}
