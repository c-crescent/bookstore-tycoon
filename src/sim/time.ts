import type { Balance } from '../content/schemas';

export const TICKS_PER_MINUTE = 10;
export const TICKS_PER_HOUR = TICKS_PER_MINUTE * 60;
/** At 1× speed one game hour lasts 20 real seconds, slow enough to watch a checkout or a restock happen. */
export const TICKS_PER_SECOND_AT_1X = TICKS_PER_HOUR / 20;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function ticksPerDay(b: Balance): number {
  return (b.closeHour - b.openHour) * TICKS_PER_HOUR;
}

/** Clock for a tick within the current day (tick 0 = opening time). */
export function clock(b: Balance, tickOfDay: number): { hour: number; minute: number; label: string } {
  const totalMin = b.openHour * 60 + Math.floor(tickOfDay / TICKS_PER_MINUTE);
  const hour = Math.floor(totalMin / 60);
  const minute = totalMin % 60;
  return { hour, minute, label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

/** Day 1 is a Monday. */
export function weekday(day: number): (typeof WEEKDAYS)[number] {
  return WEEKDAYS[(day - 1) % 7]!;
}
