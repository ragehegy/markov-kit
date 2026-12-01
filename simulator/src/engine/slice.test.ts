import { describe, expect, it } from 'vitest';
import { slice } from './slice';

const seq = [0, 1, 2, 3, 4, 5, 6, 7];

describe('slice', () => {
  it('takes [start, start+length)', () => {
    expect(slice(seq, 2, 3, false)).toEqual({ start: 2, length: 3, steps: [2, 3, 4] });
  });
  it('wraps around the end', () => {
    expect(slice(seq, 6, 4, true).steps).toEqual([6, 7, 0, 1]);
  });
  it('without wrap truncates at the end', () => {
    expect(slice(seq, 6, 4, false).steps).toEqual([6, 7]);
  });
  it('wrap handles length longer than sequence', () => {
    expect(slice([0, 1], 1, 5, true).steps).toEqual([1, 0, 1, 0, 1]);
  });
  it('empty sequence gives empty steps', () => {
    expect(slice([], 0, 16, true).steps).toEqual([]);
  });
  it('does not mutate input', () => {
    const s = [...seq];
    slice(s, 0, 4, true);
    expect(s).toEqual(seq);
  });
});
