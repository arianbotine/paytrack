import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../../../infrastructure/database/prisma-client';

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
    description: 'Validade em minutos (entre 1 minuto e 24 horas / 1440 minutos)',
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

export class AdminCreateInviteCodeDto extends CreateInviteCodeDto {
  @ApiProperty({ example: 'uuid-da-organizacao' })
  @IsUUID('4', { message: 'Organização inválida' })
  @IsNotEmpty({ message: 'Organização é obrigatória' })
  organizationId!: string;
}

export class ListAdminInviteCodesQueryDto {
  @ApiPropertyOptional({ example: 'uuid-da-organizacao' })
  @IsOptional()
  @IsUUID('4', { message: 'Organização inválida' })
  organizationId?: string;
}

export interface InviteCodeResponse {
  id: string;
  code: string;
  role: UserRole;
  status: InviteCodeStatus;
  expiresAt: string;
  createdAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  organization: {
    id: string;
    name: string;
    isActive: boolean;
  };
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
