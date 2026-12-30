import { BadRequestException } from '@nestjs/common';
import {
  AvailabilityRuleWindow,
  TimeInterval,
  evaluateSlotAvailability,
  getDayRangeUtc,
  parseTimeToMinutes,
  zonedLocalToUtc,
} from './availability.utils';

export const MAX_SERIES_OCCURRENCES = 100;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

export type SeriesFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type SeriesMonthlyMode = 'DAY_OF_MONTH' | 'NTH_WEEKDAY_OF_MONTH';

export type SeriesOccurrenceStatus =
  | 'AVAILABLE'
  | 'CONFLICT'
  | 'OUTSIDE_AVAILABILITY';

export interface ActiveAppointmentWindow extends TimeInterval {
  id?: string;
  customerName?: string | null;
}

export interface EvaluatedSeriesOccurrence {
  date: string;
  startsAt: Date;
  endsAt: Date;
  status: SeriesOccurrenceStatus;
  conflictCustomerName: string | null;
  blockedReason: string | null;
  outsideAvailabilityReason: string | null;
  isCompensated: boolean;
}

export interface SeriesGenerationParams {
  startDate: string;
  anchorDate?: string;
  frequency?: SeriesFrequency;
  monthlyMode?: SeriesMonthlyMode | null;
  weekdays?: number[];
  startTime: string;
  durationMinutes: number;
  endType: 'OCCURRENCE_COUNT' | 'UNTIL_DATE';
  occurrenceCount?: number;
  endDate?: string;
  timeZone: string;
}

export interface EvaluateSeriesResult {
  occurrences: EvaluatedSeriesOccurrence[];
  summary: {
    totalCandidates: number;
    availableCount: number;
    conflictCount: number;
    outsideAvailabilityCount: number;
    compensatedCount: number;
  };
}

function getMaxSeriesScanDays(frequency: SeriesFrequency): number {
  if (frequency === 'MONTHLY') return 3700;
  if (frequency === 'BIWEEKLY') return 1500;
  return 730;
}

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getMondayWeekStartMs(parts: {
  year: number;
  month: number;
  day: number;
}): number {
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dayOfWeek = dt.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return Date.UTC(parts.year, parts.month - 1, parts.day + diffToMonday);
}

function getTargetDayForNthWeekday(
  year: number,
  month: number,
  weekday: number,
  nth: number
): number {
  const dim = daysInUtcMonth(year, month);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const firstDay = 1 + ((weekday - firstWeekday + 7) % 7);

  if (nth >= 5) {
    let lastDay = firstDay;
    while (lastDay + 7 <= dim) {
      lastDay += 7;
    }
    return lastDay;
  }

  const candidate = firstDay + (nth - 1) * 7;
  return candidate <= dim ? candidate : candidate - 7;
}

export function normalizeWeekdays(
  weekdays: number[] | undefined,
  frequency: SeriesFrequency = 'WEEKLY'
): number[] {
  if (frequency === 'MONTHLY') {
    return [];
  }

  if (!Array.isArray(weekdays) || weekdays.length === 0) {
    throw new BadRequestException(
      'Selecione pelo menos um dia da semana para a recorrência'
    );
  }

  const unique = new Set<number>();
  for (const day of weekdays) {
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new BadRequestException(
        'Dia da semana inválido. Utilize valores de 0 (domingo) a 6 (sábado)'
      );
    }
    unique.add(day);
  }

  return Array.from(unique).sort((a, b) => a - b);
}

export function parseIsoDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = DATE_PATTERN.exec(dateStr);
  if (!match) {
    throw new BadRequestException(
      'Data inválida. Utilize o formato YYYY-MM-DD'
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException('Data de calendário inexistente');
  }

  return { year, month, day };
}

export function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const { year, month, day } = parseIsoDateParts(dateStr);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtcDate(next);
}

