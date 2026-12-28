import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsDateString,
  IsArray,
  IsUUID,
  Min,
  Max,
  IsInt,
  Validate,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  Matches,
  ArrayUnique,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import { IsDateArrayAscendingConstraint } from '../validators';
import { PaymentMethod } from '../../infrastructure/database/prisma-client';
import { CalendarReminderInputDto } from '../../modules/integrations/google-calendar/dto/google-calendar.dto';
import { CreateRecurrenceInputDto } from '../../modules/recurrences/dto/recurrence.dto';

function parseCsvArray({ value }: { value: unknown }): unknown {
  if (typeof value === 'string') {
    return value.split(',').map((s: string) => s.trim());
  }
  return value;
}

function roundToTwoDecimals({ value }: { value: unknown }): unknown {
  return typeof value === 'number' ? Math.round(value * 100) / 100 : value;
}

export class CreatePaymentOnAccountDto {
  @ApiProperty({
    type: [Number],
    example: [1, 2],
    description:
      'Números das parcelas a serem baixadas (ex: [1, 2, 3] para baixar as 3 primeiras)',
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecione pelo menos uma parcela para baixar' })
  @IsInt({ each: true })
  @Min(1, { each: true, message: 'Número de parcela deve ser maior que zero' })
  installmentNumbers!: number[];

  @ApiProperty({
    example: '2026-01-13T14:30:00.000Z',
    description: 'Data e hora da operação (ISO datetime, deve ser <= hoje)',
  })
  @IsDateString()
  paymentDate!: string;

  @ApiProperty({
    enum: PaymentMethod,
    example: PaymentMethod.PIX,
    description: 'Método de pagamento/recebimento utilizado',
  })
  @IsEnum(PaymentMethod, { message: 'Método de pagamento inválido' })
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({
    example: 'Comprovante PIX 123456',
    description: 'Referência ou comprovante da operação',
  })
  @IsString()
  @IsOptional()
  reference?: string;

  @ApiPropertyOptional({
    example: 'Operação realizada via app',
    description: 'Observações sobre a operação',
  })
  @IsString()
  @IsOptional()
  notes?: string;
}

export class AppendAccountInstallmentsDto {
  @ApiProperty({
    example: 10000,
    description: 'Valor adicional total em centavos (R$ 100,00 = 10000)',
  })
  @IsInt()
  @Min(1)
  @Max(999999999999999)
  @Type(() => Number)
  amountCents!: number;

  @ApiProperty({ example: 3, minimum: 1, maximum: 120 })
  @IsInt()
  @Min(1)
  @Max(120)
  @Type(() => Number)
  installmentCount!: number;

  @ApiProperty({ type: [String], example: ['2026-04-15', '2026-05-15'] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(120)
  @ArrayUnique()
  @IsDateString({}, { each: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  @Validate(IsDateArrayAscendingConstraint)
  dueDates!: string[];
}

export class BaseCreateAccountDto {
  @ApiPropertyOptional({ example: 'uuid-da-categoria', nullable: true })
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  @IsOptional()
  categoryId?: string | null;

  @ApiProperty({ example: 1500 })
  @IsNumber({}, { message: 'Valor deve ser um número válido' })
  @Min(0.01, { message: 'Valor deve ser maior que zero' })
  @Type(() => Number)
  @Transform(roundToTwoDecimals)
  amount!: number;

  @ApiPropertyOptional({ example: 'Observações' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-tag-1', 'uuid-tag-2'],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  tagIds?: string[];

  @ApiPropertyOptional({
    example: 1,
    minimum: 1,
    maximum: 120,
    default: 1,
    description:
      'Quantidade de parcelas (1 = pagamento único, 2-120 = parcelado)',
  })
  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  @Type(() => Number)
  installmentCount?: number = 1;

  @ApiProperty({
    type: [String],
    example: ['2026-01-15', '2026-02-15', '2026-03-15'],
    description:
      'Array de datas de vencimento (YYYY-MM-DD). Para conta única, enviar array com 1 data.',
  })
  @IsArray()
  @IsDateString({}, { each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(120)
  @Validate(IsDateArrayAscendingConstraint)
  dueDates!: string[];

  @ApiPropertyOptional({
    type: CreatePaymentOnAccountDto,
    description:
      'Baixa opcional durante a criação. Permite quitar parcelas completas imediatamente.',
  })
  @ValidateNested()
  @Type(() => CreatePaymentOnAccountDto)
  @IsOptional()
  payment?: CreatePaymentOnAccountDto;

  @ApiPropertyOptional({
    type: CalendarReminderInputDto,
    description:
      'Configuração opcional para agendar lembretes de vencimento no Google Calendar do usuário.',
  })
  @ValidateNested()
  @Type(() => CalendarReminderInputDto)
  @IsOptional()
  calendarReminder?: CalendarReminderInputDto;

  @ApiPropertyOptional({
    type: CreateRecurrenceInputDto,
    description:
      'Configuração opcional para criar contas recorrentes de parcela única.',
  })
  @ValidateNested()
  @Type(() => CreateRecurrenceInputDto)
  @IsOptional()
  recurrence?: CreateRecurrenceInputDto;
}

export enum AccountSortBy {
  NEXT_DUE_DATE = 'nextDueDate',
  AMOUNT = 'amount',
  COUNTERPARTY = 'counterparty',
  STATUS = 'status',
  CREATED_AT = 'createdAt',
}

export enum AccountSortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class BaseAccountFilterDto {
  @ApiPropertyOptional({
    example: 'Energia',
    description: 'Busca textual por nome do fornecedor/cliente, observações ou categoria',
  })
  @IsString()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value
  )
  search?: string;

  @ApiPropertyOptional({
    enum: AccountSortBy,
    example: AccountSortBy.NEXT_DUE_DATE,
  })
  @IsEnum(AccountSortBy, { message: 'Campo de ordenação inválido' })
  @IsOptional()
  sortBy?: AccountSortBy;

  @ApiPropertyOptional({
    enum: AccountSortOrder,
    example: AccountSortOrder.ASC,
  })
  @IsEnum(AccountSortOrder, { message: 'Direção de ordenação inválida' })
  @IsOptional()
  sortOrder?: AccountSortOrder;

  @ApiPropertyOptional({ example: 'uuid-da-categoria' })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-tag-1', 'uuid-tag-2'],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  @Transform(parseCsvArray)
  tagIds?: string[];

  @ApiPropertyOptional({ example: '2025-12-01' })
  @IsDateString()
  @IsOptional()
  installmentDueDateFrom?: string;

  @ApiPropertyOptional({ example: '2025-12-31' })
  @IsDateString()
  @IsOptional()
  installmentDueDateTo?: string;

  @ApiPropertyOptional({
    example: '2026-02',
    description: 'Mês do próximo vencimento (YYYY-MM)',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'Formato inválido. Use YYYY-MM' })
  @IsOptional()
  nextDueMonth?: string;

  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  skip?: number;

  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: 100 })
  @IsNumber()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  take?: number;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-tag-1', 'uuid-tag-2'],
    description:
      'Tags das parcelas (filtra contas que possuem parcelas com essas tags)',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  @Transform(parseCsvArray)
  installmentTagIds?: string[];

  @ApiPropertyOptional({
    example: true,
    description:
      'Indica que a listagem web agrupa visualmente contas da mesma recorrência',
  })
  @IsBoolean()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  groupByRecurrence?: boolean;
}

export class UpdateInstallmentDto {
  @ApiPropertyOptional({ example: 250.5 })
  @IsOptional()
  @IsNumber({}, { message: 'Valor deve ser um número válido' })
  @Min(0.01, { message: 'Valor deve ser maior que zero' })
  @Type(() => Number)
  @Transform(roundToTwoDecimals)
  amount?: number;

  @ApiPropertyOptional({ example: '2024-12-25' })
  @IsOptional()
  @IsDateString({}, { message: 'Data de vencimento inválida' })
  dueDate?: string;

  @ApiPropertyOptional({ example: 'Observações sobre a parcela' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-tag-1', 'uuid-tag-2'],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  tagIds?: string[];
}
