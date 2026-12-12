import orderUrl from './sounds/order.mp3';
import saleUrl from './sounds/sale.mp3';

const KEY = 'cmp.sound';
/** At high game speed sales come in bunches: play the till no more often than this. */
const SALE_GAP_MS = 300;

/** Whether sound effects are on (they are unless the player turned them off). */
export function storedSound(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function keepSound(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode: the choice just is not kept */ }
}

const loaded = new Map<string, HTMLAudioElement>();
let lastSale = -Infinity;

function play(url: string): void {
  let audio = loaded.get(url);
  if (!audio) loaded.set(url, (audio = new Audio(url)));
  // A copy, so a new sound does not cut off one still ringing.
  const ring = audio.cloneNode() as HTMLAudioElement;
  // Browsers refuse sound until the player has clicked or pressed a key: stay quiet then.
  void ring.play().catch(() => {});
}

/** The ka-ching of a sale. */
export function playSale(): void {
  const now = performance.now();
  if (now - lastSale < SALE_GAP_MS) return;
  lastSale = now;
  play(saleUrl);
}

/** The chime of an order the player has placed. */
export const playOrder = (): void => play(orderUrl);
