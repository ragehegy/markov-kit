// Compatibility guards: the device only uses objects verified on the minimum Max version,
// carries no machine-specific paths, and the user-facing compatibility table matches
// compat/matrix.json. Policy: docs/build/COMPATIBILITY_PLAN.md.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { compareVersions, renderCompat, validateMatrix } from '../../scripts/compat-docs.mjs';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const matrix = JSON.parse(read('compat/matrix.json'));
const allowlist = JSON.parse(read('compat/max-objects.json')).objects as Record<string, string>;
const deviceBytes = readFileSync(new URL('device/Seed Runner.amxd', root));
const patcher = readPatcher(parseAmxd(deviceBytes)).patcher;

function objectsInDevice(): string[] {
  const names = new Set<string>();
  for (const { box } of patcher.boxes) {
    names.add(box.maxclass === 'newobj' ? String(box.text || '').split(' ')[0] : box.maxclass);
  }
  return [...names].sort();
}

describe('Max objects', () => {
  it('every object in the device is on the allowlist', () => {
    const unknown = objectsInDevice().filter((name) => !(name in allowlist));
    expect(unknown, 'add new objects to compat/max-objects.json once checked on the minimum Max').toEqual([]);
  });

  it('every allowlisted object was verified on a Max no newer than the minimum', () => {
    const tooNew = Object.entries(allowlist).filter(([, v]) => compareVersions(v, matrix.minimum.max) > 0);
    expect(tooNew).toEqual([]);
  });

  it('the device is saved by the minimum Max version', () => {
    const { major, minor, revision } = patcher.appversion;
    expect(`${major}.${minor}.${revision}`).toBe(matrix.minimum.max);
  });

  it('has no machine-specific paths', () => {
    const text = JSON.stringify(patcher);
    expect(text).not.toMatch(/\/Users\/|\/home\/|[A-Za-z]:\\\\/);
  });
});

describe('compatibility matrix', () => {
  it('is valid', () => {
    expect(validateMatrix(matrix)).toEqual([]);
  });

  it('flags a bad matrix', () => {
    const bad = { ...matrix, configs: [{ id: 'X', tier: 7, os: 'x', live: 'x', max: 'x', results: [{ version: '1', date: 'd', status: 'meh' }] }] };
    expect(validateMatrix(bad).length).toBeGreaterThanOrEqual(2);
  });

  it('compares versions numerically', () => {
    expect(compareVersions('8.1.11', '8.1.3')).toBeGreaterThan(0);
    expect(compareVersions('8.1', '8.1.0')).toBe(0);
    expect(compareVersions('8.2.0', '9')).toBeLessThan(0);
  });

  it('docs/user/COMPATIBILITY.md is generated from it (run npm run compat:docs)', () => {
    expect(read('docs/user/COMPATIBILITY.md')).toBe(renderCompat(matrix));
  });

  it('the table shows the minimum, the editions and each config with its latest result', () => {
    const md = renderCompat(matrix);
    expect(md).toContain('Live 11.0');
    expect(md).toContain('Live Standard without Max for Live');
    for (const c of matrix.configs) expect(md).toContain(c.os);
    expect(md).toMatch(/Not tested yet/);
  });
});
