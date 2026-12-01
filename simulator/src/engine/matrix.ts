import type { Matrix } from './types';

/** Macro exponent range: a macro at ±1 scales a weight by 2^±3 = 8x. */
const MACRO_OCTAVES = 3;
const STATIONARY_TOL = 1e-9;
const STATIONARY_MAX_ITER = 1000;

export const rowSum = (row: readonly number[]): number => row.reduce((a, b) => a + b, 0);

/** Scale row to sum 1, keeping ratios. Sum <= 0 or non-finite gives uniform. */
export function normalizeRow(row: readonly number[]): number[] {
  const sum = rowSum(row);
  if (!(sum > 0) || !Number.isFinite(sum)) return row.map(() => 1 / row.length);
  return row.map((v) => v / sum);
}

export const normalizeMatrix = (m: Matrix): number[][] => m.map(normalizeRow);

/** Append a state. New row uniform 1/N; new column 1/N in old rows, then renormalized. */
export function addState(m: Matrix): number[][] {
  const n = m.length + 1;
  const u = 1 / n;
  const oldRows = m.map((row) => normalizeRow([...normalizeRow(row), u]));
  return [...oldRows, new Array<number>(n).fill(u)];
}

/** Drop row k and column k, renormalize rows (all-zero rows become uniform). */
export function removeState(m: Matrix, k: number): number[][] {
  return m
    .filter((_, i) => i !== k)
    .map((row) => normalizeRow(row.filter((_, j) => j !== k)));
}

/** Multiply one column entry per row by `factor`, renormalize. */
function scaleColumn(m: Matrix, col: (i: number) => number, factor: number): number[][] {
  return m.map((row, i) => {
    const target = col(i);
    return normalizeRow(normalizeRow(row).map((v, j) => (j === target ? v * factor : v)));
  });
}

/** Stickiness s in [-1, 1]: self weight * 2^(3s), others keep ratios. */
export const applyStickiness = (m: Matrix, s: number): number[][] =>
  scaleColumn(m, (i) => i, 2 ** (s * MACRO_OCTAVES));

/** Density d in [-1, 1]: rest column * 2^(-3d). restIndex < 0 means no rest: identity. */
export function applyDensity(m: Matrix, d: number, restIndex: number): number[][] {
  if (restIndex < 0 || restIndex >= m.length) return normalizeMatrix(m);
  return scaleColumn(m, () => restIndex, 2 ** (-d * MACRO_OCTAVES));
}

export type Macros = { density: number; stickiness: number; restIndex: number };

/** base -> stickiness -> density. Base is never modified. */
export const effectiveMatrix = (base: Matrix, { density, stickiness, restIndex }: Macros): number[][] =>
  applyDensity(applyStickiness(base, stickiness), density, restIndex);

function step(pi: readonly number[], P: Matrix, lazy: boolean): number[] {
  const next = pi.map(() => 0);
  pi.forEach((p, i) => P[i].forEach((v, j) => (next[j] += p * v)));
  return lazy ? next.map((v, j) => (v + pi[j]) / 2) : next;
}

function iterate(P: Matrix, lazy: boolean): { pi: number[]; converged: boolean } {
  let pi = P.map(() => 1 / P.length);
  for (let it = 0; it < STATIONARY_MAX_ITER; it++) {
    const next = step(pi, P, lazy);
    const delta = next.reduce((acc, v, j) => acc + Math.abs(v - pi[j]), 0);
    pi = next;
    if (delta < STATIONARY_TOL) return { pi, converged: true };
  }
  return { pi, converged: false };
}

/**
 * Stationary distribution by power iteration pi <- pi P from uniform
 * (L1 delta < 1e-9 or 1000 iterations), per spec.
 * Deviation: periodic chains (e.g. strict alternation) never converge with
 * plain iteration, so on non-convergence we retry with the lazy chain
 * (P + I) / 2, which has the same stationary distribution and always converges.
 */
export function stationary(m: Matrix): number[] {
  if (m.length === 0) return [];
  const P = normalizeMatrix(m);
  const plain = iterate(P, false);
  const pi = plain.converged ? plain.pi : iterate(P, true).pi;
  return normalizeRow(pi);
}
