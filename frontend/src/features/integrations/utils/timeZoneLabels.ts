export interface FriendlyTimeZoneOption {
  value: string;
  label: string;
}

const KNOWN_TIME_ZONE_LABELS: Record<string, string> = {
  'America/Sao_Paulo': 'Horário de Brasília (SP, RJ, MG, Sul, NE)',
  'America/Fortaleza': 'Horário de Fortaleza (CE, RN, PB, MA, PI)',
  'America/Recife': 'Horário de Recife (PE, AL, SE)',
  'America/Belem': 'Horário de Belém (PA, AP)',
  'America/Manaus': 'Horário de Manaus (AM, RO, RR)',
  'America/Cuiaba': 'Horário de Cuiabá (MT, MS)',
  'America/Rio_Branco': 'Horário do Acre (AC)',
  'America/Noronha': 'Fernando de Noronha',
  UTC: 'Horário Universal (UTC)',
};

export const DEFAULT_FRIENDLY_TIME_ZONES: readonly string[] = [
  'America/Sao_Paulo',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Manaus',
  'America/Cuiaba',
  'America/Rio_Branco',
  'America/Noronha',
  'UTC',
];

/**
 * Converte um identificador IANA de fuso horário em um rótulo legível em português.
 */
export function formatTimeZoneLabel(timeZone: string): string {
  const known = KNOWN_TIME_ZONE_LABELS[timeZone];
  if (known) {
    return known;
  }
  const cityPart = timeZone.split('/').pop() ?? timeZone;
  const readableCity = cityPart.replaceAll('_', ' ');
  return `Horário local (${readableCity})`;
}

/**
 * Monta a lista de opções de fuso horário preservando sempre o fuso do navegador
 * e o fuso salvo pela conta do usuário, sem duplicações.
 */
export function buildFriendlyTimeZoneOptions(
  browserTimeZone: string,
  selectedTimeZone: string
): FriendlyTimeZoneOption[] {
  const unique = new Set<string>([
    ...DEFAULT_FRIENDLY_TIME_ZONES,
    browserTimeZone,
    selectedTimeZone,
  ]);
  return Array.from(unique)
    .filter(Boolean)
    .map(value => ({
      value,
      label: formatTimeZoneLabel(value),
    }));
}
