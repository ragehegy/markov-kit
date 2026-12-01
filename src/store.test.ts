import { describe, expect, it } from 'vitest';
import { initialState, reducer, selectEffective, selectPattern, selectRestIndex, isStale, toProject } from './store';
import { DEFAULT_PROJECT } from './defaults';
import { rowSum } from './engine/matrix';
import { generate } from './engine/sampler';

const s0 = initialState(DEFAULT_PROJECT);

describe('initialState', () => {
  it('opens with defaults and a generated sequence', () => {
    expect(s0.states.map((s) => s.name)).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
    expect(s0.sequence.length).toBe(64);
    expect(s0.sequence[0]).toBe(0);
    expect(s0.slice).toEqual({ start: 0, length: 16, wrap: false });
    expect(isStale(s0)).toBe(false);
  });
  it('sequence matches engine generate on the effective matrix', () => {
    expect(s0.sequence).toEqual(generate(selectEffective(s0), 0, 64, 1234));
  });
});

describe('states', () => {
  it('add state keeps NxN, unique name/id, rows sum 1, does not mutate', () => {
    const s1 = reducer(s0, { type: 'addState' });
    expect(s1.states.length).toBe(6);
    expect(new Set(s1.states.map((s) => s.id)).size).toBe(6);
    expect(new Set(s1.states.map((s) => s.name)).size).toBe(6);
    expect(s1.matrix.length).toBe(6);
    s1.matrix.forEach((r) => {
      expect(r.length).toBe(6);
      expect(rowSum(r)).toBeCloseTo(1, 12);
    });
    expect(s0.states.length).toBe(5);
  });
  it('caps at 16 states', () => {
    let s = s0;
    for (let i = 0; i < 20; i++) s = reducer(s, { type: 'addState' });
    expect(s.states.length).toBe(16);
  });
  it('remove keeps >= 2 states and fixes start state', () => {
    let s = reducer(s0, { type: 'removeState', index: 0 });
    expect(s.states.length).toBe(4);
    expect(s.params.startStateId).toBe(s.states[0].id);
    expect(s.sequence.every((i) => i < 4)).toBe(true);
    s = reducer(reducer(reducer(s, { type: 'removeState', index: 0 }), { type: 'removeState', index: 0 }), {
      type: 'removeState',
      index: 0,
    });
    expect(s.states.length).toBe(2);
  });
  it('rename rejects empty and duplicate names', () => {
    expect(reducer(s0, { type: 'renameState', index: 0, name: 'Snare' }).states[0].name).toBe('Kick');
    expect(reducer(s0, { type: 'renameState', index: 0, name: '  ' }).states[0].name).toBe('Kick');
    expect(reducer(s0, { type: 'renameState', index: 0, name: ' Bd ' }).states[0].name).toBe('Bd');
  });
  it('rename/recolor leave matrix and freshness alone', () => {
    const s = reducer(reducer(s0, { type: 'renameState', index: 0, name: 'Bd' }), {
      type: 'recolorState',
      index: 0,
      color: '#000000',
    });
    expect(s.matrix).toBe(s0.matrix);
    expect(isStale(s)).toBe(false);
  });
  it('setRest allows at most one rest, toggling off allowed', () => {
    const s = reducer(s0, { type: 'setRest', index: 1 });
    expect(s.states.filter((x) => x.isRest).map((x) => x.name)).toEqual(['Snare']);
    const off = reducer(s, { type: 'setRest', index: 1 });
    expect(selectRestIndex(off)).toBe(-1);
  });
});

describe('matrix edits', () => {
  it('setCell stores raw value without normalizing and marks stale', () => {
    const s = reducer(s0, { type: 'setCell', from: 0, to: 1, value: 2 });
    expect(s.matrix[0][1]).toBe(2);
    expect(s0.matrix[0][1]).toBe(0.2);
    expect(isStale(s)).toBe(true);
  });
  it('setCell ignores negative / non-finite', () => {
    expect(reducer(s0, { type: 'setCell', from: 0, to: 1, value: -1 })).toBe(s0);
    expect(reducer(s0, { type: 'setCell', from: 0, to: 1, value: NaN })).toBe(s0);
  });
  it('normalizeRow / normalizeAll', () => {
    const s = reducer(s0, { type: 'setCell', from: 0, to: 1, value: 2 });
    expect(rowSum(reducer(s, { type: 'normalizeRow', index: 0 }).matrix[0])).toBeCloseTo(1, 12);
    reducer(s, { type: 'normalizeAll' }).matrix.forEach((r) => expect(rowSum(r)).toBeCloseTo(1, 12));
  });
});

describe('params and generation', () => {
  it('clamps params', () => {
    expect(reducer(s0, { type: 'setParam', key: 'steps', value: 9999 }).params.steps).toBe(512);
    expect(reducer(s0, { type: 'setParam', key: 'steps', value: 0 }).params.steps).toBe(1);
    expect(reducer(s0, { type: 'setParam', key: 'density', value: 3 }).params.density).toBe(1);
    expect(reducer(s0, { type: 'setParam', key: 'seed', value: -1 }).params.seed).toBe(0xffffffff);
  });
  it('macros do not touch base matrix; back to 0 gives original effective', () => {
    const s = reducer(s0, { type: 'setParam', key: 'stickiness', value: 1 });
    expect(s.matrix).toBe(s0.matrix);
    const back = reducer(s, { type: 'setParam', key: 'stickiness', value: 0 });
    expect(selectEffective(back)).toEqual(selectEffective(s0));
    expect(isStale(back)).toBe(false);
  });
  it('regenerate is deterministic', () => {
    const a = reducer(reducer(s0, { type: 'setParam', key: 'seed', value: 77 }), { type: 'regenerate' });
    const b = reducer(reducer(s0, { type: 'setParam', key: 'seed', value: 77 }), { type: 'regenerate' });
    expect(a.sequence).toEqual(b.sequence);
    expect(isStale(a)).toBe(false);
  });
});

describe('slice', () => {
  it('re-slices without regenerating', () => {
    const s = reducer(s0, { type: 'setSlice', start: 7 });
    expect(s.sequence).toBe(s0.sequence);
    expect(selectPattern(s).steps).toEqual(s0.sequence.slice(7, 23));
  });
  it('clamps start when not wrapping, allows any start when wrapping', () => {
    expect(reducer(s0, { type: 'setSlice', start: 60 }).slice.start).toBe(48);
    expect(reducer(s0, { type: 'setSlice', start: 60, wrap: true }).slice.start).toBe(60);
    expect(selectPattern(reducer(s0, { type: 'setSlice', start: 60, wrap: true })).steps.length).toBe(16);
  });
  it('clamps length 1..steps', () => {
    expect(reducer(s0, { type: 'setSlice', length: 0 }).slice.length).toBe(1);
    expect(reducer(s0, { type: 'setSlice', length: 500 }).slice.length).toBe(64);
  });
});

describe('project', () => {
  it('toProject round-trips through loadProject', () => {
    const s = reducer(s0, { type: 'addState' });
    const loaded = reducer(s0, { type: 'loadProject', project: toProject(s) });
    expect(toProject(loaded)).toEqual(toProject(s));
    expect(loaded.sequence.length).toBe(64);
  });
});
