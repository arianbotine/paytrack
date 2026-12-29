import { BadRequestException } from '@nestjs/common';

export interface TimeInterval {
  startsAt: Date;
  endsAt: Date;
}

export interface AvailabilityRuleWindow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface NextAvailableSlot {
  date: string;
  startsAt: string;
  endsAt: string;
}

export interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseTimeToMinutes(hhmm: string): number {
  const match = TIME_PATTERN.exec(hhmm);
  if (!match) {
    throw new BadRequestException(
      `Horário inválido "${hhmm}". Use o formato HH:mm`
    );
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function validateTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new BadRequestException(`Fuso horário inválido: "${timeZone}"`);
  }
}

export function validateAvailabilityRules(
  rules: AvailabilityRuleWindow[]
): void {
  const byDay = new Map<number, Array<{ start: number; end: number }>>();

  for (const rule of rules) {
    if (!Number.isInteger(rule.dayOfWeek) || rule.dayOfWeek < 0 || rule.dayOfWeek > 6) {
      throw new BadRequestException(
        'Dia da semana inválido. Utilize valores de 0 (domingo) a 6 (sábado)'
      );
    }

    const start = parseTimeToMinutes(rule.startTime);
    const end = parseTimeToMinutes(rule.endTime);

    if (start >= end) {
      throw new BadRequestException(
        `Horário inicial (${rule.startTime}) deve ser anterior ao horário final (${rule.endTime})`
      );
    }

    const dayRanges = byDay.get(rule.dayOfWeek) ?? [];
    for (const existing of dayRanges) {
      if (start < existing.end && end > existing.start) {
        throw new BadRequestException(
          'Existem faixas de atendimento sobrepostas no mesmo dia da semana'
        );
      }
    }
    dayRanges.push({ start, end });
    byDay.set(rule.dayOfWeek, dayRanges);
  }
}

export function getZonedDateParts(date: Date, timeZone: string): ZonedDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find(p => p.type === type)?.value ?? 0);

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') === 24 ? 0 : get('hour');
  const minute = get('minute');
  const second = get('second');
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  return { year, month, day, hour, minute, second, dayOfWeek };
}

/**
 * Converte data e hora locais de um fuso IANA para o instante UTC correspondente.
 */
export function zonedLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = new Date(targetAsUtcMs);

  for (let i = 0; i < 2; i++) {
    const zoned = getZonedDateParts(guess, timeZone);
    const zonedAsUtcMs = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
      0
    );
    const diffMs = targetAsUtcMs - zonedAsUtcMs;
    if (diffMs === 0) {
      break;
    }
    guess = new Date(guess.getTime() + diffMs);
  }

  return guess;
}

export function getDayRangeUtc(
  dateStr: string,
  timeZone: string
): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  startUtc: Date;
  endUtc: Date;
} {
  const match = DATE_PATTERN.exec(dateStr);
  if (!match) {
    throw new BadRequestException(
      'Data inválida. Utilize o formato YYYY-MM-DD'
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    throw new BadRequestException('Data de calendário inexistente');
  }

  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  const startUtc = zonedLocalToUtc(year, month, day, 0, 0, timeZone);
  const endUtc = zonedLocalToUtc(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    0,
    0,
    timeZone
  );

  return {
    year,
    month,
    day,
    dayOfWeek: checkDate.getUTCDay(),
    startUtc,
    endUtc,
  };
}

export function subtractIntervals(
  base: TimeInterval[],
  exclusions: TimeInterval[]
): TimeInterval[] {
  let result = [...base];

  for (const ex of exclusions) {
    const exStart = ex.startsAt.getTime();
    const exEnd = ex.endsAt.getTime();
    if (exEnd <= exStart) continue;

    const next: TimeInterval[] = [];
    for (const seg of result) {
      const segStart = seg.startsAt.getTime();
      const segEnd = seg.endsAt.getTime();

      if (exEnd <= segStart || exStart >= segEnd) {
        next.push(seg);
        continue;
      }

      if (exStart > segStart) {
        next.push({ startsAt: seg.startsAt, endsAt: ex.startsAt });
      }
      if (exEnd < segEnd) {
        next.push({ startsAt: ex.endsAt, endsAt: seg.endsAt });
      }
    }
    result = next;
  }

  return result.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export function computeAvailableSlots(params: {
  date: string;
  durationMinutes: number;
  stepMinutes?: number;
  timeZone: string;
  rules: AvailabilityRuleWindow[];
  blocks: TimeInterval[];
  activeAppointments: TimeInterval[];
}): Array<{ startsAt: string; endsAt: string }> {
  const {
    date,
    durationMinutes,
    timeZone,
    rules,
    blocks,
    activeAppointments,
  } = params;
  const stepMinutes = params.stepMinutes ?? Math.min(30, durationMinutes);
  const { year, month, day, dayOfWeek } = getDayRangeUtc(date, timeZone);

  const dayRules = rules
    .filter(r => r.dayOfWeek === dayOfWeek)
    .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));

  if (dayRules.length === 0) {
    return [];
  }

  const baseWindows: TimeInterval[] = dayRules.map(rule => {
    const startMin = parseTimeToMinutes(rule.startTime);
    const endMin = parseTimeToMinutes(rule.endTime);
    return {
      startsAt: zonedLocalToUtc(
        year,
        month,
        day,
        Math.floor(startMin / 60),
        startMin % 60,
        timeZone
      ),
      endsAt: zonedLocalToUtc(
        year,
        month,
        day,
        Math.floor(endMin / 60),
        endMin % 60,
        timeZone
      ),
    };
  });

  const freeSegments = subtractIntervals(baseWindows, [
    ...blocks,
    ...activeAppointments,
  ]);

  const durationMs = durationMinutes * 60_000;
  const stepMs = stepMinutes * 60_000;
  const slots: Array<{ startsAt: string; endsAt: string }> = [];

  for (const segment of freeSegments) {
    let cursor = segment.startsAt.getTime();
    const limit = segment.endsAt.getTime();

    while (cursor + durationMs <= limit) {
      slots.push({
        startsAt: new Date(cursor).toISOString(),
        endsAt: new Date(cursor + durationMs).toISOString(),
      });
      cursor += stepMs;
    }
  }

  return slots;
}

