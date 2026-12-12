import type { Speed } from '../sim/state';

/** The running speeds, slowest first. */
export const RUN_SPEEDS = [0.5, 1, 2, 4] as const;

/**
 * The speed a time hotkey asks for, or null if the key is not one. Space and 2 pause and play,
 * 1 goes one step slower and 3 one step faster (from the speed before the pause, if paused).
 */
export function speedForKey(key: string, speed: Speed, lastSpeed: Speed): Speed | null {
  if (key === ' ' || key === '2') return speed === 0 ? lastSpeed : 0;
  const from = speed === 0 ? lastSpeed : speed;
  if (key === '1') return [...RUN_SPEEDS].reverse().find((s) => s < from) ?? from;
  if (key === '3') return RUN_SPEEDS.find((s) => s > from) ?? from;
  return null;
}
