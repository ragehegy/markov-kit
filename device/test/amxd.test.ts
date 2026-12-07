import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher, serializeAmxd, withFile, withPatcher } from '../../scripts/amxd.mjs';

const DEVICE = readFileSync(new URL('../Seed Runner.amxd', import.meta.url));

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

describe('adding embedded files', () => {
  it('adds a new text file with a padded name and reads it back', async () => {
    const { withTextFile } = await import('../../scripts/amxd.mjs');
    const model = parseAmxd(DEVICE);
    const js = Buffer.from('// a jsui script\n');
    const out = parseAmxd(serializeAmxd(withTextFile(model, 'pattern_view.js', js)));
    const file = out.files.find((f: { name: string }) => f.name === 'pattern_view.js');
    expect(file.type).toBe('TEXT');
    expect(file.data.equals(js)).toBe(true);
    expect(readPatcher(out)).toEqual(readPatcher(model));
    // adding it again replaces instead of duplicating
    const twice = parseAmxd(serializeAmxd(withTextFile(out, 'pattern_view.js', Buffer.from('// v2\n'))));
    expect(twice.files.filter((f: { name: string }) => f.name === 'pattern_view.js')).toHaveLength(1);
  });
});
