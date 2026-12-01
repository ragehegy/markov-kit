import { describe, expect, it } from 'vitest';
import {
  addState,
  applyDensity,
  applyStickiness,
  effectiveMatrix,
  normalizeMatrix,
  normalizeRow,
  removeState,
  rowSum,
  stationary,
} from './matrix';
import { DEFAULT_MATRIX } from '../defaults';

const expectRowsSumToOne = (m: number[][]) =>
  m.forEach((row) => expect(rowSum(row)).toBeCloseTo(1, 12));

const expectSquare = (m: number[][], n: number) => {
  expect(m.length).toBe(n);
  m.forEach((row) => expect(row.length).toBe(n));
};

const expectMatrixClose = (a: number[][], b: number[][]) =>
  a.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], 12)));

describe('normalizeRow', () => {
  it('scales a row to sum 1 keeping ratios', () => {
    expect(normalizeRow([1, 3])).toEqual([0.25, 0.75]);
  });
  it('turns an all-zero row into uniform', () => {
    expect(normalizeRow([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
  it('does not mutate input', () => {
    const row = [2, 2];
    normalizeRow(row);
    expect(row).toEqual([2, 2]);
  });
});

describe('addState', () => {
  it('keeps NxN and every row sums to 1', () => {
    const m = addState(DEFAULT_MATRIX);
    expectSquare(m, 6);
    expectRowsSumToOne(m);
  });
  it('new row is uniform 1/N', () => {
    const m = addState(DEFAULT_MATRIX);
    m[5].forEach((v) => expect(v).toBeCloseTo(1 / 6, 12));
  });
  it('old rows keep their ratios', () => {
    const m = addState(DEFAULT_MATRIX);
    expect(m[0][1] / m[0][2]).toBeCloseTo(DEFAULT_MATRIX[0][1] / DEFAULT_MATRIX[0][2], 12);
  });
  it('does not mutate input', () => {
    const copy = DEFAULT_MATRIX.map((r) => [...r]);
    addState(DEFAULT_MATRIX);
    expect(DEFAULT_MATRIX).toEqual(copy);
  });
});

describe('removeState', () => {
  it('drops row and column, keeps NxN, rows sum to 1', () => {
    const m = removeState(DEFAULT_MATRIX, 2);
    expectSquare(m, 4);
    expectRowsSumToOne(m);
  });
  it('row that becomes all zeros is set uniform', () => {
    const m = removeState(
      [
        [0, 1, 0],
        [0.5, 0, 0.5],
        [0.2, 0.3, 0.5],
      ],
      1,
    );
    expect(m[0]).toEqual([0.5, 0.5]);
  });
  it('add then remove the new state restores the normalized original', () => {
    const m = removeState(addState(DEFAULT_MATRIX), 5);
    expectMatrixClose(m, normalizeMatrix(DEFAULT_MATRIX));
  });
});

describe('applyStickiness', () => {
  it('0 is identity on the normalized matrix', () => {
    expectMatrixClose(applyStickiness(DEFAULT_MATRIX, 0), normalizeMatrix(DEFAULT_MATRIX));
  });
  it('+1 raises self weight, -1 lowers it', () => {
    const up = applyStickiness(DEFAULT_MATRIX, 1);
    const down = applyStickiness(DEFAULT_MATRIX, -1);
    DEFAULT_MATRIX.forEach((row, i) => {
      expect(up[i][i]).toBeGreaterThan(row[i]);
      expect(down[i][i]).toBeLessThan(row[i]);
    });
    expectRowsSumToOne(up);
    expectRowsSumToOne(down);
  });
  it('keeps ratios of non-self entries', () => {
    const up = applyStickiness(DEFAULT_MATRIX, 0.7);
    expect(up[0][1] / up[0][2]).toBeCloseTo(DEFAULT_MATRIX[0][1] / DEFAULT_MATRIX[0][2], 12);
  });
  it('self weight multiplier is 2^(3s) before renormalize', () => {
    const m = applyStickiness([[0.5, 0.5], [0.5, 0.5]], 1);
    // self 0.5*8 = 4, other 0.5 -> 4/4.5
    expect(m[0][0]).toBeCloseTo(4 / 4.5, 12);
  });
  it('is reversible: base matrix is never overwritten', () => {
    const copy = DEFAULT_MATRIX.map((r) => [...r]);
    applyStickiness(DEFAULT_MATRIX, 1);
    expect(DEFAULT_MATRIX).toEqual(copy);
  });
});

describe('applyDensity', () => {
  const REST = 4;
  it('0 is identity on the normalized matrix', () => {
    expectMatrixClose(applyDensity(DEFAULT_MATRIX, 0, REST), normalizeMatrix(DEFAULT_MATRIX));
  });
  it('+1 lowers rest weight, -1 raises it', () => {
    const busy = applyDensity(DEFAULT_MATRIX, 1, REST);
    const sparse = applyDensity(DEFAULT_MATRIX, -1, REST);
    DEFAULT_MATRIX.forEach((row, i) => {
      expect(busy[i][REST]).toBeLessThan(row[REST]);
      expect(sparse[i][REST]).toBeGreaterThan(row[REST]);
    });
    expectRowsSumToOne(busy);
    expectRowsSumToOne(sparse);
  });
  it('rest multiplier is 2^(-3d) before renormalize', () => {
    const m = applyDensity([[0.5, 0.5], [0.5, 0.5]], -1, 1);
    expect(m[0][1]).toBeCloseTo(4 / 4.5, 12);
  });
  it('no rest state: identity', () => {
    expectMatrixClose(applyDensity(DEFAULT_MATRIX, 1, -1), normalizeMatrix(DEFAULT_MATRIX));
  });
  it('does not mutate input', () => {
    const copy = DEFAULT_MATRIX.map((r) => [...r]);
    applyDensity(DEFAULT_MATRIX, 1, REST);
    expect(DEFAULT_MATRIX).toEqual(copy);
  });
});

describe('effectiveMatrix', () => {
  it('neutral macros give normalized base', () => {
    expectMatrixClose(
      effectiveMatrix(DEFAULT_MATRIX, { density: 0, stickiness: 0, restIndex: 4 }),
      normalizeMatrix(DEFAULT_MATRIX),
    );
  });
});

describe('stationary', () => {
  it('sums to 1 on the default matrix', () => {
    const pi = stationary(DEFAULT_MATRIX);
    expect(pi.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    pi.forEach((p) => expect(p).toBeGreaterThan(0));
  });
  it('is a fixed point: pi P = pi', () => {
    const P = normalizeMatrix(DEFAULT_MATRIX);
    const pi = stationary(P);
    const next = P[0].map((_, j) => pi.reduce((acc, p, i) => acc + p * P[i][j], 0));
    next.forEach((v, j) => expect(v).toBeCloseTo(pi[j], 8));
  });
  it('converges on a periodic chain (pure alternation)', () => {
    const pi = stationary([
      [0, 1],
      [1, 0],
    ]);
    expect(pi[0]).toBeCloseTo(0.5, 6);
    expect(pi[1]).toBeCloseTo(0.5, 6);
  });
});
