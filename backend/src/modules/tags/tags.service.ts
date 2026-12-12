import { ConflictException, Injectable } from '@nestjs/common';
import { Tag } from '../../infrastructure/database/prisma-client';
import {
  PayablesRepository,
  ReceivablesRepository,
  TagsRepository,
} from '../../infrastructure/database';
import { CreateTagDto, UpdateTagDto } from './dto/tag.dto';
import { BaseEntityService } from '../shared/base-entity.service';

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
