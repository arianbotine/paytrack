import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { OrganizationsRepository } from '../../infrastructure/database';
import {
  CreateOrganizationDto,
  UpdateOrganizationDto,
} from './dto/organization.dto';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly organizationsRepository: OrganizationsRepository
  ) {}

  async findOne(id: string) {
    const organization = await this.organizationsRepository.findById(id);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    return organization;
  }

  async update(
    id: string,
    updateDto: UpdateOrganizationDto,
    actorRole?: UserRole
  ) {
    if (
      updateDto.schedulingEnabled !== undefined &&
      actorRole !== undefined &&
      actorRole !== UserRole.OWNER
    ) {
      throw new ForbiddenException(
        'Apenas proprietários podem ativar ou desativar o módulo de agendamentos'
      );
    }

    const currentOrg = await this.findOne(id);

    if (
      updateDto.document !== undefined &&
      updateDto.document !== currentOrg.document &&
      updateDto.document?.trim()
    ) {
      const existing = await this.organizationsRepository.findByDocument(
        updateDto.document.trim(),
        id
      );

      if (existing) {
        throw new ConflictException('CNPJ já cadastrado em outra organização');
      }
    }

    return this.organizationsRepository.update(id, {
      ...updateDto,
      ...(updateDto.document !== undefined
        ? { document: updateDto.document?.trim() || null }
        : {}),
    });
  }

  async findAll() {
    return this.organizationsRepository.findAllWithCounts();
  }

  async create(createDto: CreateOrganizationDto) {
    if (createDto.document?.trim()) {
      const existing = await this.organizationsRepository.findByDocument(
        createDto.document.trim()
      );

      if (existing) {
        throw new ConflictException('CNPJ já cadastrado');
      }
    }

    return this.organizationsRepository.create({
      ...createDto,
      document: createDto.document || null,
    });
  }

  async getOrganizationWithUsers(id: string) {
    const organization =
      await this.organizationsRepository.findByIdWithUsers(id);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    return {
      ...organization,
      users: organization.users.map(uo => ({
        id: uo.user.id,
        email: uo.user.email,
        name: uo.user.name,
        role: uo.role,
        isSystemAdmin: uo.user.isSystemAdmin,
        isActive: uo.isActive && uo.user.isActive,
      })),
    };
  }
}
