import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { advanceDateByOneMonth } from './dateShift.ts';

describe('advanceDateByOneMonth', () => {
  it('advances standard dates by one month', () => {
    assert.equal(advanceDateByOneMonth('2026-04-15'), '2026-05-15');
    assert.equal(
      advanceDateByOneMonth('2026-04-15T12:00:00.000Z'),
      '2026-05-15'
    );
  });

  it('wraps December to January of the next year', () => {
    assert.equal(advanceDateByOneMonth('2026-12-20'), '2027-01-20');
  });

  it('clamps end-of-month days for shorter months including leap years', () => {
    assert.equal(advanceDateByOneMonth('2026-01-31'), '2026-02-28');
    assert.equal(advanceDateByOneMonth('2024-01-31'), '2024-02-29');
    assert.equal(advanceDateByOneMonth('2024-01-30'), '2024-02-29');
    assert.equal(advanceDateByOneMonth('2026-03-31'), '2026-04-30');
  });
});
