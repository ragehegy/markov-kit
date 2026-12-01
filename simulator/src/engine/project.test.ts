import { describe, expect, it } from 'vitest';
import { validateProject } from './project';
import { DEFAULT_PROJECT } from '../defaults';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('validateProject', () => {
  it('accepts the default project', () => {
    const r = validateProject(clone(DEFAULT_PROJECT));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.project).toEqual(DEFAULT_PROJECT);
  });

  it('accepts a JSON string', () => {
    expect(validateProject(JSON.stringify(DEFAULT_PROJECT)).ok).toBe(true);
  });

  const bad: [string, (p: any) => unknown, RegExp][] = [
    ['invalid JSON', () => '{nope', /not valid JSON/i],
    ['non-object', () => 42, /object/i],
    ['missing states', (p) => ({ ...p, states: undefined }), /states/i],
    ['too few states', (p) => ({ ...p, states: p.states.slice(0, 1), matrix: [[1]] }), /2.*16/],
    ['non-square matrix', (p) => ({ ...p, matrix: p.matrix.slice(0, 4) }), /5x5|NxN|rows/i],
    ['short row', (p) => ({ ...p, matrix: p.matrix.map((r: number[], i: number) => (i === 2 ? r.slice(1) : r)) }), /row 3/i],
    ['negative cell', (p) => ({ ...p, matrix: p.matrix.map((r: number[]) => r.map(() => -1)) }), /non-negative/i],
    ['NaN cell', (p) => ({ ...p, matrix: p.matrix.map((r: number[]) => r.map(() => 'x')) }), /finite/i],
    ['two rests', (p) => ({ ...p, states: p.states.map((s: any) => ({ ...s, isRest: true })) }), /one rest/i],
    ['duplicate names', (p) => ({ ...p, states: p.states.map((s: any) => ({ ...s, name: 'A' })) }), /unique/i],
    ['duplicate ids', (p) => ({ ...p, states: p.states.map((s: any) => ({ ...s, id: 'x' })) }), /unique/i],
    ['bad steps', (p) => ({ ...p, params: { ...p.params, steps: 9999 } }), /steps/i],
    ['bad start id', (p) => ({ ...p, params: { ...p.params, startStateId: 'zzz' } }), /startStateId/i],
    ['density out of range', (p) => ({ ...p, params: { ...p.params, density: 2 } }), /density/i],
    ['seed not uint32', (p) => ({ ...p, params: { ...p.params, seed: -1 } }), /seed/i],
  ];

  it.each(bad)('rejects %s with a clear message', (_label, mutate, pattern) => {
    const r = validateProject(mutate(clone(DEFAULT_PROJECT)));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(pattern);
  });
});
