export const VISIBLE_START_HOUR = 7;
export const VISIBLE_END_HOUR = 20;

export interface ZonedCurrentTime {
  dateKey: string;
  hour: number;
  minute: number;
  formattedTime: string;
  isWithinVisibleHours: boolean;
  minutePercent: number;
  nowMs: number;
}

/**
 * Extrai data e hora atuais no fuso horário da organização para posicionar o indicador "Agora".
 */
export function getZonedCurrentTime(
  now: Date = new Date(),
  timeZone: string = 'America/Sao_Paulo'
): ZonedCurrentTime {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });

    const parts = formatter.formatToParts(now);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find(p => p.type === type)?.value ?? '00';

    const year = get('year');
    const month = get('month');
    const day = get('day');
    const rawHour = Number(get('hour'));
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(get('minute'));

    return {
      dateKey: `${year}-${month}-${day}`,
      hour,
      minute,
      formattedTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      isWithinVisibleHours:
        hour >= VISIBLE_START_HOUR && hour <= VISIBLE_END_HOUR,
      minutePercent: (minute / 60) * 100,
      nowMs: now.getTime(),
    };
  } catch {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = now.getHours();
    const minute = now.getMinutes();

    return {
      dateKey: `${year}-${month}-${day}`,
      hour,
      minute,
      formattedTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      isWithinVisibleHours:
        hour >= VISIBLE_START_HOUR && hour <= VISIBLE_END_HOUR,
      minutePercent: (minute / 60) * 100,
      nowMs: now.getTime(),
    };
  }
}
