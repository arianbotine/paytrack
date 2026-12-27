import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  InviteCodePurpose,
  UserRole,
} from '../../../infrastructure/database/prisma-client';

export class LoginDto {
  @ApiProperty({ example: 'admin@paytrack.com' })
  @IsEmail({}, { message: 'Email inválido' })
  @IsNotEmpty({ message: 'Email é obrigatório' })
  email!: string;

  @ApiProperty({ example: 'admin123' })
  @IsString()
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  password!: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'Maria Silva' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nome inválido' })
  @IsNotEmpty({ message: 'Nome é obrigatório' })
  @MaxLength(100, { message: 'Nome deve ter no máximo 100 caracteres' })
  name!: string;

  @ApiProperty({ example: 'maria@empresa.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value
  )
  @IsEmail({}, { message: 'Email inválido' })
  @IsNotEmpty({ message: 'Email é obrigatório' })
  email!: string;

  @ApiProperty({ example: 'minhasenha123' })
  @IsString({ message: 'Senha inválida' })
  @MinLength(6, { message: 'Senha deve ter no mínimo 6 caracteres' })
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  password!: string;
}

export class SelectOrganizationDto {
  @ApiProperty({ example: 'uuid' })
  @IsUUID('4', { message: 'Organization ID inválido' })
  @IsNotEmpty({ message: 'Organization ID é obrigatório' })
  organizationId!: string;
}

export class InspectInviteCodeDto {
  @ApiProperty({ example: 'ABC-DEF' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Código de acesso inválido' })
  @IsNotEmpty({ message: 'Código de acesso é obrigatório' })
  code!: string;
}

export class InspectInviteCodeResponseDto {
  @ApiProperty({ enum: InviteCodePurpose })
  purpose!: InviteCodePurpose;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiPropertyOptional({ nullable: true, example: 'Empresa Alfa' })
  organizationName!: string | null;
}

export class RedeemInviteCodeDto {
  @ApiProperty({ example: 'ABC-DEF' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Código de acesso inválido' })
  @IsNotEmpty({ message: 'Código de acesso é obrigatório' })
  code!: string;

  @ApiPropertyOptional({
    example: 'Empresa Alfa Ltda',
    description:
      'Obrigatório ao resgatar códigos de criação de nova organização',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'Nome da organização inválido' })
  @MaxLength(150, {
    message: 'Nome da organização deve ter no máximo 150 caracteres',
  })
  organizationName?: string;

  @ApiPropertyOptional({
    example: '12345678000199',
    description: 'CNPJ/Documento opcional da nova organização',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value
  )
  @IsOptional()
  @IsString({ message: 'CNPJ inválido' })
  @MaxLength(32, { message: 'CNPJ deve ter no máximo 32 caracteres' })
  document?: string;
}

export class GoogleLoginDto {
  @ApiProperty({
    description: 'ID Token emitido pelo Google Identity Services (GIS)',
  })
  @IsString({ message: 'ID Token do Google inválido' })
  @IsNotEmpty({ message: 'ID Token do Google é obrigatório' })
  idToken!: string;
}

export class AuthResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty()
  user!: {
    id: string;
    email: string;
    name: string;
    isSystemAdmin: boolean;
    currentOrganization?: {
      id: string;
      name: string;
      role: string;
    };
    availableOrganizations: Array<{
      id: string;
      name: string;
      role: string;
    }>;
  };
}

export interface JwtPayload {
  sub: string;
  email: string;
  organizationId?: string;
  role?: string;
  isSystemAdmin: boolean;
}
