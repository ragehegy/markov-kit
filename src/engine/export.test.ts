import { describe, expect, it } from 'vitest';
import { toJSON, toLanes } from './export';

const names = ['Kick', 'Snare', 'Hats', 'Perc', 'Rest'];
const states = names.map((name) => ({ name, isRest: name === 'Rest' }));
const pattern = { start: 7, length: 6, steps: [0, 2, 4, 1, 2, 0] };

describe('toLanes', () => {
  it('one lane per non-rest state, 1 where it plays', () => {
    expect(toLanes(pattern, states)).toEqual({
      Kick: [1, 0, 0, 0, 0, 1],
      Snare: [0, 0, 0, 1, 0, 0],
      Hats: [0, 1, 0, 0, 1, 0],
      Perc: [0, 0, 0, 0, 0, 0],
    });
  });
});

describe('toJSON', () => {
  it('matches the spec output shape', () => {
    const out = toJSON(pattern, states, 1234);
    expect(Object.keys(out)).toEqual(['version', 'seed', 'start', 'length', 'states', 'sequence', 'lanes']);
    expect(out).toEqual({
      version: 1,
      seed: 1234,
      start: 7,
      length: 6,
      states: names,
      sequence: ['Kick', 'Hats', 'Rest', 'Snare', 'Hats', 'Kick'],
      lanes: toLanes(pattern, states),
    });
  });
  it('length reflects actual steps (truncated slice)', () => {
    expect(toJSON({ start: 0, length: 16, steps: [0, 1] }, states, 1).length).toBe(2);
  });
  it('serializes to plain JSON', () => {
    const out = toJSON(pattern, states, 1234);
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
  });
});
