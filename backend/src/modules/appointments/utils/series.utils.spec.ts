import { BadRequestException } from '@nestjs/common';
import { zonedLocalToUtc } from './availability.utils';
import {
  MAX_SERIES_OCCURRENCES,
  computeSeriesSearchWindow,
  evaluateSeriesOccurrences,
} from './series.utils';

describe('series.utils', () => {
  const timeZone = 'America/Sao_Paulo';
  const weekdayRules = [1, 2, 3, 4, 5].map(dayOfWeek => ({
    dayOfWeek,
    startTime: '08:00',
    endTime: '18:00',
  }));

  it('generates Mon/Wed/Fri occurrences accurately in organization timezone', () => {
    const result = evaluateSeriesOccurrences({
      startDate: '2027-01-04',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 50,
      endType: 'OCCURRENCE_COUNT',
      occurrenceCount: 6,
      timeZone,
      rules: weekdayRules,
      blocks: [],
      activeAppointments: [],
    });

    expect(result.occurrences.map(o => o.date)).toEqual([
      '2027-01-04',
      '2027-01-06',
      '2027-01-08',
      '2027-01-11',
      '2027-01-13',
      '2027-01-15',
    ]);
    expect(result.occurrences[0].startsAt.toISOString()).toBe(
      '2027-01-04T13:00:00.000Z'
    );
    expect(result.occurrences[0].endsAt.toISOString()).toBe(
      '2027-01-04T13:50:00.000Z'
    );
    expect(result.summary).toEqual({
      totalCandidates: 6,
      availableCount: 6,
      conflictCount: 0,
      outsideAvailabilityCount: 0,
      compensatedCount: 0,
    });
  });

  it('classifies conflicts and blocks and compensates skipped conflicts when requested', () => {
    const result = evaluateSeriesOccurrences({
      startDate: '2027-01-04',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 60,
      endType: 'OCCURRENCE_COUNT',
      occurrenceCount: 3,
      timeZone,
      rules: weekdayRules,
      blocks: [
        {
          startsAt: zonedLocalToUtc(2027, 1, 8, 0, 0, timeZone),
          endsAt: zonedLocalToUtc(2027, 1, 9, 0, 0, timeZone),
          reason: 'Feriado local',
        },
      ],
      activeAppointments: [
        {
          startsAt: zonedLocalToUtc(2027, 1, 6, 10, 0, timeZone),
          endsAt: zonedLocalToUtc(2027, 1, 6, 11, 0, timeZone),
          customerName: 'João Silva',
        },
      ],
      compensateSkippedConflicts: true,
    });

    expect(result.occurrences.map(o => [o.date, o.status, o.isCompensated])).toEqual([
      ['2027-01-04', 'AVAILABLE', false],
      ['2027-01-06', 'CONFLICT', false],
      ['2027-01-08', 'OUTSIDE_AVAILABILITY', false],
      ['2027-01-11', 'AVAILABLE', true],
    ]);
    expect(result.occurrences[1].conflictCustomerName).toBe('João Silva');
    expect(result.occurrences[2].blockedReason).toBe('Feriado local');
    expect(result.summary.compensatedCount).toBe(1);
  });

  it('rejects series exceeding MAX_SERIES_OCCURRENCES or with inverted dates', () => {
    expect(() =>
      evaluateSeriesOccurrences({
        startDate: '2027-01-04',
        weekdays: [1, 3, 5],
        startTime: '10:00',
        durationMinutes: 60,
        endType: 'OCCURRENCE_COUNT',
        occurrenceCount: MAX_SERIES_OCCURRENCES + 1,
        timeZone,
        rules: weekdayRules,
        blocks: [],
        activeAppointments: [],
      })
    ).toThrow(BadRequestException);

    expect(() =>
      evaluateSeriesOccurrences({
        startDate: '2027-02-10',
        weekdays: [1],
        startTime: '10:00',
        durationMinutes: 60,
        endType: 'UNTIL_DATE',
        endDate: '2027-02-01',
        timeZone,
        rules: weekdayRules,
        blocks: [],
        activeAppointments: [],
      })
    ).toThrow(BadRequestException);

    expect(() =>
      evaluateSeriesOccurrences({
        startDate: '2027-01-01',
        weekdays: [1, 2, 3, 4, 5],
        startTime: '10:00',
        durationMinutes: 60,
        endType: 'UNTIL_DATE',
        endDate: '2027-12-31',
        timeZone,
        rules: weekdayRules,
        blocks: [],
        activeAppointments: [],
      })
    ).toThrow(BadRequestException);
  });

  it('computes a search window covering all candidate dates', () => {
    const window = computeSeriesSearchWindow({
      startDate: '2027-01-04',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 60,
      endType: 'UNTIL_DATE',
      endDate: '2027-01-15',
      timeZone,
    });

    expect(window.rangeStartUtc.toISOString()).toBe('2027-01-04T03:00:00.000Z');
    expect(window.rangeEndUtc.toISOString()).toBe('2027-01-16T03:00:00.000Z');
  });
});
