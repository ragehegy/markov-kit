import { describe, expect, it } from 'vitest';
import { generate, sampleIndex } from './sampler';
import { stationary } from './matrix';
import { DEFAULT_MATRIX } from '../defaults';

describe('sampleIndex', () => {
  it('walks the CDF', () => {
    expect(sampleIndex([0.2, 0.3, 0.5], 0)).toBe(0);
    expect(sampleIndex([0.2, 0.3, 0.5], 0.19)).toBe(0);
    expect(sampleIndex([0.2, 0.3, 0.5], 0.2)).toBe(1);
    expect(sampleIndex([0.2, 0.3, 0.5], 0.99)).toBe(2);
  });
  it('normalizes un-normalized rows on read', () => {
    expect(sampleIndex([2, 2], 0.6)).toBe(1);
  });
  it('never picks a zero-weight entry, even at r close to 1', () => {
    expect(sampleIndex([0.5, 0.5, 0], 0.9999999999)).toBe(1);
  });
  it('all-zero row samples uniform', () => {
    expect(sampleIndex([0, 0, 0, 0], 0.6)).toBe(2);
  });
});

describe('generate', () => {
  it('is reproducible by seed', () => {
    expect(generate(DEFAULT_MATRIX, 0, 64, 1234)).toEqual(generate(DEFAULT_MATRIX, 0, 64, 1234));
  });
  it('different seeds give different sequences', () => {
    expect(generate(DEFAULT_MATRIX, 0, 64, 1)).not.toEqual(generate(DEFAULT_MATRIX, 0, 64, 2));
  });
  it('step 0 is the start state and length = steps', () => {
    const seq = generate(DEFAULT_MATRIX, 3, 64, 99);
    expect(seq.length).toBe(64);
    expect(seq[0]).toBe(3);
  });
  it('never takes a zero-probability transition', () => {
    const m = [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ];
    const seq = generate(m, 0, 30, 5);
    seq.forEach((s, i) => expect(s).toBe(i % 3));
  });
  it('frequencies over 100k steps are within 1% of stationary', () => {
    const n = 100_000;
    const seq = generate(DEFAULT_MATRIX, 0, n, 1234);
    const counts = new Array(DEFAULT_MATRIX.length).fill(0);
    seq.forEach((s) => counts[s]++);
    const pi = stationary(DEFAULT_MATRIX);
    counts.forEach((c, i) => expect(Math.abs(c / n - pi[i])).toBeLessThan(0.01));
  });
  it('steps 0 gives empty sequence', () => {
    expect(generate(DEFAULT_MATRIX, 0, 0, 1)).toEqual([]);
  });
});
