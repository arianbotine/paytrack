import { BadRequestException } from '@nestjs/common';
import {
  computeAvailableSlots,
  evaluateSlotAvailability,
  findNextAvailableSlots,
  getDayRangeUtc,
  validateAvailabilityRules,
  zonedLocalToUtc,
} from './availability.utils';

describe('availability.utils', () => {
  const timeZone = 'America/Sao_Paulo';

  it('converts local time in America/Sao_Paulo to UTC accurately across day boundary', () => {
    const lateEvening = zonedLocalToUtc(2026, 12, 29, 22, 30, timeZone);
    expect(lateEvening.toISOString()).toBe('2026-12-30T01:30:00.000Z');

    const dayRange = getDayRangeUtc('2026-12-29', timeZone);
    expect(dayRange.dayOfWeek).toBe(2);
    expect(dayRange.startUtc.toISOString()).toBe('2026-12-29T03:00:00.000Z');
    expect(dayRange.endUtc.toISOString()).toBe('2026-12-30T03:00:00.000Z');
  });

  it('validates overlapping or inverted weekly availability rules', () => {
    expect(() =>
      validateAvailabilityRules([
        { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 1, startTime: '14:00', endTime: '18:00' },
      ])
    ).not.toThrow();

    expect(() =>
      validateAvailabilityRules([
        { dayOfWeek: 1, startTime: '12:00', endTime: '12:00' },
      ])
    ).toThrow(BadRequestException);

    expect(() =>
      validateAvailabilityRules([
        { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 1, startTime: '11:30', endTime: '15:00' },
      ])
    ).toThrow(BadRequestException);
  });

  it('computes available slots subtracting lunch break, blocks, and active appointments', () => {
    const rules = [
      { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 2, startTime: '14:00', endTime: '16:00' },
    ];

    const slots = computeAvailableSlots({
      date: '2026-12-29',
      durationMinutes: 60,
      stepMinutes: 60,
      timeZone,
      rules,
      blocks: [
        {
          startsAt: zonedLocalToUtc(2026, 12, 29, 14, 0, timeZone),
          endsAt: zonedLocalToUtc(2026, 12, 29, 15, 0, timeZone),
        },
      ],
      activeAppointments: [
        {
          startsAt: zonedLocalToUtc(2026, 12, 29, 9, 0, timeZone),
          endsAt: zonedLocalToUtc(2026, 12, 29, 10, 0, timeZone),
        },
      ],
    });

    expect(slots).toEqual([
      {
        startsAt: '2026-12-29T11:00:00.000Z',
        endsAt: '2026-12-29T12:00:00.000Z',
      },
      {
        startsAt: '2026-12-29T13:00:00.000Z',
        endsAt: '2026-12-29T14:00:00.000Z',
      },
      {
        startsAt: '2026-12-29T14:00:00.000Z',
        endsAt: '2026-12-29T15:00:00.000Z',
      },
      {
        startsAt: '2026-12-29T18:00:00.000Z',
        endsAt: '2026-12-29T19:00:00.000Z',
      },
    ]);
  });

  it('returns empty slots when an all-day or multi-day block covers the day', () => {
    const slots = computeAvailableSlots({
      date: '2026-12-29',
      durationMinutes: 60,
      timeZone,
      rules: [{ dayOfWeek: 2, startTime: '08:00', endTime: '18:00' }],
      blocks: [
        {
          startsAt: zonedLocalToUtc(2026, 12, 28, 0, 0, timeZone),
          endsAt: zonedLocalToUtc(2026, 12, 31, 0, 0, timeZone),
        },
      ],
      activeAppointments: [],
    });

    expect(slots).toEqual([]);
  });

  it('detects whether a slot is within weekly rules or hits a block', () => {
    const rules = [{ dayOfWeek: 2, startTime: '08:00', endTime: '12:00' }];
    const block = {
      startsAt: zonedLocalToUtc(2026, 12, 29, 10, 0, timeZone),
      endsAt: zonedLocalToUtc(2026, 12, 29, 11, 0, timeZone),
      reason: 'Reunião interna',
    };

    const ok = evaluateSlotAvailability({
      startsAt: zonedLocalToUtc(2026, 12, 29, 8, 0, timeZone),
      endsAt: zonedLocalToUtc(2026, 12, 29, 9, 0, timeZone),
      timeZone,
      rules,
      blocks: [block],
    });
    expect(ok.withinRules).toBe(true);
    expect(ok.blockedBy).toBeUndefined();

    const blocked = evaluateSlotAvailability({
      startsAt: zonedLocalToUtc(2026, 12, 29, 10, 0, timeZone),
      endsAt: zonedLocalToUtc(2026, 12, 29, 11, 0, timeZone),
      timeZone,
      rules,
      blocks: [block],
    });
    expect(blocked.withinRules).toBe(true);
    expect(blocked.blockedBy?.reason).toBe('Reunião interna');

    const outside = evaluateSlotAvailability({
      startsAt: zonedLocalToUtc(2026, 12, 29, 12, 30, timeZone),
      endsAt: zonedLocalToUtc(2026, 12, 29, 13, 30, timeZone),
      timeZone,
      rules,
      blocks: [],
    });
    expect(outside.withinRules).toBe(false);
  });

  it('finds next available slots filtering past times on the current day and skipping blocked days', () => {
    const rules = [
      { dayOfWeek: 2, startTime: '08:00', endTime: '11:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 4, startTime: '08:00', endTime: '12:00' },
    ];
    const anchorUtc = zonedLocalToUtc(2026, 12, 29, 9, 30, timeZone);

    const slots = findNextAvailableSlots({
      anchorUtc,
      durationMinutes: 60,
      stepMinutes: 60,
      limit: 3,
      horizonDays: 10,
      timeZone,
      rules,
      blocks: [
        {
          startsAt: zonedLocalToUtc(2026, 12, 30, 0, 0, timeZone),
          endsAt: zonedLocalToUtc(2026, 12, 31, 0, 0, timeZone),
        },
      ],
      activeAppointments: [],
    });

    expect(slots).toEqual([
      {
        date: '2026-12-29',
        startsAt: '2026-12-29T13:00:00.000Z',
        endsAt: '2026-12-29T14:00:00.000Z',
      },
      {
        date: '2026-12-31',
        startsAt: '2026-12-31T11:00:00.000Z',
        endsAt: '2026-12-31T12:00:00.000Z',
      },
      {
        date: '2026-12-31',
        startsAt: '2026-12-31T12:00:00.000Z',
        endsAt: '2026-12-31T13:00:00.000Z',
      },
    ]);
  });

  it('returns empty array when no rules exist or entire horizon is blocked', () => {
    const anchorUtc = zonedLocalToUtc(2026, 12, 29, 9, 0, timeZone);

    expect(
      findNextAvailableSlots({
        anchorUtc,
        durationMinutes: 60,
        limit: 5,
        horizonDays: 14,
        timeZone,
        rules: [],
        blocks: [],
        activeAppointments: [],
      })
    ).toEqual([]);

    expect(
      findNextAvailableSlots({
        anchorUtc,
        durationMinutes: 60,
        limit: 5,
        horizonDays: 3,
        timeZone,
        rules: [{ dayOfWeek: 2, startTime: '08:00', endTime: '12:00' }],
        blocks: [
          {
            startsAt: zonedLocalToUtc(2026, 12, 29, 0, 0, timeZone),
            endsAt: zonedLocalToUtc(2027, 1, 2, 0, 0, timeZone),
          },
        ],
        activeAppointments: [],
      })
    ).toEqual([]);
  });
});
