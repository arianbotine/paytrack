import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { CalendarReminderMethod } from '../../../../infrastructure/database/prisma-client';

export const MAX_GOOGLE_CALENDAR_REMINDER_MINUTES = 40320;
export const MAX_GOOGLE_CALENDAR_REMINDER_OVERRIDES = 5;
export const MAX_BATCH_ACCOUNT_CALENDAR_REMINDERS = 50;

@ValidatorConstraint({ name: 'isValidIanaTimeZone', async: false })
export class IsValidIanaTimeZoneConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown): boolean {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return false;
    }
    try {
      Intl.DateTimeFormat(undefined, { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }

  defaultMessage(): string {
    return 'Fuso horário IANA inválido';
  }
}

export class CreateConnectUrlDto {
  @ApiPropertyOptional({
    description: 'Fuso horário IANA detectado no navegador do usuário',
    example: 'America/Sao_Paulo',
  })
  @IsOptional()
  @IsString()
  @Validate(IsValidIanaTimeZoneConstraint)
  timeZone?: string;
}

export class UpdateGoogleCalendarPreferencesDto {
  @ApiPropertyOptional({ example: 'America/Sao_Paulo' })
  @IsOptional()
  @IsString()
  @Validate(IsValidIanaTimeZoneConstraint)
  timeZone?: string;

  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Horário padrão deve estar no formato HH:mm',
  })
  defaultReminderHour?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [1440],
    description: 'Lista de 1 a 5 antecedências em minutos (0 a 40320)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Informe pelo menos 1 antecedência de lembrete' })
  @ArrayMaxSize(MAX_GOOGLE_CALENDAR_REMINDER_OVERRIDES, {
    message: 'É permitido configurar no máximo 5 lembretes por evento',
  })
  @IsInt({ each: true, message: 'Cada antecedência deve ser um inteiro em minutos' })
  @Min(0, { each: true, message: 'A antecedência mínima é 0 minutos' })
  @Max(MAX_GOOGLE_CALENDAR_REMINDER_MINUTES, {
    each: true,
    message: 'A antecedência máxima permitida pelo Google Calendar é 40320 minutos (4 semanas)',
  })
  defaultOffsetsMinutes?: number[];

  @ApiPropertyOptional({ enum: CalendarReminderMethod })
  @IsOptional()
  @IsEnum(CalendarReminderMethod, {
    message: 'Canal de notificação inválido (use POPUP, EMAIL ou BOTH)',
  })
  defaultMethod?: CalendarReminderMethod;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  autoEnableOnCreate?: boolean;
}

export class DisconnectGoogleCalendarDto {
  @ApiPropertyOptional({
    description: 'Remove eventos futuros pendentes da agenda dedicada ao desconectar',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  removeFutureEvents?: boolean;
}

export class CalendarReminderInputDto {
  @ApiProperty({
    description: 'Ativa a criação de lembretes no Google Calendar para parcelas pendentes',
    example: true,
  })
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Horário do lembrete deve estar no formato HH:mm',
  })
  reminderHour?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [1440],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Informe pelo menos 1 antecedência de lembrete' })
  @ArrayMaxSize(MAX_GOOGLE_CALENDAR_REMINDER_OVERRIDES, {
    message: 'É permitido configurar no máximo 5 lembretes por evento',
  })
  @IsInt({ each: true, message: 'Cada antecedência deve ser um inteiro em minutos' })
  @Min(0, { each: true, message: 'A antecedência mínima é 0 minutos' })
  @Max(MAX_GOOGLE_CALENDAR_REMINDER_MINUTES, {
    each: true,
    message: 'A antecedência máxima permitida pelo Google Calendar é 40320 minutos (4 semanas)',
  })
  offsetsMinutes?: number[];

  @ApiPropertyOptional({ enum: CalendarReminderMethod })
  @IsOptional()
  @IsEnum(CalendarReminderMethod, {
    message: 'Canal de notificação inválido (use POPUP, EMAIL ou BOTH)',
  })
  method?: CalendarReminderMethod;
}

export interface GoogleCalendarStatusResponse {
  configured: boolean;
  connected: boolean;
  status: 'DISCONNECTED' | 'ACTIVE' | 'REAUTH_REQUIRED';
  googleEmail: string | null;
  calendarName: string | null;
  timeZone: string;
  defaultReminderHour: string;
  defaultOffsetsMinutes: number[];
  defaultMethod: CalendarReminderMethod;
  autoEnableOnCreate: boolean;
  lastError: string | null;
}

export class ScheduleAccountCalendarRemindersDto {
  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Horário do lembrete deve estar no formato HH:mm',
  })
  reminderHour?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [1440],
    description: 'Lista de 1 a 5 antecedências em minutos (0 a 40320)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Informe pelo menos 1 antecedência de lembrete' })
  @ArrayMaxSize(MAX_GOOGLE_CALENDAR_REMINDER_OVERRIDES, {
    message: 'É permitido configurar no máximo 5 lembretes por evento',
  })
  @IsInt({ each: true, message: 'Cada antecedência deve ser um inteiro em minutos' })
  @Min(0, { each: true, message: 'A antecedência mínima é 0 minutos' })
  @Max(MAX_GOOGLE_CALENDAR_REMINDER_MINUTES, {
    each: true,
    message: 'A antecedência máxima permitida pelo Google Calendar é 40320 minutos (4 semanas)',
  })
  offsetsMinutes?: number[];

  @ApiPropertyOptional({ enum: CalendarReminderMethod })
  @IsOptional()
  @IsEnum(CalendarReminderMethod, {
    message: 'Canal de notificação inválido (use POPUP, EMAIL ou BOTH)',
  })
  method?: CalendarReminderMethod;
}

export class BatchScheduleAccountCalendarRemindersDto extends ScheduleAccountCalendarRemindersDto {
  @ApiProperty({
    type: [String],
    description: 'IDs das contas selecionadas para adição de lembretes (1 a 50)',
  })
  @IsArray({ message: 'Informe uma lista de contas válida' })
  @ArrayMinSize(1, { message: 'Selecione ao menos 1 conta' })
  @ArrayMaxSize(MAX_BATCH_ACCOUNT_CALENDAR_REMINDERS, {
    message: `É permitido adicionar lembretes em no máximo ${MAX_BATCH_ACCOUNT_CALENDAR_REMINDERS} contas por vez`,
  })
  @IsUUID('all', {
    each: true,
    message: 'Cada identificador de conta deve ser um UUID válido',
  })
  accountIds!: string[];
}

export interface CalendarReminderSummaryItem {
  id: string;
  syncStatus: string;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  lastError: string | null;
}

export interface ScheduleAccountCalendarRemindersResult {
  requested: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
  skippedPaid: number;
  skippedOverdue: number;
  alreadyLinked: number;
}

export type BatchAccountCalendarReminderItemStatus =
  | 'SYNCED'
  | 'PARTIAL'
  | 'FAILED'
  | 'SKIPPED'
  | 'REAUTH_REQUIRED';

export interface BatchAccountCalendarReminderItemResult
  extends ScheduleAccountCalendarRemindersResult {
  accountId: string;
  status: BatchAccountCalendarReminderItemStatus;
  error: string | null;
}

export interface BatchScheduleAccountCalendarRemindersResult {
  totalAccounts: number;
  syncedAccounts: number;
  partialAccounts: number;
  failedAccounts: number;
  skippedAccounts: number;
  reauthRequired: boolean;
  results: BatchAccountCalendarReminderItemResult[];
}