export function validateSeriesRule(params: SeriesGenerationParams): {
  frequency: SeriesFrequency;
  monthlyMode: SeriesMonthlyMode | null;
  weekdays: number[];
  startMinutes: number;
  startDateParts: { year: number; month: number; day: number };
  anchorDateParts: { year: number; month: number; day: number };
  endDateParts?: { year: number; month: number; day: number };
} {
  const frequency: SeriesFrequency = params.frequency ?? 'WEEKLY';
  const monthlyMode: SeriesMonthlyMode | null =
    frequency === 'MONTHLY'
      ? (params.monthlyMode ?? 'DAY_OF_MONTH')
      : null;
  const weekdays = normalizeWeekdays(params.weekdays, frequency);
  const startMinutes = parseTimeToMinutes(params.startTime);

  if (
    !Number.isInteger(params.durationMinutes) ||
    params.durationMinutes < 5 ||
    params.durationMinutes > 480
  ) {
    throw new BadRequestException(
      'A duração deve estar entre 5 e 480 minutos'
    );
  }

  const startDateParts = parseIsoDateParts(params.startDate);
  const anchorDateParts = params.anchorDate
    ? parseIsoDateParts(params.anchorDate)
    : startDateParts;

  if (params.endType === 'OCCURRENCE_COUNT') {
    if (
      !params.occurrenceCount ||
      !Number.isInteger(params.occurrenceCount) ||
      params.occurrenceCount < 1
    ) {
      throw new BadRequestException(
        'Informe uma quantidade válida de sessões (mínimo 1)'
      );
    }
    if (params.occurrenceCount > MAX_SERIES_OCCURRENCES) {
      throw new BadRequestException(
        `O limite máximo é de ${MAX_SERIES_OCCURRENCES} sessões por operação. Reduza a quantidade ou utilize a opção "Estender série" posteriormente.`
      );
    }
    return {
      frequency,
      monthlyMode,
      weekdays,
      startMinutes,
      startDateParts,
      anchorDateParts,
    };
  }

  if (!params.endDate) {
    throw new BadRequestException(
      'Informe a data limite para séries com término por data'
    );
  }

  const endDateParts = parseIsoDateParts(params.endDate);
  const startUtcMs = Date.UTC(
    startDateParts.year,
    startDateParts.month - 1,
    startDateParts.day
  );
  const endUtcMs = Date.UTC(
    endDateParts.year,
    endDateParts.month - 1,
    endDateParts.day
  );

  if (endUtcMs < startUtcMs) {
    throw new BadRequestException(
      'A data final da série não pode ser anterior à data inicial'
    );
  }

  return {
    frequency,
    monthlyMode,
    weekdays,
    startMinutes,
    startDateParts,
    anchorDateParts,
    endDateParts,
  };
}

/**
 * Estima a janela UTC necessária para buscar bloqueios e agendamentos ativos em uma única consulta,
 * considerando frequência e folga adicional quando há compensação de conflitos.
 */
export function computeSeriesSearchWindow(
  params: SeriesGenerationParams & { compensateSkippedConflicts?: boolean }
): { rangeStartUtc: Date; rangeEndUtc: Date } {
  const { frequency, weekdays, startDateParts, endDateParts } =
    validateSeriesRule(params);
  const { startUtc: rangeStartUtc } = getDayRangeUtc(
    params.startDate,
    params.timeZone
  );

  if (params.endType === 'UNTIL_DATE' && endDateParts && params.endDate) {
    const { endUtc: rangeEndUtc } = getDayRangeUtc(
      params.endDate,
      params.timeZone
    );
    return { rangeStartUtc, rangeEndUtc };
  }

  const targetCount = params.occurrenceCount ?? 1;
  const multiplier = params.compensateSkippedConflicts ? 2 : 1;
  const maxScanDays = getMaxSeriesScanDays(frequency);

  let estimatedDays: number;
  if (frequency === 'MONTHLY') {
    estimatedDays = Math.min(maxScanDays, targetCount * multiplier * 32 + 32);
  } else if (frequency === 'BIWEEKLY') {
    const estimatedBiweeks =
      Math.ceil((targetCount * multiplier) / weekdays.length) + 2;
    estimatedDays = Math.min(maxScanDays, estimatedBiweeks * 14);
  } else {
    const estimatedWeeks =
      Math.ceil((targetCount * multiplier) / weekdays.length) + 4;
    estimatedDays = Math.min(maxScanDays, estimatedWeeks * 7);
  }

  const endCursor = new Date(
    Date.UTC(
      startDateParts.year,
      startDateParts.month - 1,
      startDateParts.day + estimatedDays
    )
  );
  const { endUtc: rangeEndUtc } = getDayRangeUtc(
    formatUtcDate(endCursor),
    params.timeZone
  );

  return { rangeStartUtc, rangeEndUtc };
}

/**
 * Gera e classifica todas as ocorrências candidatas de uma série recorrente no fuso da organização.
 */
