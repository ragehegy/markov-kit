import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher, serializeAmxd, withFile, withPatcher } from '../../scripts/amxd.mjs';

const DEVICE = readFileSync(new URL('../Markov Kit.amxd', import.meta.url));

describe('amxd read/write', () => {
  it('parses the frozen device: patcher JSON plus embedded markov.js', () => {
    const model = parseAmxd(DEVICE);
    expect(model.frozen).toBe(true);
    expect(model.files.map((f: { name: string }) => f.name)).toContain('markov.js');
    expect(readPatcher(model).patcher.boxes.length).toBeGreaterThan(100);
  });

  it('round-trips byte for byte', () => {
    expect(serializeAmxd(parseAmxd(DEVICE)).equals(DEVICE)).toBe(true);
  });

  it('rewrites offsets and sizes when a file grows', () => {
    const model = parseAmxd(DEVICE);
    const js = Buffer.from('// replaced\n'.repeat(500));
    const out = parseAmxd(serializeAmxd(withFile(model, 'markov.js', js)));
    expect(out.files.find((f: { name: string }) => f.name === 'markov.js').data.equals(js)).toBe(true);
    expect(readPatcher(out)).toEqual(readPatcher(model));
  });

  it('writes a patcher that reads back identically', () => {
    const model = parseAmxd(DEVICE);
    const patcher = readPatcher(model);
    expect(readPatcher(parseAmxd(serializeAmxd(withPatcher(model, patcher))))).toEqual(patcher);
  });
});
