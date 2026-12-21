/**
 * Opções canônicas de cores para categorias e tags com rótulos acessíveis.
 * Deve permanecer sincronizada com backend e frontend.
 */
export const ENTITY_COLOR_OPTIONS = [
  { hex: '#3B82F6', label: 'Azul' },
  { hex: '#10B981', label: 'Esmeralda' },
  { hex: '#F59E0B', label: 'Âmbar' },
  { hex: '#EF4444', label: 'Vermelho' },
  { hex: '#8B5CF6', label: 'Violeta' },
  { hex: '#EC4899', label: 'Rosa' },
  { hex: '#06B6D4', label: 'Ciano' },
  { hex: '#84CC16', label: 'Lima' },
  { hex: '#F97316', label: 'Laranja' },
  { hex: '#6366F1', label: 'Índigo' },
  { hex: '#14B8A6', label: 'Turquesa' },
  { hex: '#D946EF', label: 'Fúcsia' },
  { hex: '#E11D48', label: 'Carmesim' },
  { hex: '#0EA5E9', label: 'Celeste' },
  { hex: '#65A30D', label: 'Oliva' },
  { hex: '#64748B', label: 'Ardósia' },
] as const;

export type EntityColor = (typeof ENTITY_COLOR_OPTIONS)[number]['hex'];

export const ENTITY_COLOR_PALETTE: readonly EntityColor[] =
  ENTITY_COLOR_OPTIONS.map(option => option.hex);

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
