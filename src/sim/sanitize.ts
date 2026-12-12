import type { SaveGame } from './index';
import { NAME_MAX } from './limits';

/**
 * A name a player typed, made safe to keep and show: Unicode-normalised, with HTML-like tags and angle brackets, control and invisible
 * characters (zero-width, bidi overrides, ...) removed, every kind of space turned into one plain space, runs of
 * stacked accents trimmed and the ends trimmed. Returns '' if nothing readable (no letter or digit) is left.
 */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw
    .normalize('NFC')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\t\n\r\p{Zs}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\p{C}/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : '';
}

/** Length as a person counts it (a whole emoji is one), not in UTF-16 units. */
export const nameLength = (s: string): number => Array.from(s).length;

export { NAME_MAX };

/** A seed from text (the address bar, a box): a whole number from 0 up, else the fallback. */
export function parseSeed(raw: string | null | undefined, fallback = 1): number {
  if (raw === null || raw === undefined || !/^\d{1,10}$/.test(raw.trim())) return fallback;
  const n = Number(raw.trim());
  return n <= 0x7fffffff ? n : fallback;
}

/** Biggest save we will replay: a game this long is far past anything played, and it stops a doctored save from hanging the page. */
export const SAVE_MAX_TICKS = 5_000_000;
export const SAVE_MAX_COMMANDS = 200_000;

const isCount = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;

/** Checks the shape of something read back from storage (or a file) before it is replayed. Null if it is not a usable save. */
export function parseSave(raw: unknown): SaveGame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !isCount(r.seed, 0xffffffff) || !isCount(r.tick, SAVE_MAX_TICKS)) return null;
  if (r.scenario !== undefined && (typeof r.scenario !== 'string' || !/^[a-z][a-z0-9-]{0,40}$/.test(r.scenario))) return null;
  if (typeof r.contentHash !== 'string' || r.contentHash.length > 128) return null;
  if (!Array.isArray(r.log) || r.log.length > SAVE_MAX_COMMANDS) return null;
  let last = 0;
  for (const e of r.log as unknown[]) {
    if (typeof e !== 'object' || e === null) return null;
    const { tick, cmd } = e as { tick?: unknown; cmd?: unknown };
    if (!isCount(tick, SAVE_MAX_TICKS) || tick < last) return null;
    if (typeof cmd !== 'object' || cmd === null || typeof (cmd as { t?: unknown }).t !== 'string') return null;
    last = tick;
  }
  if (last > (r.tick as number)) return null;
  return r as unknown as SaveGame;
}
