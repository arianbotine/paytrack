import {
  IsString,
  IsOptional,
  IsEmail,
  IsNotEmpty,
  ValidateIf,
  IsInt,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Empresa ABC' })
  @IsString()
  @IsNotEmpty({ message: 'Nome é obrigatório' })
  name!: string;

  @ApiPropertyOptional({ example: '12345678000199' })
  @IsString()
  @IsOptional()
  @Transform(({ value }) => value?.trim() || undefined)
  document?: string;

  @ApiPropertyOptional({ example: 'contato@empresa.com' })
  @ValidateIf(o => o.email !== undefined && o.email !== null && o.email !== '')
  @IsEmail({}, { message: 'Email deve ter um formato válido' })
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: '(11) 99999-9999' })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'Rua A, 123' })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: 10,
    minimum: 1,
    nullable: true,
    description:
      'Limite máximo de usuários ativos somado a códigos de acesso ativos (null = ilimitado)',
  })
  @ValidateIf(o => o.maxUsers !== undefined && o.maxUsers !== null)
  @IsInt({ message: 'O limite de usuários deve ser um número inteiro' })
  @Min(1, { message: 'O limite de usuários deve ser pelo menos 1' })
  @IsOptional()
  maxUsers?: number | null;

  @ApiPropertyOptional({
    example: 7,
    minimum: 1,
    maximum: 60,
    description: 'Dias de antecedência para alertas de vencimento',
  })
  @IsInt()
  @Min(1)
  @Max(60)
  @IsOptional()
  notificationLeadDays?: number;

  @ApiPropertyOptional({
    example: 60,
    minimum: 15,
    maximum: 300,
    description: 'Intervalo de polling das notificações (segundos)',
  })
  @IsInt()
  @Min(15)
  @Max(300)
  @IsOptional()
  notificationPollingSeconds?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Se deve incluir contas vencidas nas notificações',
  })
  @IsBoolean()
  @IsOptional()
  showOverdueNotifications?: boolean;

  @ApiPropertyOptional({
    example: false,
    description:
      'Ativa o módulo de agendamentos de clientes (alterável apenas por OWNER)',
  })
  @IsBoolean()
  @IsOptional()
  schedulingEnabled?: boolean;

  @ApiPropertyOptional({
    example: 60,
    minimum: 15,
    maximum: 480,
    description: 'Duração padrão de atendimento em minutos',
  })
  @IsInt()
  @Min(15)
  @Max(480)
  @IsOptional()
  schedulingDefaultDurationMinutes?: number;

  @ApiPropertyOptional({
    example: 'America/Sao_Paulo',
    description: 'Fuso horário IANA da agenda da organização',
  })
  @IsString()
  @IsOptional()
  schedulingTimeZone?: string;
}

export class UpdateOrganizationDto extends PartialType(CreateOrganizationDto) {}
