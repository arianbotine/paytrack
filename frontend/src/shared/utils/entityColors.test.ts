import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENTITY_COLOR_PALETTE, pickLeastUsedColor } from './entityColors.ts';

describe('pickLeastUsedColor', () => {
  it('returns the first canonical color when the palette is empty', () => {
    assert.equal(
      pickLeastUsedColor(['#3B82F6'], [], () => 0),
      ENTITY_COLOR_PALETTE[0]
    );
  });

  it('prioritizes unused colors over already used colors', () => {
    const used = ENTITY_COLOR_PALETTE.slice(0, 15);
    assert.equal(
      pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0),
      ENTITY_COLOR_PALETTE[15]
    );
  });

  it('picks among colors with the lowest count when all colors are in use', () => {
    const used = [
      ...ENTITY_COLOR_PALETTE,
      ENTITY_COLOR_PALETTE[0],
      ENTITY_COLOR_PALETTE[1],
    ];
    const leastUsed = ENTITY_COLOR_PALETTE.slice(2);

    assert.equal(
      pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0),
      leastUsed[0]
    );
    assert.equal(
      pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0.9999),
      leastUsed[leastUsed.length - 1]
    );
  });

  it('normalizes used colors case-insensitively and ignores legacy colors', () => {
    const palette = ['#3B82F6', '#10B981'] as const;

    assert.equal(
      pickLeastUsedColor(
        [' #3b82f6 ', '#123456', null, undefined],
        palette,
        () => 0
      ),
      '#10B981'
    );
  });
});
