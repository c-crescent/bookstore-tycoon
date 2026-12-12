import { emptyProgress, parseProgress, type Progress } from '../sim/progress';
import { CAMPAIGN } from './campaign';

const KEY = 'bookstore-tycoon.progress';

/** Campaign progress from this browser (empty if there is none, or it is unreadable). */
export function loadProgress(): Progress {
  try { return parseProgress(JSON.parse(localStorage.getItem(KEY) ?? 'null'), CAMPAIGN); } catch { return emptyProgress(); }
}

export function saveProgress(p: Progress): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: progress lasts this visit only */ }
}
