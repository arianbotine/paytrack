import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AppointmentSeriesBillingMode,
  AppointmentSeriesEndType,
  AppointmentSeriesFrequency,
  AppointmentSeriesMonthlyMode,
  AppointmentStatus,
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../../infrastructure/database/prisma-client';

export enum AppointmentMutationScope {
  SINGLE = 'SINGLE',
  THIS_AND_FOLLOWING = 'THIS_AND_FOLLOWING',
}

export class AvailabilityRuleInputDto {
  @ApiProperty({ example: 1, description: 'Dia da semana (0=Domingo .. 6=Sábado)' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'startTime deve estar no formato HH:mm',
  })
  startTime!: string;

  @ApiProperty({ example: '12:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'endTime deve estar no formato HH:mm',
  })
  endTime!: string;
}

export class UpdateAvailabilityRulesDto {
  @ApiProperty({ type: [AvailabilityRuleInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AvailabilityRuleInputDto)
  rules!: AvailabilityRuleInputDto[];

  @ApiPropertyOptional({ example: 60, minimum: 15, maximum: 480 })
  @IsInt()
  @Min(15)
  @Max(480)
  @IsOptional()
  defaultDurationMinutes?: number;

  @ApiPropertyOptional({ example: 'America/Sao_Paulo' })
  @IsString()
  @IsOptional()
  timeZone?: string;
}

export class CreateSchedulingBlockDto {
  @ApiProperty({ example: '2026-12-31T03:00:00.000Z' })
  @IsDateString({}, { message: 'Data/hora inicial inválida' })
  startsAt!: string;

  @ApiProperty({ example: '2027-01-01T03:00:00.000Z' })
  @IsDateString({}, { message: 'Data/hora final inválida' })
  endsAt!: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  allDay?: boolean;

  @ApiPropertyOptional({ example: 'Feriado - Ano Novo' })
  @IsString()
  @MaxLength(200)
  @IsOptional()
  reason?: string;
}

export class SchedulingBlockFilterDto {
  @ApiPropertyOptional({ example: '2026-12-01T00:00:00.000Z' })
  @IsDateString()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2027-01-31T23:59:59.999Z' })
  @IsDateString()
  @IsOptional()
  to?: string;
}

export class AvailabilityQueryDto {
  @ApiProperty({ example: '2026-12-29' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date deve estar no formato YYYY-MM-DD',
  })
  date!: string;

  @ApiPropertyOptional({ example: 60, minimum: 5, maximum: 480 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  @IsOptional()
  durationMinutes?: number;
}

export class NextAvailabilityQueryDto {
  @ApiPropertyOptional({ example: 60, minimum: 5, maximum: 480 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  @IsOptional()
  durationMinutes?: number;

  @ApiPropertyOptional({ example: 5, minimum: 1, maximum: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({ example: '2026-12-29T18:00:00.000Z' })
  @IsDateString({}, { message: 'Parâmetro from inválido' })
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: 60, minimum: 1, maximum: 90 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  @IsOptional()
  horizonDays?: number;

  @ApiPropertyOptional({ example: 'uuid-do-agendamento' })
  @IsUUID('4', { message: 'Identificador de agendamento inválido' })
  @IsOptional()
  excludeAppointmentId?: string;
}

export class CreateAppointmentDto {
  @ApiPropertyOptional({ example: 'uuid-do-cliente' })
  @IsUUID('4', { message: 'Cliente inválido' })
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-do-cliente-1', 'uuid-do-cliente-2'],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecione pelo menos um cliente' })
  @IsUUID('4', { each: true, message: 'Cliente inválido' })
  @IsOptional()
  customerIds?: string[];

  @ApiProperty({ example: '2026-12-29T13:00:00.000Z' })
  @IsDateString({}, { message: 'Horário inicial inválido' })
  startsAt!: string;

  @ApiProperty({ example: '2026-12-29T14:00:00.000Z' })
  @IsDateString({}, { message: 'Horário final inválido' })
  endsAt!: string;

  @ApiPropertyOptional({ example: 'Sessão de acompanhamento mensal' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'Confirmação explícita de encaixe fora do expediente ou sobre bloqueio',
  })
  @IsBoolean()
  @IsOptional()
  allowOutsideAvailability?: boolean;
}

export class UpdateAppointmentDto {
  @ApiPropertyOptional({ example: 'uuid-do-cliente' })
  @IsUUID('4', { message: 'Cliente inválido' })
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-do-cliente-1', 'uuid-do-cliente-2'],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecione pelo menos um cliente' })
  @IsUUID('4', { each: true, message: 'Cliente inválido' })
  @IsOptional()
  customerIds?: string[];

  @ApiPropertyOptional({ example: '2026-12-29T13:00:00.000Z' })
  @IsDateString({}, { message: 'Horário inicial inválido' })
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-12-29T14:00:00.000Z' })
  @IsDateString({}, { message: 'Horário final inválido' })
  @IsOptional()
  endsAt?: string;

  @ApiPropertyOptional({ example: 'Observação atualizada' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string | null;

  @ApiPropertyOptional({ example: false })
  @IsBoolean()
  @IsOptional()
  allowOutsideAvailability?: boolean;

  @ApiPropertyOptional({
    enum: AppointmentMutationScope,
    default: AppointmentMutationScope.SINGLE,
  })
  @IsEnum(AppointmentMutationScope, { message: 'Escopo de alteração inválido' })
  @IsOptional()
  scope?: AppointmentMutationScope;
}

export class UpdateAppointmentStatusDto {
  @ApiProperty({ enum: AppointmentStatus })
  @IsEnum(AppointmentStatus, { message: 'Status de agendamento inválido' })
  status!: AppointmentStatus;

  @ApiPropertyOptional({ example: 'Cliente solicitou remarcação' })
  @IsString()
  @MaxLength(500)
  @IsOptional()
  cancelReason?: string;

  @ApiPropertyOptional({
    enum: AppointmentMutationScope,
    default: AppointmentMutationScope.SINGLE,
  })
  @IsEnum(AppointmentMutationScope, { message: 'Escopo de alteração inválido' })
  @IsOptional()
  scope?: AppointmentMutationScope;
}

export class UpdateAppointmentParticipantStatusDto {
  @ApiProperty({ enum: AppointmentStatus })
  @IsEnum(AppointmentStatus, { message: 'Status de participante inválido' })
  status!: AppointmentStatus;

  @ApiPropertyOptional({ example: 'Paciente desmarcou' })
  @IsString()
  @MaxLength(500)
  @IsOptional()
  cancelReason?: string;
}

export class SeriesBillingRecurrenceInputDto {
  @ApiProperty({ enum: RecurrenceFrequency })
  @IsEnum(RecurrenceFrequency, { message: 'Frequência de cobrança inválida' })
  frequency!: RecurrenceFrequency;

  @ApiProperty({ enum: RecurrenceEndType })
  @IsEnum(RecurrenceEndType, { message: 'Regra de término de cobrança inválida' })
  endType!: RecurrenceEndType;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  endMonth?: number;

  @ApiPropertyOptional({ minimum: 2020, maximum: 2100 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  @IsOptional()
  endYear?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 120 })
  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  maxOccurrences?: number;
}

export class SeriesBillingInputDto {
  @ApiProperty({ enum: AppointmentSeriesBillingMode })
  @IsEnum(AppointmentSeriesBillingMode, {
    message: 'Modo de cobrança da série inválido',
  })
  mode!: AppointmentSeriesBillingMode;

  @ApiPropertyOptional({ example: 150 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'O valor da cobrança deve ser positivo' })
  @IsOptional()
  amount?: number;

  @ApiPropertyOptional({ example: 'uuid-da-categoria' })
  @IsUUID('4', { message: 'Categoria inválida' })
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  tagIds?: string[];

  @ApiPropertyOptional({ example: 'Pacote de fisioterapia' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: 120 })
  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  installmentCount?: number;

  @ApiPropertyOptional({ type: [String], example: ['2027-01-08'] })
  @IsArray()
  @IsDateString({}, { each: true })
  @IsOptional()
  dueDates?: string[];

  @ApiPropertyOptional({ example: '2027-01-08' })
  @IsDateString({}, { message: 'Data do primeiro vencimento inválida' })
  @IsOptional()
  firstDueDate?: string;

  @ApiPropertyOptional({ type: SeriesBillingRecurrenceInputDto })
  @ValidateNested()
  @Type(() => SeriesBillingRecurrenceInputDto)
  @IsOptional()
  recurrence?: SeriesBillingRecurrenceInputDto;
}

export class PreviewAppointmentSeriesDto {
  @ApiPropertyOptional({ example: 'uuid-do-cliente' })
  @IsUUID('4', { message: 'Cliente inválido' })
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-do-cliente-1', 'uuid-do-cliente-2'],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecione pelo menos um cliente' })
  @IsUUID('4', { each: true, message: 'Cliente inválido' })
  @IsOptional()
  customerIds?: string[];

  @ApiPropertyOptional({
    enum: AppointmentSeriesFrequency,
    default: AppointmentSeriesFrequency.WEEKLY,
  })
  @IsEnum(AppointmentSeriesFrequency, {
    message: 'Frequência da série inválida',
  })
  @IsOptional()
  frequency?: AppointmentSeriesFrequency;

  @ApiPropertyOptional({
    enum: AppointmentSeriesMonthlyMode,
    default: AppointmentSeriesMonthlyMode.DAY_OF_MONTH,
  })
  @IsEnum(AppointmentSeriesMonthlyMode, {
    message: 'Modo mensal da série inválido',
  })
  @IsOptional()
  monthlyMode?: AppointmentSeriesMonthlyMode;

  @ApiPropertyOptional({ type: [Number], example: [1, 3, 5] })
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  @IsOptional()
  weekdays?: number[];

  @ApiProperty({ example: '10:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'startTime deve estar no formato HH:mm',
  })
  startTime!: string;

  @ApiProperty({ example: 50, minimum: 5, maximum: 480 })
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes!: number;

  @ApiProperty({ example: '2027-01-04' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate deve estar no formato YYYY-MM-DD',
  })
  startDate!: string;

  @ApiProperty({ enum: AppointmentSeriesEndType })
  @IsEnum(AppointmentSeriesEndType, {
    message: 'Tipo de término da série inválido',
  })
  endType!: AppointmentSeriesEndType;

  @ApiPropertyOptional({ example: 12, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  occurrenceCount?: number;

  @ApiPropertyOptional({ example: '2027-02-28' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate deve estar no formato YYYY-MM-DD',
  })
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ example: false })
  @IsBoolean()
  @IsOptional()
  compensateSkippedConflicts?: boolean;
}

export class CreateAppointmentSeriesDto extends PreviewAppointmentSeriesDto {
  @ApiPropertyOptional({ example: 'Sessões de fisioterapia 3x por semana' })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ example: false })
  @IsBoolean()
  @IsOptional()
  skipConflicts?: boolean;

  @ApiPropertyOptional({ type: [String], example: ['2027-01-08'] })
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  @IsOptional()
  overbookDates?: string[];

  @ApiPropertyOptional({ type: [String], example: ['2027-01-08'] })
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  @IsOptional()
  skippedDates?: string[];

  @ApiPropertyOptional({ type: SeriesBillingInputDto })
  @ValidateNested()
  @Type(() => SeriesBillingInputDto)
  @IsOptional()
  billing?: SeriesBillingInputDto;
}

export class PreviewExtendAppointmentSeriesDto {
  @ApiProperty({ enum: AppointmentSeriesEndType })
  @IsEnum(AppointmentSeriesEndType, {
    message: 'Tipo de término da extensão inválido',
  })
  endType!: AppointmentSeriesEndType;

  @ApiPropertyOptional({ example: 6, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  occurrenceCount?: number;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate deve estar no formato YYYY-MM-DD',
  })
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ example: false })
  @IsBoolean()
  @IsOptional()
  compensateSkippedConflicts?: boolean;
}

export class ExtendAppointmentSeriesDto extends PreviewExtendAppointmentSeriesDto {
  @ApiPropertyOptional({ example: false })
  @IsBoolean()
  @IsOptional()
  skipConflicts?: boolean;

  @ApiPropertyOptional({ type: [String], example: ['2027-03-10'] })
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  @IsOptional()
  overbookDates?: string[];

  @ApiPropertyOptional({ type: [String], example: ['2027-03-12'] })
  @IsArray()
  @IsString({ each: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  @IsOptional()
  skippedDates?: string[];
}

export class AppointmentFilterDto {
  @ApiPropertyOptional({ example: '2026-12-28T00:00:00.000Z' })
  @IsDateString()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2027-01-04T23:59:59.999Z' })
  @IsDateString()
  @IsOptional()
  to?: string;

  @ApiPropertyOptional({ example: 'uuid-do-cliente' })
  @IsUUID('4')
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({
    type: [String],
    enum: AppointmentStatus,
  })
  @IsArray()
  @IsEnum(AppointmentStatus, { each: true })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);
    }
    return value;
  })
  status?: AppointmentStatus[];
}
