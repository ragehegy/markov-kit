import { mulberry32 } from './prng';
import { normalizeRow } from './matrix';
import type { Matrix } from './types';

/**
 * CDF walk. Row is normalized on read, so un-normalized rows mid-edit never
 * crash. `r` in [0, 1). Float round-off falls back to the last non-zero entry.
 */
export function sampleIndex(row: readonly number[], r: number): number {
  const p = normalizeRow(row);
  let acc = 0;
  let lastNonZero = 0;
  for (let j = 0; j < p.length; j++) {
    if (p[j] <= 0) continue;
    lastNonZero = j;
    acc += p[j];
    if (r < acc) return j;
  }
  return lastNonZero;
}

/**
 * Generate `steps` state indices.
 * Convention (spec §3 "pick one"): step 0 IS the start state; each later step
 * is sampled from the previous step's row. Same inputs, same output, always.
 *
 * FUTURE (v2, not built): polyphony (several hits per step) and velocity /
 * per-hit probability would extend each step from a single index to
 * { index, velocity } or a set of indices. Keep the 1st-order mono walk here.
 */
export function generate(m: Matrix, startIndex: number, steps: number, seed: number): number[] {
  const rand = mulberry32(seed);
  const out: number[] = [];
  let cur = startIndex;
  for (let i = 0; i < steps; i++) {
    if (i > 0) cur = sampleIndex(m[cur], rand());
    out.push(cur);
  }
  return out;
}
