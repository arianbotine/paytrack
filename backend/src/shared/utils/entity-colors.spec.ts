import { ENTITY_COLOR_PALETTE, pickLeastUsedColor } from './entity-colors';

describe('pickLeastUsedColor', () => {
  it('returns the first canonical color when the provided palette is empty', () => {
    expect(pickLeastUsedColor(['#3B82F6'], [], () => 0)).toBe(
      ENTITY_COLOR_PALETTE[0]
    );
  });

  it('picks from all palette colors when no colors have been used', () => {
    expect(pickLeastUsedColor([], ENTITY_COLOR_PALETTE, () => 0)).toBe(
      ENTITY_COLOR_PALETTE[0]
    );
    expect(pickLeastUsedColor([], ENTITY_COLOR_PALETTE, () => 0.9999)).toBe(
      ENTITY_COLOR_PALETTE[ENTITY_COLOR_PALETTE.length - 1]
    );
  });

  it('prioritizes unused colors over already used colors', () => {
    const used = ENTITY_COLOR_PALETTE.slice(0, 15);
    const remaining = ENTITY_COLOR_PALETTE[15];

    expect(pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0)).toBe(
      remaining
    );
    expect(pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0.99)).toBe(
      remaining
    );
  });

  it('picks among colors with the lowest usage count when all colors are in use', () => {
    const used = [
      ...ENTITY_COLOR_PALETTE,
      ENTITY_COLOR_PALETTE[0],
      ENTITY_COLOR_PALETTE[1],
    ];
    const leastUsedCandidates = ENTITY_COLOR_PALETTE.slice(2);

    const firstPick = pickLeastUsedColor(used, ENTITY_COLOR_PALETTE, () => 0);
    const lastPick = pickLeastUsedColor(
      used,
      ENTITY_COLOR_PALETTE,
      () => 0.9999
    );

    expect(firstPick).toBe(leastUsedCandidates[0]);
    expect(lastPick).toBe(leastUsedCandidates[leastUsedCandidates.length - 1]);
  });

  it('normalizes used colors case-insensitively and trims whitespace', () => {
    const palette = ['#3B82F6', '#10B981'] as const;

    expect(pickLeastUsedColor(['  #3b82f6  '], palette, () => 0)).toBe(
      '#10B981'
    );
  });

  it('ignores legacy colors outside the palette and nullish values', () => {
    const palette = ['#3B82F6', '#10B981'] as const;

    expect(
      pickLeastUsedColor(
        ['#123456', '#ABCDEF', null, undefined, '', '#3B82F6'],
        palette,
        () => 0
      )
    ).toBe('#10B981');
  });

  it('breaks ties deterministically using the injected rng', () => {
    const palette = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444'] as const;
    const used = ['#10B981'];

    expect(pickLeastUsedColor(used, palette, () => 0)).toBe('#3B82F6');
    expect(pickLeastUsedColor(used, palette, () => 0.4)).toBe('#F59E0B');
    expect(pickLeastUsedColor(used, palette, () => 0.9)).toBe('#EF4444');
  });
});
