/**
 * Avança uma data no formato `yyyy-MM-dd` (ou ISO) em exatamente um mês,
 * aplicando clamp para o último dia do mês destino quando o dia original
 * não existir (ex.: 31/01 -> 28/02 ou 29/02 em ano bissexto).
 */
export function advanceDateByOneMonth(dateValue: string): string {
  const datePart = dateValue.split('T')[0];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) {
    return datePart;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const targetYear = month === 12 ? year + 1 : year;
  const targetMonth = month === 12 ? 1 : month + 1;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}
