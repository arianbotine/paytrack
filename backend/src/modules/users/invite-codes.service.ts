import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import {
  OrganizationInviteCodesRepository,
  OrganizationInviteCodeWithRelations,
  OrganizationsRepository,
} from '../../infrastructure/database';
import {
  CreateInviteCodeDto,
  InviteCodeResponse,
  InviteCodeStatus,
  MAX_INVITE_CODE_EXPIRES_IN_MINUTES,
  MIN_INVITE_CODE_EXPIRES_IN_MINUTES,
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
    private readonly organizationsRepository: OrganizationsRepository
  ) {}

  async createForOrganization(
    organizationId: string,
    createdById: string,
    dto: CreateInviteCodeDto
  ): Promise<InviteCodeResponse> {
    if (
      !Number.isInteger(dto.expiresInMinutes) ||
      dto.expiresInMinutes < MIN_INVITE_CODE_EXPIRES_IN_MINUTES ||
      dto.expiresInMinutes > MAX_INVITE_CODE_EXPIRES_IN_MINUTES
    ) {
      throw new BadRequestException(
        'A validade deve estar entre 1 minuto e 24 horas (1440 minutos)'
      );
    }

    const organization =
      await this.organizationsRepository.findSummaryById(organizationId);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    if (!organization.isActive) {
      throw new BadRequestException(
        'Não é possível gerar código para uma organização inativa'
      );
    }

    const expiresAt = new Date(Date.now() + dto.expiresInMinutes * 60_000);

    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
      const code = generateRawInviteCode();
      const created = await this.inviteCodesRepository.tryCreate({
        organizationId,
        code,
        role: dto.role,
        expiresAt,
        createdById,
      });

      if (created) {
        return this.toResponse(created);
      }
    }

    throw new InternalServerErrorException(
      'Não foi possível gerar um código único. Tente novamente.'
    );
  }

  async listByOrganization(
    organizationId: string
  ): Promise<InviteCodeResponse[]> {
    const records =
      await this.inviteCodesRepository.findAllByOrganization(organizationId);
    const now = new Date();
    return records.map(record => this.toResponse(record, now));
  }

  async listAll(organizationId?: string): Promise<InviteCodeResponse[]> {
    const records = await this.inviteCodesRepository.findAll(
      organizationId ? { organizationId } : undefined
    );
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
      role: record.role,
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
