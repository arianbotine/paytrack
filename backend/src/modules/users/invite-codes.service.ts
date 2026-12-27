import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import {
  OrganizationInviteCodesRepository,
  OrganizationInviteCodeWithRelations,
  OrganizationsRepository,
  TransactionManager,
} from '../../infrastructure/database';
import {
  InviteCodePurpose,
  UserRole,
} from '../../infrastructure/database/prisma-client';
import {
  AdminCreateInviteCodeDto,
  CreateInviteCodeDto,
  InviteCodeResponse,
  InviteCodeStatus,
  MAX_INVITE_CODE_EXPIRES_IN_MINUTES,
  MIN_INVITE_CODE_EXPIRES_IN_MINUTES,
  OrganizationCapacityResponse,
} from './dto/invite-code.dto';

export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;
const MAX_GENERATION_ATTEMPTS = 5;

export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function generateRawInviteCode(): string {
  let code = '';
  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    code += INVITE_CODE_ALPHABET[randomInt(0, INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

export function resolveInviteCodeStatus(
  record: Pick<
    OrganizationInviteCodeWithRelations,
    'revokedAt' | 'usedAt' | 'expiresAt'
  >,
  now: Date = new Date()
): InviteCodeStatus {
  if (record.revokedAt) {
    return 'REVOKED';
  }
  if (record.usedAt) {
    return 'USED';
  }
  if (record.expiresAt <= now) {
    return 'EXPIRED';
  }
  return 'ACTIVE';
}

@Injectable()
export class InviteCodesService {
  constructor(
    private readonly inviteCodesRepository: OrganizationInviteCodesRepository,
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async createForOrganization(
    organizationId: string,
    createdById: string,
    dto: CreateInviteCodeDto
  ): Promise<InviteCodeResponse> {
    this.assertValidExpiration(dto.expiresInMinutes);

    return this.transactionManager.run(async tx => {
      const organization =
        await this.organizationsRepository.lockSummaryForUpdate(
          organizationId,
          tx
        );

      if (!organization) {
        throw new NotFoundException('Organização não encontrada');
      }

      if (!organization.isActive) {
        throw new BadRequestException(
          'Não é possível gerar código para uma organização inativa'
        );
      }

      const now = new Date();
      if (organization.maxUsers !== null) {
        const [activeUsersCount, activeCodesCount] = await Promise.all([
          this.organizationsRepository.countActiveUsers(organizationId, tx),
          this.inviteCodesRepository.countActiveByOrganization(
            organizationId,
            now,
            tx
          ),
        ]);

        if (activeUsersCount + activeCodesCount >= organization.maxUsers) {
          throw new ConflictException(
            'O limite de usuários e convites ativos desta organização foi atingido. Revogue um código ativo ou amplie o limite da organização.'
          );
        }
      }

      const expiresAt = new Date(now.getTime() + dto.expiresInMinutes * 60_000);

      for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
        const code = generateRawInviteCode();
        const created = await this.inviteCodesRepository.tryCreate(
          {
            organizationId,
            code,
            purpose: InviteCodePurpose.JOIN_ORGANIZATION,
            role: dto.role,
            expiresAt,
            createdById,
          },
          tx
        );

        if (created) {
          return this.toResponse(created, now);
        }
      }

      throw new InternalServerErrorException(
        'Não foi possível gerar um código único. Tente novamente.'
      );
    });
  }

  async createAsAdmin(
    createdById: string,
    dto: AdminCreateInviteCodeDto
  ): Promise<InviteCodeResponse> {
    const purpose = dto.purpose ?? InviteCodePurpose.JOIN_ORGANIZATION;

    if (purpose === InviteCodePurpose.CREATE_ORGANIZATION) {
      return this.createForNewOrganization(createdById, dto);
    }

    if (!dto.organizationId) {
      throw new BadRequestException('Organização é obrigatória');
    }

    if (!dto.role) {
      throw new BadRequestException('Papel é obrigatório');
    }

    return this.createForOrganization(dto.organizationId, createdById, {
      role: dto.role,
      expiresInMinutes: dto.expiresInMinutes,
    });
  }

  private async createForNewOrganization(
    createdById: string,
    dto: AdminCreateInviteCodeDto
  ): Promise<InviteCodeResponse> {
    this.assertValidExpiration(dto.expiresInMinutes);

    if (
      dto.initialMaxUsers !== undefined &&
      dto.initialMaxUsers !== null &&
      (!Number.isInteger(dto.initialMaxUsers) || dto.initialMaxUsers < 1)
    ) {
      throw new BadRequestException(
        'O limite inicial de usuários deve ser um número inteiro maior ou igual a 1'
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + dto.expiresInMinutes * 60_000);

    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
      const code = generateRawInviteCode();
      const created = await this.inviteCodesRepository.tryCreate({
        organizationId: null,
        code,
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
        initialMaxUsers: dto.initialMaxUsers ?? null,
        expiresAt,
        createdById,
      });

      if (created) {
        return this.toResponse(created, now);
      }
    }

    throw new InternalServerErrorException(
      'Não foi possível gerar um código único. Tente novamente.'
    );
  }

  async getOrganizationCapacity(
    organizationId: string
  ): Promise<OrganizationCapacityResponse> {
    const organization =
      await this.organizationsRepository.findSummaryById(organizationId);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    const now = new Date();
    const [activeUsersCount, activeCodesCount] = await Promise.all([
      this.organizationsRepository.countActiveUsers(organizationId),
      this.inviteCodesRepository.countActiveByOrganization(organizationId, now),
    ]);

    const usedSlots = activeUsersCount + activeCodesCount;
    const maxUsers = organization.maxUsers ?? null;
    const remainingSlots =
      maxUsers === null ? null : Math.max(0, maxUsers - usedSlots);

    return {
      maxUsers,
      activeUsersCount,
      activeCodesCount,
      usedSlots,
      remainingSlots,
      isAtLimit: maxUsers !== null && usedSlots >= maxUsers,
    };
  }

  async listByOrganization(
    organizationId: string
  ): Promise<InviteCodeResponse[]> {
    const records =
      await this.inviteCodesRepository.findAllByOrganization(organizationId);
    const now = new Date();
    return records.map(record => this.toResponse(record, now));
  }

  async listAll(
    organizationId?: string,
    purpose?: InviteCodePurpose
  ): Promise<InviteCodeResponse[]> {
    const records = await this.inviteCodesRepository.findAll({
      organizationId,
      purpose,
    });
    const now = new Date();
    return records.map(record => this.toResponse(record, now));
  }

  async revokeForOrganization(
    id: string,
    organizationId: string
  ): Promise<InviteCodeResponse> {
    const record = await this.inviteCodesRepository.findByIdAndOrganization(
      id,
      organizationId
    );

    if (!record) {
      throw new NotFoundException('Código de acesso não encontrado');
    }

    return this.performRevoke(record);
  }

  async revokeAsAdmin(id: string): Promise<InviteCodeResponse> {
    const record = await this.inviteCodesRepository.findById(id);

    if (!record) {
      throw new NotFoundException('Código de acesso não encontrado');
    }

    return this.performRevoke(record);
  }

  private assertValidExpiration(expiresInMinutes: number): void {
    if (
      !Number.isInteger(expiresInMinutes) ||
      expiresInMinutes < MIN_INVITE_CODE_EXPIRES_IN_MINUTES ||
      expiresInMinutes > MAX_INVITE_CODE_EXPIRES_IN_MINUTES
    ) {
      throw new BadRequestException(
        'A validade deve estar entre 1 minuto e 24 horas (1440 minutos)'
      );
    }
  }

  private async performRevoke(
    record: OrganizationInviteCodeWithRelations
  ): Promise<InviteCodeResponse> {
    const now = new Date();
    const status = resolveInviteCodeStatus(record, now);

    if (status === 'USED') {
      throw new BadRequestException('Código de acesso já foi utilizado');
    }
    if (status === 'REVOKED') {
      throw new BadRequestException('Código de acesso já foi revogado');
    }
    if (status === 'EXPIRED') {
      throw new BadRequestException('Código de acesso já expirou');
    }

    const updated = await this.inviteCodesRepository.markRevoked(
      record.id,
      now
    );
    return this.toResponse(updated, now);
  }

  private toResponse(
    record: OrganizationInviteCodeWithRelations,
    now: Date = new Date()
  ): InviteCodeResponse {
    return {
      id: record.id,
      code: record.code,
      purpose: record.purpose,
      role: record.role,
      initialMaxUsers: record.initialMaxUsers ?? null,
      status: resolveInviteCodeStatus(record, now),
      expiresAt: record.expiresAt.toISOString(),
      createdAt: record.createdAt.toISOString(),
      usedAt: record.usedAt ? record.usedAt.toISOString() : null,
      revokedAt: record.revokedAt ? record.revokedAt.toISOString() : null,
      organization: record.organization,
      createdBy: record.createdBy,
      usedBy: record.usedBy,
    };
  }
}
