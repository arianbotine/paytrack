import { useEffect, useState } from 'react';
import {
  getZonedCurrentTime,
  type ZonedCurrentTime,
} from '../utils/currentTime';

export function useCurrentTime(
  timeZone: string = 'America/Sao_Paulo',
  intervalMs: number = 60_000
): ZonedCurrentTime {
  const [current, setCurrent] = useState<ZonedCurrentTime>(() =>
    getZonedCurrentTime(new Date(), timeZone)
  );

  useEffect(() => {
    setCurrent(getZonedCurrentTime(new Date(), timeZone));
    const timer = window.setInterval(() => {
      setCurrent(getZonedCurrentTime(new Date(), timeZone));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [timeZone, intervalMs]);

  return current;
}
