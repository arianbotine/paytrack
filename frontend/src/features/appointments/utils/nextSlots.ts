import { format, isToday, isTomorrow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { NextAvailableSlot } from '../types';

export interface NextSlotDayGroup {
  date: string;
  label: string;
  slots: NextAvailableSlot[];
}

function formatGroupDateLabel(dateStr: string): string {
  const dateObj = new Date(`${dateStr}T12:00:00`);
  const formattedDay = format(dateObj, "EEE, dd 'de' MMM", { locale: ptBR });
  if (isToday(dateObj)) {
    return `Hoje • ${formattedDay}`;
  }
  if (isTomorrow(dateObj)) {
    return `Amanhã • ${formattedDay}`;
  }
  return formattedDay.charAt(0).toUpperCase() + formattedDay.slice(1);
}

/**
 * Agrupa horários livres retornados pela API por data local para leitura rápida.
 */
export function groupNextSlotsByDate(
  slots: NextAvailableSlot[]
): NextSlotDayGroup[] {
  const map = new Map<string, NextAvailableSlot[]>();
  for (const slot of slots) {
    const existing = map.get(slot.date);
    if (existing) {
      existing.push(slot);
    } else {
      map.set(slot.date, [slot]);
    }
  }
  return Array.from(map.entries()).map(([date, daySlots]) => ({
    date,
    label: formatGroupDateLabel(date),
    slots: daySlots,
  }));
}
