import { cleanName, nameLength } from '../sim/sanitize';
import { NAME_MAX } from '../sim/limits';

const KEY = 'bookstore-tycoon.profile';

/** Who is playing the campaign: asked for once, then used in every scenario (and changeable later). */
export interface Profile { v: 1; playerName: string | null }

/** Reads a stored profile defensively: the name is cleaned and length-checked, anything else is ignored. */
export function parseProfile(raw: unknown): Profile {
  const name = typeof raw === 'object' && raw !== null && (raw as { v?: unknown }).v === 1 ? cleanName((raw as { playerName?: unknown }).playerName) : '';
  return { v: 1, playerName: name && nameLength(name) <= NAME_MAX ? name : null };
}

export function loadProfile(): Profile {
  try { return parseProfile(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return { v: 1, playerName: null }; }
}

export function saveProfile(p: Profile): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: asked again next visit */ }
}
