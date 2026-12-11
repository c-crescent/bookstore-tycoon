/**
 * sfc32: small, fast, good-quality 32-bit PRNG. Its whole state is four uint32s
 * stored in SimState, so saving a game also saves the random stream.
 */
export type RngState = [number, number, number, number];

export function seedRng(seed: number): RngState {
  // splitmix32 to spread a small integer seed over 128 bits of state.
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  const st: RngState = [next(), next(), next(), next()];
  for (let i = 0; i < 12; i++) nextU32(st); // warm up
  return st;
}

export function nextU32(st: RngState): number {
  let [a, b, c, d] = st;
  const t = (((a + b) >>> 0) + d) >>> 0;
  d = (d + 1) >>> 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) >>> 0;
  c = ((c << 21) | (c >>> 11)) >>> 0;
  c = (c + t) >>> 0;
  st[0] = a >>> 0; st[1] = b; st[2] = c; st[3] = d;
  return t;
}

/** Float in [0, 1). */
export function random(st: RngState): number {
  return nextU32(st) / 4294967296;
}

/** Integer in [min, max]. */
export function randInt(st: RngState, min: number, max: number): number {
  return min + Math.floor(random(st) * (max - min + 1));
}

export function chance(st: RngState, p: number): boolean {
  return random(st) < p;
}

/** Pick a key by weight. Iterates `keys` in the order given, so results are deterministic. */
export function pickWeighted<K extends string>(st: RngState, keys: readonly K[], weights: Record<K, number>): K {
  let total = 0;
  for (const k of keys) total += weights[k];
  let r = random(st) * total;
  for (const k of keys) {
    r -= weights[k];
    if (r < 0) return k;
  }
  return keys[keys.length - 1]!;
}
