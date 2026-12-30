import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getZonedCurrentTime } from './currentTime.ts';

describe('getZonedCurrentTime', () => {
  it('converts UTC instant to organization timezone and computes minute percent', () => {
    const now = new Date('2026-12-30T17:30:00.000Z');
    const result = getZonedCurrentTime(now, 'America/Sao_Paulo');

    assert.equal(result.dateKey, '2026-12-30');
    assert.equal(result.hour, 14);
    assert.equal(result.minute, 30);
    assert.equal(result.formattedTime, '14:30');
    assert.equal(result.isWithinVisibleHours, true);
    assert.equal(result.minutePercent, 50);
  });

  it('marks times outside 07:00-20:59 as not within visible hours', () => {
    const early = getZonedCurrentTime(
      new Date('2026-12-30T09:15:00.000Z'),
      'America/Sao_Paulo'
    );
    assert.equal(early.hour, 6);
    assert.equal(early.isWithinVisibleHours, false);

    const late = getZonedCurrentTime(
      new Date('2026-12-31T00:05:00.000Z'),
      'America/Sao_Paulo'
    );
    assert.equal(late.hour, 21);
    assert.equal(late.isWithinVisibleHours, false);
  });

  it('falls back gracefully when timezone is invalid', () => {
    const now = new Date('2026-12-30T15:00:00.000Z');
    const result = getZonedCurrentTime(now, 'Invalid/TimeZone');
    assert.match(result.formattedTime, /^\d{2}:\d{2}$/);
    assert.equal(result.nowMs, now.getTime());
  });
});