/**
 * Verifica se o intervalo `[startsAt, endsAt]` cabe em alguma faixa do expediente semanal
 * no fuso da organização e não intersecta nenhum bloqueio de não atendimento.
 */
export function evaluateSlotAvailability(params: {
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  rules: AvailabilityRuleWindow[];
  blocks: Array<TimeInterval & { reason?: string | null }>;
}): {
  withinRules: boolean;
  blockedBy?: TimeInterval & { reason?: string | null };
} {
  const { startsAt, endsAt, timeZone, rules, blocks } = params;

  const conflictingBlock = blocks.find(
    block =>
      block.startsAt.getTime() < endsAt.getTime() &&
      block.endsAt.getTime() > startsAt.getTime()
  );

  const startLocal = getZonedDateParts(startsAt, timeZone);
  const endLocal = getZonedDateParts(endsAt, timeZone);

  const sameLocalDay =
    startLocal.year === endLocal.year &&
    startLocal.month === endLocal.month &&
    startLocal.day === endLocal.day;

  const startMinutes = startLocal.hour * 60 + startLocal.minute;
  const endMinutes = endLocal.hour * 60 + endLocal.minute;

  const withinRules =
    sameLocalDay &&
    rules.some(rule => {
      if (rule.dayOfWeek !== startLocal.dayOfWeek) return false;
      const ruleStart = parseTimeToMinutes(rule.startTime);
      const ruleEnd = parseTimeToMinutes(rule.endTime);
      return startMinutes >= ruleStart && endMinutes <= ruleEnd;
    });

  return {
    withinRules,
    blockedBy: conflictingBlock,
  };
}

/**
 * Busca os próximos horários livres futuros a partir de `anchorUtc`, iterando dia a dia
 * no fuso horário da organização até atingir `limit` ou esgotar `horizonDays`.
 */
export function findNextAvailableSlots(params: {
  anchorUtc: Date;
  durationMinutes: number;
  limit: number;
  horizonDays: number;
  stepMinutes?: number;
  timeZone: string;
  rules: AvailabilityRuleWindow[];
  blocks: TimeInterval[];
  activeAppointments: TimeInterval[];
}): NextAvailableSlot[] {
  const {
    anchorUtc,
    durationMinutes,
    limit,
    horizonDays,
    stepMinutes,
    timeZone,
    rules,
    blocks,
    activeAppointments,
  } = params;

  if (rules.length === 0 || limit <= 0 || horizonDays <= 0) {
    return [];
  }

  const anchorMs = anchorUtc.getTime();
  const anchorLocal = getZonedDateParts(anchorUtc, timeZone);
  const results: NextAvailableSlot[] = [];

  for (let offset = 0; offset < horizonDays && results.length < limit; offset++) {
    const cursorDate = new Date(
      Date.UTC(anchorLocal.year, anchorLocal.month - 1, anchorLocal.day + offset)
    );
    const dateStr = `${cursorDate.getUTCFullYear()}-${String(cursorDate.getUTCMonth() + 1).padStart(2, '0')}-${String(cursorDate.getUTCDate()).padStart(2, '0')}`;

    const daySlots = computeAvailableSlots({
      date: dateStr,
      durationMinutes,
      stepMinutes,
      timeZone,
      rules,
      blocks,
      activeAppointments,
    });

    for (const slot of daySlots) {
      if (new Date(slot.startsAt).getTime() <= anchorMs) {
        continue;
      }
      results.push({
        date: dateStr,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      });
      if (results.length >= limit) {
        break;
      }
    }
  }

  return results;
}
