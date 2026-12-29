import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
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
import { AppointmentStatus } from '../../../infrastructure/database/prisma-client';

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
  @ApiProperty({ example: 'uuid-do-cliente' })
  @IsUUID('4', { message: 'Cliente inválido' })
  customerId!: string;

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
