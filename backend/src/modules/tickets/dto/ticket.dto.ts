import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SupportTicketAuthorRole,
  SupportTicketDecision,
  SupportTicketDecisionReason,
  SupportTicketStage,
  SupportTicketStatus,
  SupportTicketType,
} from '../../../infrastructure/database/prisma-client';
import {
  AdminFinalDecisionAction,
  AdminFirstResponseAction,
} from '../tickets.constants';
import { AdminTicketQueue } from '../../../infrastructure/database/repositories/support-tickets.repository';

function trimString({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateTicketDto {
  @ApiProperty({ enum: SupportTicketType })
  @IsEnum(SupportTicketType, {
    message: 'Tipo de ticket inválido. Use BUG, IMPROVEMENT ou FEEDBACK.',
  })
  type!: SupportTicketType;

  @ApiProperty({ example: 'Erro ao filtrar contas a pagar por período' })
  @Transform(trimString)
  @IsString({ message: 'Assunto inválido.' })
  @IsNotEmpty({ message: 'Assunto é obrigatório.' })
  @MaxLength(160, { message: 'Assunto deve ter no máximo 160 caracteres.' })
  subject!: string;

  @ApiProperty({
    example: 'Ao selecionar o filtro de datas, a listagem permanece vazia.',
  })
  @Transform(trimString)
  @IsString({ message: 'Descrição inválida.' })
  @IsNotEmpty({ message: 'Descrição é obrigatória.' })
  @MaxLength(5000, {
    message: 'Descrição deve ter no máximo 5000 caracteres.',
  })
  description!: string;

  @ApiPropertyOptional({
    example: ['payables', 'reports'],
    type: [String],
    description: 'Menus/áreas opcionais relacionadas ao ticket',
  })
  @Transform(({ value }) => {
    if (!Array.isArray(value)) return value;
    const normalized = value
      .filter((item): item is string => typeof item === 'string')
      .map(item => item.trim())
      .filter(Boolean);
    return Array.from(new Set(normalized));
  })
  @IsOptional()
  @IsArray({ message: 'Áreas relacionadas inválidas.' })
  @ArrayMaxSize(20, {
    message: 'Selecione no máximo 20 áreas relacionadas.',
  })
  @IsString({ each: true, message: 'Cada área relacionada deve ser um texto.' })
  @MaxLength(64, {
    each: true,
    message: 'Cada área relacionada deve ter no máximo 64 caracteres.',
  })
  relatedMenus?: string[];
}

export class ReplyTicketDto {
  @ApiProperty({
    example: 'O erro acontece quando filtro do dia 01 ao dia 30 no mês atual.',
  })
  @Transform(trimString)
  @IsString({ message: 'Réplica inválida.' })
  @IsNotEmpty({ message: 'O texto da réplica é obrigatório.' })
  @MaxLength(5000, {
    message: 'A réplica deve ter no máximo 5000 caracteres.',
  })
  content!: string;
}

export class CloseTicketDto {
  @ApiProperty({
    example: 'Já entendi como funciona o filtro.',
  })
  @Transform(trimString)
  @IsString({ message: 'Justificativa inválida.' })
  @IsNotEmpty({ message: 'A justificativa para encerrar o ticket é obrigatória.' })
  @MaxLength(5000, {
    message: 'A justificativa deve ter no máximo 5000 caracteres.',
  })
  content!: string;
}

export class AdminRespondTicketDto {
  @ApiProperty({ enum: AdminFirstResponseAction })
  @IsEnum(AdminFirstResponseAction, {
    message:
      'Ação inválida. Use REQUEST_CLARIFICATION, ACCEPT ou REJECT.',
  })
  action!: AdminFirstResponseAction;

  @ApiProperty({
    example: 'Pode informar qual filtro de status estava selecionado?',
  })
  @Transform(trimString)
  @IsString({ message: 'Mensagem inválida.' })
  @IsNotEmpty({ message: 'A mensagem da resposta é obrigatória.' })
  @MaxLength(5000, {
    message: 'A mensagem deve ter no máximo 5000 caracteres.',
  })
  content!: string;

  @ApiPropertyOptional({ enum: SupportTicketDecisionReason })
  @IsOptional()
  @IsEnum(SupportTicketDecisionReason, {
    message: 'Motivo da decisão inválido.',
  })
  decisionReason?: SupportTicketDecisionReason;
}

export class AdminFinalResponseTicketDto {
  @ApiProperty({ enum: AdminFinalDecisionAction })
  @IsEnum(AdminFinalDecisionAction, {
    message: 'Decisão final inválida. Use ACCEPT ou REJECT.',
  })
  action!: AdminFinalDecisionAction;

  @ApiProperty({
    example: 'Bug reproduzido e encaminhado para correção no próximo ciclo.',
  })
  @Transform(trimString)
  @IsString({ message: 'Justificativa inválida.' })
  @IsNotEmpty({ message: 'A justificativa da tréplica final é obrigatória.' })
  @MaxLength(5000, {
    message: 'A justificativa deve ter no máximo 5000 caracteres.',
  })
  content!: string;

  @ApiProperty({ enum: SupportTicketDecisionReason })
  @IsEnum(SupportTicketDecisionReason, {
    message: 'Motivo da decisão é obrigatório e deve ser válido.',
  })
  decisionReason!: SupportTicketDecisionReason;
}

export class ListUserTicketsQueryDto {
  @ApiPropertyOptional({ enum: SupportTicketStatus })
  @IsOptional()
  @IsEnum(SupportTicketStatus, { message: 'Status de ticket inválido.' })
  status?: SupportTicketStatus;

  @ApiPropertyOptional({ enum: SupportTicketType })
  @IsOptional()
  @IsEnum(SupportTicketType, { message: 'Tipo de ticket inválido.' })
  type?: SupportTicketType;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class ListAdminTicketsQueryDto {
  @ApiPropertyOptional({
    enum: ['PENDING_ADMIN', 'WAITING_USER', 'CLOSED', 'ALL'],
    default: 'PENDING_ADMIN',
  })
  @IsOptional()
  @IsIn(['PENDING_ADMIN', 'WAITING_USER', 'CLOSED', 'ALL'], {
    message: 'Fila inválida.',
  })
  queue?: AdminTicketQueue = 'PENDING_ADMIN';

  @ApiPropertyOptional({ enum: SupportTicketType })
  @IsOptional()
  @IsEnum(SupportTicketType, { message: 'Tipo de ticket inválido.' })
  type?: SupportTicketType;

  @ApiPropertyOptional({ enum: SupportTicketDecision })
  @IsOptional()
  @IsEnum(SupportTicketDecision, { message: 'Decisão inválida.' })
  decision?: SupportTicketDecision;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4', { message: 'Identificador de organização inválido.' })
  organizationId?: string;

  @ApiPropertyOptional()
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export interface TicketPersonDto {
  id: string;
  name: string;
  email: string;
}

export interface TicketOrganizationDto {
  id: string;
  name: string;
}

export interface TicketEntryResponseDto {
  id: string;
  stage: SupportTicketStage;
  authorRole: SupportTicketAuthorRole;
  author: TicketPersonDto | null;
  content: string;
  createdAt: string;
}

export interface TicketSummaryResponseDto {
  id: string;
  protocolNumber: number;
  protocolCode: string;
  type: SupportTicketType;
  status: SupportTicketStatus;
  subject: string;
  relatedMenus: string[];
  decision: SupportTicketDecision | null;
  decisionReason: SupportTicketDecisionReason | null;
  createdByUser: TicketPersonDto | null;
  organization: TicketOrganizationDto | null;
  respondedByAdmin: TicketPersonDto | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketDetailResponseDto extends TicketSummaryResponseDto {
  entries: TicketEntryResponseDto[];
}

export interface PaginatedTicketsResponseDto {
  items: TicketSummaryResponseDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
