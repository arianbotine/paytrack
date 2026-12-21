import { ConflictException, Injectable } from '@nestjs/common';
import {
  Category,
  CategoryType,
} from '../../infrastructure/database/prisma-client';
import {
  CategoriesRepository,
  PayablesRepository,
  ReceivablesRepository,
} from '../../infrastructure/database';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { BaseEntityService } from '../shared/base-entity.service';
import { pickLeastUsedColor } from '../../shared/utils/entity-colors';

@Injectable()
export class CategoriesService extends BaseEntityService<
  Category,
  CreateCategoryDto,
  UpdateCategoryDto
> {
  constructor(
    private readonly categoriesRepository: CategoriesRepository,
    private readonly payablesRepository: PayablesRepository,
    private readonly receivablesRepository: ReceivablesRepository
  ) {
    super(categoriesRepository, 'Categoria');
  }

  async create(
    organizationId: string,
    createDto: CreateCategoryDto
  ): Promise<Category> {
    if (createDto.color?.trim()) {
      return super.create(organizationId, createDto);
    }

    const existingCategories = await this.categoriesRepository.findAll(
      organizationId,
      false
    );
    const suggestedColor = pickLeastUsedColor(
      existingCategories.map(category => category.color)
    );

    return super.create(organizationId, {
      ...createDto,
      color: suggestedColor,
    });
  }

  async findAll(
    organizationId: string,
    includeInactive = false,
    type?: CategoryType
  ) {
    return this.categoriesRepository.findAllWithUsageCount(
      organizationId,
      includeInactive,
      type
    );
  }

  protected async checkUniqueConstraints(
    organizationId: string,
    dto: Partial<CreateCategoryDto | UpdateCategoryDto>,
    excludeId?: string
  ): Promise<void> {
    if (!dto.name) {
      return;
    }

    let type: CategoryType;

    if ('type' in dto && dto.type) {
      type = dto.type;
    } else if (excludeId) {
      const current = await this.categoriesRepository.findById(
        excludeId,
        organizationId
      );
      if (!current) {
        return;
      }
      type = current.type;
    } else {
      return;
    }

    const existing = await this.categoriesRepository.findByNameAndType(
      organizationId,
      dto.name,
      type,
      excludeId
    );

    if (existing) {
      throw new ConflictException('Categoria já existe com este nome');
    }
  }

  protected async checkIfInUse(
    id: string,
    organizationId: string
  ): Promise<boolean> {
    const [payablesCount, receivablesCount] = await Promise.all([
      this.payablesRepository.countByCategory(id, organizationId),
      this.receivablesRepository.countByCategory(id, organizationId),
    ]);

    return payablesCount + receivablesCount > 0;
  }

  async update(
    id: string,
    organizationId: string,
    updateDto: UpdateCategoryDto
  ) {
    if (updateDto.type !== undefined) {
      const isInUse = await this.checkIfInUse(id, organizationId);
      if (isInUse) {
        throw new ConflictException(
          'Não é possível alterar o tipo de uma categoria que está em uso'
        );
      }
    }

    return super.update(id, organizationId, updateDto);
  }
}
