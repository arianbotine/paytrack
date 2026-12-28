import { Injectable } from '@nestjs/common';
import {
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../../infrastructure/database/prisma-client';

export const DEFAULT_INDEFINITE_WINDOW_MONTHS = 6;
export const MAX_INDEFINITE_WINDOW_MONTHS = 12;
export const MAX_FINITE_OCCURRENCES = 120;

export interface RecurrenceScheduleInput {
  startDueDate: Date;
  anchorDay: number;
  frequency: RecurrenceFrequency;
  endType: RecurrenceEndType;
  endMonth?: number | null;
  endYear?: number | null;
  maxOccurrences?: number | null;
}

export interface GeneratedOccurrence {
  occurrenceIndex: number;
  dueDate: Date;
}

export interface InitialScheduleResult {
  occurrences: GeneratedOccurrence[];
  lastGeneratedDueDate: Date | null;
  nextOccurrenceDate: Date | null;
}

/**
 * Calcula cronogramas de datas de recorrência em UTC preservando o dia âncora
 * original (ex.: dia 31 ajustado para 28/29 em fevereiro e restaurado em março).
 */
@Injectable()
export class RecurrenceScheduleCalculator {
  normalizeToUtcDate(date: Date): Date {
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    );
  }

  getLastDayOfMonth(year: number, monthIndexZeroBased: number): number {
    return new Date(Date.UTC(year, monthIndexZeroBased + 1, 0)).getUTCDate();
  }

  addMonthsClamped(date: Date, months: number, anchorDay: number): Date {
    const totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;
    const lastDay = this.getLastDayOfMonth(targetYear, targetMonth);
    const clampedDay = Math.min(anchorDay, lastDay);
    return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  }

  addDays(date: Date, days: number): Date {
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + days
      )
    );
  }

  advanceDate(
    currentDate: Date,
    frequency: RecurrenceFrequency,
    anchorDay: number
  ): Date {
    const base = this.normalizeToUtcDate(currentDate);
    switch (frequency) {
      case RecurrenceFrequency.WEEKLY:
        return this.addDays(base, 7);
      case RecurrenceFrequency.BIWEEKLY:
        return this.addDays(base, 14);
      case RecurrenceFrequency.MONTHLY:
        return this.addMonthsClamped(base, 1, anchorDay);
      case RecurrenceFrequency.BIMONTHLY:
        return this.addMonthsClamped(base, 2, anchorDay);
      case RecurrenceFrequency.QUARTERLY:
        return this.addMonthsClamped(base, 3, anchorDay);
      case RecurrenceFrequency.SEMIANNUAL:
        return this.addMonthsClamped(base, 6, anchorDay);
      case RecurrenceFrequency.ANNUAL:
        return this.addMonthsClamped(base, 12, anchorDay);
    }
  }

  computeIndefiniteHorizon(referenceDate: Date, requestedEndDate?: Date): Date {
    const ref = this.normalizeToUtcDate(referenceDate);
    const defaultHorizon = this.addMonthsClamped(
      ref,
      DEFAULT_INDEFINITE_WINDOW_MONTHS,
      ref.getUTCDate()
    );
    const maxHorizon = this.addMonthsClamped(
      ref,
      MAX_INDEFINITE_WINDOW_MONTHS,
      ref.getUTCDate()
    );

    if (!requestedEndDate) {
      return defaultHorizon;
    }

    const requested = this.normalizeToUtcDate(requestedEndDate);
    if (requested.getTime() <= defaultHorizon.getTime()) {
      return defaultHorizon;
    }
    return requested.getTime() > maxHorizon.getTime() ? maxHorizon : requested;
  }

  generateInitialSchedule(
    input: RecurrenceScheduleInput,
    referenceDate: Date = new Date()
  ): InitialScheduleResult {
    const start = this.normalizeToUtcDate(input.startDueDate);
    const anchorDay = input.anchorDay || start.getUTCDate();

    if (input.endType === RecurrenceEndType.OCCURRENCE_COUNT) {
      const targetCount = Math.max(
        1,
        Math.min(input.maxOccurrences ?? 1, MAX_FINITE_OCCURRENCES)
      );
      const occurrences: GeneratedOccurrence[] = [];
      let cursor = start;

      for (let i = 1; i <= targetCount; i++) {
        occurrences.push({ occurrenceIndex: i, dueDate: cursor });
        cursor = this.advanceDate(cursor, input.frequency, anchorDay);
      }

      return {
        occurrences,
        lastGeneratedDueDate:
          occurrences[occurrences.length - 1]?.dueDate ?? null,
        nextOccurrenceDate: null,
      };
    }

    const cutoffDate = this.resolveCutoffDate(input, start, referenceDate);
    const occurrences: GeneratedOccurrence[] = [];
    let cursor = start;
    let index = 1;

    while (
      cursor.getTime() <= cutoffDate.getTime() &&
      index <= MAX_FINITE_OCCURRENCES
    ) {
      occurrences.push({ occurrenceIndex: index, dueDate: cursor });
      cursor = this.advanceDate(cursor, input.frequency, anchorDay);
      index++;
    }

    if (occurrences.length === 0) {
      occurrences.push({ occurrenceIndex: 1, dueDate: start });
      cursor = this.advanceDate(start, input.frequency, anchorDay);
    }

    const isIndefinite = input.endType === RecurrenceEndType.INDEFINITE;
    return {
      occurrences,
      lastGeneratedDueDate:
        occurrences[occurrences.length - 1]?.dueDate ?? null,
      nextOccurrenceDate: isIndefinite ? cursor : null,
    };
  }

  generateContinuation(params: {
    nextOccurrenceDate: Date;
    startingOccurrenceIndex: number;
    anchorDay: number;
    frequency: RecurrenceFrequency;
    horizonDate: Date;
  }): InitialScheduleResult {
    const horizon = this.normalizeToUtcDate(params.horizonDate);
    let cursor = this.normalizeToUtcDate(params.nextOccurrenceDate);
    let index = params.startingOccurrenceIndex;
    const occurrences: GeneratedOccurrence[] = [];

    while (
      cursor.getTime() <= horizon.getTime() &&
      occurrences.length < MAX_FINITE_OCCURRENCES
    ) {
      occurrences.push({ occurrenceIndex: index, dueDate: cursor });
      cursor = this.advanceDate(cursor, params.frequency, params.anchorDay);
      index++;
    }

    return {
      occurrences,
      lastGeneratedDueDate:
        occurrences[occurrences.length - 1]?.dueDate ?? null,
      nextOccurrenceDate: cursor,
    };
  }

  private resolveCutoffDate(
    input: RecurrenceScheduleInput,
    start: Date,
    referenceDate: Date
  ): Date {
    if (input.endType === RecurrenceEndType.END_OF_YEAR) {
      return new Date(Date.UTC(start.getUTCFullYear(), 11, 31));
    }

    if (
      input.endType === RecurrenceEndType.UNTIL_MONTH &&
      input.endYear &&
      input.endMonth
    ) {
      const monthIndex = input.endMonth - 1;
      const lastDay = this.getLastDayOfMonth(input.endYear, monthIndex);
      return new Date(Date.UTC(input.endYear, monthIndex, lastDay));
    }

    const baseHorizonAnchor =
      start.getTime() > this.normalizeToUtcDate(referenceDate).getTime()
        ? start
        : referenceDate;
    return this.computeIndefiniteHorizon(baseHorizonAnchor);
  }
}
