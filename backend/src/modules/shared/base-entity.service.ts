import { ConflictException, NotFoundException } from '@nestjs/common';
import { TenantEntityRepository } from '../../infrastructure/database';

/**
 * Serviço base com operações CRUD multi-tenant delegadas a um `TenantEntityRepository`.
 */
export abstract class BaseEntityService<
  TModel,
  TCreateDto extends object,
  TUpdateDto extends object,
> {
  constructor(
    protected readonly repository: TenantEntityRepository<
      TModel,
      TCreateDto,
      TUpdateDto
    >,
    private readonly entityDisplayName: string
  ) {}

  async findAll(
    organizationId: string,
    includeInactive = false
  ): Promise<TModel[]> {
    return this.repository.findAll(organizationId, includeInactive);
  }

  async findOne(id: string, organizationId: string): Promise<TModel> {
    const entity = await this.repository.findById(id, organizationId);

    if (!entity) {
      throw new NotFoundException(
        `${this.entityDisplayName} não encontrado(a)`
      );
    }

    return entity;
  }

  async create(organizationId: string, createDto: TCreateDto): Promise<TModel> {
    await this.checkUniqueConstraints(organizationId, createDto);

    return this.repository.create(organizationId, createDto);
  }

  async update(
    id: string,
    organizationId: string,
    updateDto: TUpdateDto
  ): Promise<TModel> {
    await this.findOne(id, organizationId);
    await this.checkUniqueConstraints(organizationId, updateDto, id);

    return this.repository.update(id, organizationId, updateDto);
  }

  async remove(id: string, organizationId: string): Promise<TModel> {
    const entity = await this.findOne(id, organizationId);
    const isInUse = await this.checkIfInUse(id, organizationId);

    if (isInUse) {
      if (this.repository.supportsSoftDelete) {
        return this.repository.softDelete(id, organizationId);
      }

      throw new ConflictException(
        `${this.entityDisplayName} não pode ser excluído(a) pois está em uso`
      );
    }

    await this.repository.delete(id, organizationId);
    return entity;
  }

  /* eslint-disable @typescript-eslint/no-unused-vars */
  protected async checkIfInUse(
    id: string,
    organizationId: string
  ): Promise<boolean> {
    return false;
  }
  /* eslint-enable @typescript-eslint/no-unused-vars */

  /* eslint-disable @typescript-eslint/no-unused-vars */
  protected async checkUniqueConstraints(
    organizationId: string,
    dto: Partial<TCreateDto | TUpdateDto>,
    excludeId?: string
  ): Promise<void> {}
  /* eslint-enable @typescript-eslint/no-unused-vars */
}
