export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic Mulberry32 PRNG so ecological presets and simulations
 * are reproducible across sessions and shared URLs.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseNumberParam(
  search: URLSearchParams,
  key: string,
  min: number,
  max: number,
): number | undefined {
  const raw = search.get(key);
  if (raw === null) return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return undefined;
  return clamp(parsed, min, max);
}

export function parseBooleanParam(
  search: URLSearchParams,
  key: string,
): boolean | undefined {
  const raw = search.get(key);
  if (raw === '1' || raw === 'true') return true;
  if (raw === '0' || raw === 'false') return false;
  return undefined;
}

export function parseEnumParam<T extends string>(
  search: URLSearchParams,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const raw = search.get(key);
  if (raw === null) return undefined;
  return allowed.includes(raw as T) ? (raw as T) : undefined;
}
