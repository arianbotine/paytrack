import { ConflictException, Injectable } from '@nestjs/common';
import { Tag } from '../../infrastructure/database/prisma-client';
import {
  PayablesRepository,
  ReceivablesRepository,
  TagsRepository,
} from '../../infrastructure/database';
import { CreateTagDto, UpdateTagDto } from './dto/tag.dto';
import { BaseEntityService } from '../shared/base-entity.service';
import { pickLeastUsedColor } from '../../shared/utils/entity-colors';

@Injectable()
export class TagsService extends BaseEntityService<
  Tag,
  CreateTagDto,
  UpdateTagDto
> {
  constructor(
    private readonly tagsRepository: TagsRepository,
    private readonly payablesRepository: PayablesRepository,
    private readonly receivablesRepository: ReceivablesRepository
  ) {
    super(tagsRepository, 'Tag');
  }

  async create(organizationId: string, createDto: CreateTagDto): Promise<Tag> {
    if (createDto.color?.trim()) {
      return super.create(organizationId, createDto);
    }

    const existingTags = await this.tagsRepository.findAll(organizationId);
    const suggestedColor = pickLeastUsedColor(
      existingTags.map(tag => tag.color)
    );

    return super.create(organizationId, {
      ...createDto,
      color: suggestedColor,
    });
  }

  async findAll(organizationId: string) {
    return this.tagsRepository.findAllWithUsageCount(organizationId);
  }

  protected async checkUniqueConstraints(
    organizationId: string,
    dto: Partial<CreateTagDto | UpdateTagDto>,
    excludeId?: string
  ): Promise<void> {
    if (!dto.name) {
      return;
    }

    const existing = await this.tagsRepository.findByName(
      organizationId,
      dto.name,
      excludeId
    );

    if (existing) {
      throw new ConflictException('Tag já existe com este nome');
    }
  }

  protected async checkIfInUse(
    id: string,
    organizationId: string
  ): Promise<boolean> {
    const [payablesCount, receivablesCount] = await Promise.all([
      this.payablesRepository.countByTag(id, organizationId),
      this.receivablesRepository.countByTag(id, organizationId),
    ]);

    return payablesCount + receivablesCount > 0;
  }
}
