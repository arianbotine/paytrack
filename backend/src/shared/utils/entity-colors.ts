/**
 * Paleta canônica unificada de 16 cores hexadecimais para categorias e tags.
 * Deve permanecer sincronizada com frontend e mobile.
 */
export const ENTITY_COLOR_PALETTE = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
  '#F97316',
  '#6366F1',
  '#14B8A6',
  '#D946EF',
  '#E11D48',
  '#0EA5E9',
  '#65A30D',
  '#64748B',
] as const;

export type EntityColor = (typeof ENTITY_COLOR_PALETTE)[number];

/**
 * Seleciona uma cor da paleta com a menor contagem de uso dentre as cores fornecidas,
 * priorizando cores nunca utilizadas e desempatando aleatoriamente via `rng`.
 */
export function pickLeastUsedColor(
  usedColors: Iterable<string | null | undefined>,
  palette: readonly string[] = ENTITY_COLOR_PALETTE,
  rng: () => number = Math.random
): string {
  if (palette.length === 0) {
    return ENTITY_COLOR_PALETTE[0];
  }

  const counts = new Map<string, { color: string; count: number }>();

  for (const color of palette) {
    const normalized = color.trim().toUpperCase();
    if (!counts.has(normalized)) {
      counts.set(normalized, { color, count: 0 });
    }
  }

  for (const usedColor of usedColors) {
    if (!usedColor) {
      continue;
    }
    const normalized = usedColor.trim().toUpperCase();
    const entry = counts.get(normalized);
    if (entry) {
      entry.count += 1;
    }
  }

  let minCount = Infinity;
  for (const entry of counts.values()) {
    if (entry.count < minCount) {
      minCount = entry.count;
    }
  }

  const candidates: string[] = [];
  for (const entry of counts.values()) {
    if (entry.count === minCount) {
      candidates.push(entry.color);
    }
  }

  const rawIndex = Math.floor(rng() * candidates.length);
  const index = Math.max(0, Math.min(rawIndex, candidates.length - 1));
  return candidates[index];
}
