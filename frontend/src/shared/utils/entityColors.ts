/**
 * Paleta canônica unificada de 16 cores hexadecimais para categorias e tags.
 * Deve permanecer sincronizada com backend e mobile.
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

const parseHexColor = (hex: string): [number, number, number] | null => {
  const cleaned = hex.trim().replace(/^#/, '');
  const expanded =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map(char => `${char}${char}`)
          .join('')
      : cleaned;

  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;

  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16),
  ];
};

const toLinearChannel = (value: number): number => {
  const normalized = value / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
};

const getRelativeLuminance = (rgb: [number, number, number]): number =>
  0.2126 * toLinearChannel(rgb[0]) +
  0.7152 * toLinearChannel(rgb[1]) +
  0.0722 * toLinearChannel(rgb[2]);

/**
 * Retorna a cor de texto (`#111827` ou `#ffffff`) com maior contraste WCAG sobre um fundo hexadecimal.
 */
export function getAccessibleTextColor(backgroundColor?: string): string {
  if (!backgroundColor) return '#111827';
  const rgb = parseHexColor(backgroundColor);
  if (!rgb) return '#111827';

  const backgroundLuminance = getRelativeLuminance(rgb);
  const contrastWithWhite = 1.05 / (backgroundLuminance + 0.05);
  const darkLuminance = getRelativeLuminance([17, 24, 39]);
  const contrastWithDark =
    (Math.max(backgroundLuminance, darkLuminance) + 0.05) /
    (Math.min(backgroundLuminance, darkLuminance) + 0.05);

  return contrastWithDark >= contrastWithWhite ? '#111827' : '#ffffff';
}
