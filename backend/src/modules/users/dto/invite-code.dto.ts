import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  InviteCodePurpose,
  UserRole,
} from '../../../infrastructure/database/prisma-client';

export const MIN_INVITE_CODE_EXPIRES_IN_MINUTES = 1;
export const MAX_INVITE_CODE_EXPIRES_IN_MINUTES = 1440;

export type InviteCodeStatus = 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED';

export class CreateInviteCodeDto {
  @ApiProperty({ enum: UserRole, example: UserRole.VIEWER })
  @IsEnum(UserRole, { message: 'Papel inválido' })
  role!: UserRole;

  @ApiProperty({
    example: 120,
    minimum: MIN_INVITE_CODE_EXPIRES_IN_MINUTES,
    maximum: MAX_INVITE_CODE_EXPIRES_IN_MINUTES,
    description:
      'Validade em minutos (entre 1 minuto e 24 horas / 1440 minutos)',
  })
  @Type(() => Number)
  @IsInt({ message: 'Validade deve ser um número inteiro de minutos' })
  @Min(MIN_INVITE_CODE_EXPIRES_IN_MINUTES, {
    message: 'A validade mínima é de 1 minuto',
  })
  @Max(MAX_INVITE_CODE_EXPIRES_IN_MINUTES, {
    message: 'A validade máxima é de 24 horas (1440 minutos)',
  })
  expiresInMinutes!: number;
}

export class AdminCreateInviteCodeDto {
  @ApiPropertyOptional({
    enum: InviteCodePurpose,
    default: InviteCodePurpose.JOIN_ORGANIZATION,
  })
  @IsOptional()
  @IsEnum(InviteCodePurpose, { message: 'Finalidade do código inválida' })
  purpose?: InviteCodePurpose;

  @ApiPropertyOptional({ example: 'uuid-da-organizacao' })
  @ValidateIf(
    o => (o.purpose ?? InviteCodePurpose.JOIN_ORGANIZATION) === InviteCodePurpose.JOIN_ORGANIZATION
  )
  @IsUUID('4', { message: 'Organização inválida' })
  @IsNotEmpty({ message: 'Organização é obrigatória' })
  organizationId?: string;

  @ApiPropertyOptional({ enum: UserRole, example: UserRole.VIEWER })
  @ValidateIf(
    o => (o.purpose ?? InviteCodePurpose.JOIN_ORGANIZATION) === InviteCodePurpose.JOIN_ORGANIZATION
  )
  @IsEnum(UserRole, { message: 'Papel inválido' })
  role?: UserRole;

  @ApiPropertyOptional({
    example: 10,
    minimum: 1,
    nullable: true,
    description:
      'Limite inicial de usuários aplicado à organização criada por este código (null = ilimitado)',
  })
  @ValidateIf(
    o => o.initialMaxUsers !== undefined && o.initialMaxUsers !== null
  )
  @Type(() => Number)
  @IsInt({ message: 'O limite inicial de usuários deve ser um número inteiro' })
  @Min(1, { message: 'O limite inicial de usuários deve ser pelo menos 1' })
  @IsOptional()
  initialMaxUsers?: number | null;

  @ApiProperty({
    example: 120,
    minimum: MIN_INVITE_CODE_EXPIRES_IN_MINUTES,
    maximum: MAX_INVITE_CODE_EXPIRES_IN_MINUTES,
    description:
      'Validade em minutos (entre 1 minuto e 24 horas / 1440 minutos)',
  })
  @Type(() => Number)
  @IsInt({ message: 'Validade deve ser um número inteiro de minutos' })
  @Min(MIN_INVITE_CODE_EXPIRES_IN_MINUTES, {
    message: 'A validade mínima é de 1 minuto',
  })
  @Max(MAX_INVITE_CODE_EXPIRES_IN_MINUTES, {
    message: 'A validade máxima é de 24 horas (1440 minutos)',
  })
  expiresInMinutes!: number;
}

export class ListAdminInviteCodesQueryDto {
  @ApiPropertyOptional({ example: 'uuid-da-organizacao' })
  @IsOptional()
  @IsUUID('4', { message: 'Organização inválida' })
  organizationId?: string;

  @ApiPropertyOptional({ enum: InviteCodePurpose })
  @IsOptional()
  @IsEnum(InviteCodePurpose, { message: 'Finalidade do código inválida' })
  purpose?: InviteCodePurpose;
}

export interface OrganizationCapacityResponse {
  maxUsers: number | null;
  activeUsersCount: number;
  activeCodesCount: number;
  usedSlots: number;
  remainingSlots: number | null;
  isAtLimit: boolean;
}

export interface InviteCodeResponse {
  id: string;
  code: string;
  purpose: InviteCodePurpose;
  role: UserRole;
  initialMaxUsers: number | null;
  status: InviteCodeStatus;
  expiresAt: string;
  createdAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  organization: {
    id: string;
    name: string;
    isActive: boolean;
  } | null;
  createdBy: {
    id: string;
    name: string;
    email: string;
  } | null;
  usedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
}
