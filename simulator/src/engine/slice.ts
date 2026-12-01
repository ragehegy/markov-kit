import type { Pattern } from './types';

/**
 * sequence[start .. start+length). With wrap, reads around the end so a slice
 * can start anywhere; without wrap, truncates at the end.
 */
export function slice(sequence: readonly number[], start: number, length: number, wrap: boolean): Pattern {
  const n = sequence.length;
  if (n === 0 || length <= 0) return { start, length, steps: [] };
  const s = ((start % n) + n) % n;
  const steps = wrap
    ? Array.from({ length }, (_, i) => sequence[(s + i) % n])
    : sequence.slice(s, s + length);
  return { start: s, length, steps };
}
