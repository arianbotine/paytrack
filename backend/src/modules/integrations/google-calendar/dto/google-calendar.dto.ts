import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { CalendarReminderMethod } from '../../../../infrastructure/database/prisma-client';

export const MAX_GOOGLE_CALENDAR_REMINDER_MINUTES = 40320;
export const MAX_GOOGLE_CALENDAR_REMINDER_OVERRIDES = 5;
export const MAX_BATCH_ACCOUNT_CALENDAR_REMINDERS = 50;
export const MAX_GOOGLE_CALENDAR_NAME_LENGTH = 120;

export const GOOGLE_CALENDAR_COLOR_PALETTE = [
  '#D50000',
  '#E67C73',
  '#F4511E',
  '#F6BF26',
  '#33B679',
  '#0B8043',
  '#039BE5',
  '#3F51B5',
  '#7986CB',
  '#8E24AA',
  '#616161',
  '#AD1457',
  '#D81B60',
  '#EF6C00',
  '#F09300',
  '#E4C441',
  '#C0CA33',
  '#7CB342',
  '#009688',
  '#4285F4',
  '#B39DDB',
  '#9E69AF',
  '#A79B8E',
  '#795548',
] as const;

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const normalizeCalendarColor = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim().toUpperCase();
  return trimmed === '' ? null : trimmed;
};

@ValidatorConstraint({ name: 'isValidGoogleCalendarColor', async: false })
export class IsValidGoogleCalendarColorConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown): boolean {
    if (value === null || value === undefined) {
      return true;
    }
    return (
      typeof value === 'string' &&
      (GOOGLE_CALENDAR_COLOR_PALETTE as readonly string[]).includes(value)
    );
  }

  defaultMessage(): string {
    return 'A cor selecionada não pertence à paleta oficial do Google Calendar';
  }
}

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

  @ApiPropertyOptional({
    description: 'Nome personalizado da agenda dedicada no Google Calendar',
    example: 'PayTrack — Vencimentos',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'O nome da agenda deve ser um texto válido' })
  @IsNotEmpty({ message: 'Informe um nome para a agenda' })
  @MaxLength(MAX_GOOGLE_CALENDAR_NAME_LENGTH, {
    message: `O nome da agenda deve ter no máximo ${MAX_GOOGLE_CALENDAR_NAME_LENGTH} caracteres`,
  })
  calendarName?: string;
}

export class UpdateGoogleCalendarPreferencesDto {
  @ApiPropertyOptional({ example: 'PayTrack — Vencimentos' })
  @IsOptional()
  @Transform(trimString)
  @IsString({ message: 'O nome da agenda deve ser um texto válido' })
  @IsNotEmpty({ message: 'Informe um nome para a agenda' })
  @MaxLength(MAX_GOOGLE_CALENDAR_NAME_LENGTH, {
    message: `O nome da agenda deve ter no máximo ${MAX_GOOGLE_CALENDAR_NAME_LENGTH} caracteres`,
  })
  calendarName?: string;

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

  @ApiPropertyOptional({
    nullable: true,
    example: '#8E24AA',
    description:
      'Etiqueta visual de cor da paleta de 24 cores de agenda do Google Calendar (ou null para padrão do sistema)',
  })
  @IsOptional()
  @Transform(normalizeCalendarColor)
  @Validate(IsValidGoogleCalendarColorConstraint)
  calendarColor?: string | null;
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

export interface GoogleCalendarDisconnectResponse {
  disconnected: true;
  calendarDeleted: boolean;
  removedEventsCount: number;
}

export type GoogleCalendarValidationOutcome =
  | 'DISCONNECTED'
  | 'HEALTHY'
  | 'RECOVERED'
  | 'REAUTH_REQUIRED'
  | 'TRANSIENT_ERROR';

export interface GoogleCalendarValidationDetails {
  outcome: GoogleCalendarValidationOutcome;
  message: string | null;
  tokenRecovered: boolean;
  calendarRecreated: boolean;
  calendarNameSynced: boolean;
  reconciledCount: number;
  recreatedEventsCount: number;
  cleanedOrphanCount: number;
  failedReconcileCount: number;
  checkedAt: string;
}

export interface GoogleCalendarValidationResponse {
  status: GoogleCalendarStatusResponse;
  validation: GoogleCalendarValidationDetails;
}

export interface GoogleCalendarStatusResponse {
  configured: boolean;
  connected: boolean;
  status: 'DISCONNECTED' | 'ACTIVE' | 'REAUTH_REQUIRED';
  googleEmail: string | null;
  calendarName: string | null;
  calendarColor: string | null;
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

export interface RemoveAccountCalendarRemindersResult {
  removed: true;
  removedFutureReminders: number;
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

export interface RecurrenceCalendarSubscriptionSummary {
  id: string;
  recurrenceId: string;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  createdAt: string;
  updatedAt: string;
}

export interface SubscribeRecurrenceCalendarResult {
  subscription: RecurrenceCalendarSubscriptionSummary;
  totalEligible: number;
  synced: number;
  failed: number;
  skipped: number;
  reauthRequired: boolean;
}

export interface UnsubscribeRecurrenceCalendarResult {
  unsubscribed: true;
  removedFutureReminders: number;
}

export interface SyncRecurrenceCalendarPendingResult {
  totalProcessed: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
}
