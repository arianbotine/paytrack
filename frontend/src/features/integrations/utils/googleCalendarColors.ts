export interface GoogleCalendarColorOption {
  hex: string;
  label: string;
}

/**
 * Paleta oficial de 24 cores de agenda (Material) exibida no Google Calendar Web,
 * com nomes em português para identificação manual da etiqueta visual no PayTrack.
 */
export const GOOGLE_CALENDAR_COLOR_OPTIONS: readonly GoogleCalendarColorOption[] =
  [
    { hex: '#D50000', label: 'Tomate' },
    { hex: '#E67C73', label: 'Flamingo' },
    { hex: '#F4511E', label: 'Tangerina' },
    { hex: '#F6BF26', label: 'Banana' },
    { hex: '#33B679', label: 'Sálvia' },
    { hex: '#0B8043', label: 'Manjericão' },
    { hex: '#039BE5', label: 'Pavão' },
    { hex: '#3F51B5', label: 'Mirtilo' },
    { hex: '#7986CB', label: 'Lavanda' },
    { hex: '#8E24AA', label: 'Uva' },
    { hex: '#616161', label: 'Grafite' },
    { hex: '#AD1457', label: 'Beterraba' },
    { hex: '#D81B60', label: 'Flor de cerejeira' },
    { hex: '#EF6C00', label: 'Abóbora' },
    { hex: '#F09300', label: 'Manga' },
    { hex: '#E4C441', label: 'Cidra' },
    { hex: '#C0CA33', label: 'Abacate' },
    { hex: '#7CB342', label: 'Pistache' },
    { hex: '#009688', label: 'Eucalipto' },
    { hex: '#4285F4', label: 'Cobalto' },
    { hex: '#B39DDB', label: 'Glicínia' },
    { hex: '#9E69AF', label: 'Ametista' },
    { hex: '#A79B8E', label: 'Bétula' },
    { hex: '#795548', label: 'Cacau' },
  ];

const COLOR_BY_HEX = new Map(
  GOOGLE_CALENDAR_COLOR_OPTIONS.map(option => [option.hex, option])
);

export function normalizeGoogleCalendarColor(
  value?: string | null
): string | null {
  if (!value) return null;
  const normalized = value.trim().toUpperCase();
  return COLOR_BY_HEX.has(normalized) ? normalized : null;
}

export function getGoogleCalendarColorLabel(
  value?: string | null
): string | null {
  const normalized = normalizeGoogleCalendarColor(value);
  if (!normalized) return null;
  return COLOR_BY_HEX.get(normalized)?.label ?? null;
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;

  const toLinear = (offset: number): number => {
    const channel = Number.parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * toLinear(0) + 0.7152 * toLinear(2) + 0.0722 * toLinear(4);
}

function getContrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Retorna a cor de ícone (clara ou escura) com maior razão de contraste WCAG sobre o swatch selecionado.
 */
export function getContrastIconColor(hex: string): '#1A1A1A' | '#FFFFFF' {
  const luminance = getRelativeLuminance(hex);
  const contrastWithWhite = getContrastRatio(luminance, 1);
  const contrastWithDark = getContrastRatio(
    luminance,
    getRelativeLuminance('#1A1A1A')
  );
  return contrastWithDark >= contrastWithWhite ? '#1A1A1A' : '#FFFFFF';
}