export function evaluateSeriesOccurrences(
  params: SeriesGenerationParams & {
    rules: AvailabilityRuleWindow[];
    blocks: Array<TimeInterval & { reason?: string | null }>;
    activeAppointments: ActiveAppointmentWindow[];
    compensateSkippedConflicts?: boolean;
  }
): EvaluateSeriesResult {
  const {
    frequency,
    monthlyMode,
    weekdays,
    startMinutes,
    startDateParts,
    anchorDateParts,
    endDateParts,
  } = validateSeriesRule(params);
  const weekdaySet = new Set(weekdays);
  const hour = Math.floor(startMinutes / 60);
  const minute = startMinutes % 60;
  const durationMs = params.durationMinutes * 60_000;
  const maxScanDays = getMaxSeriesScanDays(frequency);
  const anchorWeekStartMs = getMondayWeekStartMs(anchorDateParts);
  const anchorUtc = new Date(
    Date.UTC(
      anchorDateParts.year,
      anchorDateParts.month - 1,
      anchorDateParts.day
    )
  );
  const anchorWeekday = anchorUtc.getUTCDay();
  const anchorNth = Math.ceil(anchorDateParts.day / 7);

  const compensate =
    params.endType === 'OCCURRENCE_COUNT' &&
    Boolean(params.compensateSkippedConflicts);

  const endLimitMs =
    params.endType === 'UNTIL_DATE' && endDateParts
      ? Date.UTC(endDateParts.year, endDateParts.month - 1, endDateParts.day)
      : null;

  const targetCount =
    params.endType === 'OCCURRENCE_COUNT' ? (params.occurrenceCount ?? 1) : null;

  const occurrences: EvaluatedSeriesOccurrence[] = [];
  let nonConflictCount = 0;
  let baseMatchedCount = 0;

  for (let offset = 0; offset < maxScanDays; offset++) {
    const cursor = new Date(
      Date.UTC(
        startDateParts.year,
        startDateParts.month - 1,
        startDateParts.day + offset
      )
    );

    if (endLimitMs !== null && cursor.getTime() > endLimitMs) {
      break;
    }

    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth() + 1;
    const day = cursor.getUTCDate();

    let matches = false;
    if (frequency === 'WEEKLY') {
      matches = weekdaySet.has(cursor.getUTCDay());
    } else if (frequency === 'BIWEEKLY') {
      if (weekdaySet.has(cursor.getUTCDay())) {
        const cursorWeekStartMs = getMondayWeekStartMs({ year, month, day });
        const weekDiff = Math.round(
          (cursorWeekStartMs - anchorWeekStartMs) / MS_PER_WEEK
        );
        matches = weekDiff >= 0 && weekDiff % 2 === 0;
      }
    } else if (monthlyMode === 'NTH_WEEKDAY_OF_MONTH') {
      const targetDay = getTargetDayForNthWeekday(
        year,
        month,
        anchorWeekday,
        anchorNth
      );
      matches = day === targetDay;
    } else {
      const targetDay = Math.min(anchorDateParts.day, daysInUtcMonth(year, month));
      matches = day === targetDay;
    }

    if (!matches) {
      continue;
    }

    baseMatchedCount += 1;

    if (
      params.endType === 'UNTIL_DATE' &&
      baseMatchedCount > MAX_SERIES_OCCURRENCES
    ) {
      throw new BadRequestException(
        `O período informado gera mais de ${MAX_SERIES_OCCURRENCES} sessões. Reduza o intervalo ou utilize a opção "Estender série" posteriormente.`
      );
    }

    const dateStr = formatUtcDate(cursor);
    const startsAt = zonedLocalToUtc(
      year,
      month,
      day,
      hour,
      minute,
      params.timeZone
    );
    const endsAt = new Date(startsAt.getTime() + durationMs);

    const conflict = params.activeAppointments.find(
      appt =>
        appt.startsAt.getTime() < endsAt.getTime() &&
        appt.endsAt.getTime() > startsAt.getTime()
    );

    let status: SeriesOccurrenceStatus = 'AVAILABLE';
    let conflictCustomerName: string | null = null;
    let blockedReason: string | null = null;
    let outsideAvailabilityReason: string | null = null;

    if (conflict) {
      status = 'CONFLICT';
      conflictCustomerName = conflict.customerName ?? null;
    } else {
      const evaluation = evaluateSlotAvailability({
        startsAt,
        endsAt,
        timeZone: params.timeZone,
        rules: params.rules,
        blocks: params.blocks,
      });

      if (!evaluation.withinRules || evaluation.blockedBy) {
        status = 'OUTSIDE_AVAILABILITY';
        blockedReason = evaluation.blockedBy?.reason ?? null;
        outsideAvailabilityReason = evaluation.blockedBy
          ? evaluation.blockedBy.reason
            ? `Bloqueio: ${evaluation.blockedBy.reason}`
            : 'Bloqueio de não atendimento'
          : 'Fora do expediente configurado';
      }
    }

    const isCompensated =
      compensate && targetCount !== null && baseMatchedCount > targetCount;

    occurrences.push({
      date: dateStr,
      startsAt,
      endsAt,
      status,
      conflictCustomerName,
      blockedReason,
      outsideAvailabilityReason,
      isCompensated,
    });

    if (status !== 'CONFLICT') {
      nonConflictCount += 1;
    }

    if (targetCount !== null) {
      if (compensate) {
        if (nonConflictCount >= targetCount) {
          break;
        }
      } else if (baseMatchedCount >= targetCount) {
        break;
      }
    }
  }

  let availableCount = 0;
  let conflictCount = 0;
  let outsideAvailabilityCount = 0;
  let compensatedCount = 0;

  for (const item of occurrences) {
    if (item.status === 'AVAILABLE') availableCount += 1;
    else if (item.status === 'CONFLICT') conflictCount += 1;
    else outsideAvailabilityCount += 1;
    if (item.isCompensated) compensatedCount += 1;
  }

  return {
    occurrences,
    summary: {
      totalCandidates: occurrences.length,
      availableCount,
      conflictCount,
      outsideAvailabilityCount,
      compensatedCount,
    },
  };
}
