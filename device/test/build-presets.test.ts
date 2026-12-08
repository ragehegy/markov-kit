import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { blobHex, checkPreset, parameterDefs, presetXml, readPresets } from '../../scripts/build-presets.mjs';
// @ts-expect-error plain ESM script without types
import { shouldInstall } from '../../scripts/build-device.mjs';

const device = readFileSync(new URL('../Seed Runner.amxd', import.meta.url));
const defs = parameterDefs(device);
const [dnb] = readPresets();

describe('build-presets', () => {
  it('lists the automatable parameters in the order Live stores them', () => {
    const names = defs.map((d: { name: string }) => d.name);
    expect(names).toEqual([...names].sort());
    expect(names).toContain('Clip');
    expect(names).toContain('Write');
    expect(names).not.toContain('markovdata');
    expect(names).not.toContain('Page');
    expect(defs.find((d: { name: string }) => d.name === 'Roll 2')).toMatchObject({ type: 0, min: 0, max: 100 });
  });

  it('writes the DnB groove values with rolls in percent', () => {
    const xml = presetXml(dnb, defs, '/x/Seed Runner.amxd', 1);
    const manual = (name: string) => new RegExp(`<Name Value="${name}" />[\\s\\S]*?<Manual Value="([^"]+)"`).exec(xml)?.[1];
    expect(manual('Roll 2')).toBe('40');
    expect(manual('Roll 3')).toBe('20');
    expect(manual('Steps')).toBe('32');
    expect(manual('Clip')).toBe('0');
    expect(xml).toContain('<RelativePath Value="Presets/MIDI Effects/Max MIDI Effect/Seed Runner.amxd" />');
    expect(xml.match(/<Index Value=/g)).toHaveLength(defs.length);
  });

  it('stores the drums and the v0.2.0 tail in the hidden data', () => {
    const hex = blobHex(dnb).replace(/\s/g, '');
    const text = Buffer.from(hex, 'hex').toString('utf8');
    expect(text).toContain('"markovdata" : [ 1, 5, "Kick", 36');
    expect(text).toContain('"Hats", 0, 2, 2, 1, 0, 0 ]'); // not mapped yet: it maps to the kit it lands on
    expect(text.endsWith('\u0000')).toBe(true);
  });

  it('refuses unknown parameters and out-of-range values', () => {
    expect(() => checkPreset({ ...dnb, parameters: { Nope: 1 } }, defs)).toThrow(/no parameter "Nope"/);
    expect(() => checkPreset({ ...dnb, parameters: { 'Roll 2': 400 } }, defs)).toThrow(/outside/);
    expect(() => checkPreset({ ...dnb, markovdata: [] }, defs)).toThrow(/markovdata/);
  });

  it('installs after every build, except on CI or when asked not to', () => {
    expect(shouldInstall([], {}, true)).toBe(true);
    expect(shouldInstall([], {}, false)).toBe(false);
    expect(shouldInstall([], { CI: 'true' }, true)).toBe(false);
    expect(shouldInstall(['--only-build'], {}, true)).toBe(false);
  });
});
