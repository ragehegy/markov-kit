import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { blobHex, checkPreset, parameterDefs, presetXml, readPresets } from '../../scripts/build-presets.mjs';
// @ts-expect-error plain ESM script without types
import { shouldInstall } from '../../scripts/build-device.mjs';
import { loadMaxJs } from './loadMaxJs';

const device = readFileSync(new URL('../Seed Runner.amxd', import.meta.url));
const defs = parameterDefs(device);
const presets = readPresets();
const dnb = presets.find((p: { name: string }) => p.name === 'DnB groove');

describe('build-presets', () => {
  it('lists the automatable parameters in the order Live stores them', () => {
    const names = defs.map((d: { name: string }) => d.name);
    expect(names).toEqual([...names].sort());
    expect(names.every(Boolean)).toBe(true); // the note boxes on the Map tab are no parameters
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

type Preset = { name: string; parameters: Record<string, number>; markovdata: unknown[] };

/** Plays a preset's saved data through the engine the way the device does. */
function patternOf(preset: Preset, seed = preset.parameters.Seed) {
  const { api } = loadMaxJs();
  const data = api.deserialize(preset.markovdata);
  const p = preset.parameters;
  const rest = data.states.findIndex((s: { isRest: boolean }) => s.isRest);
  const m = api.effectiveMatrix(data.matrix, p.Density ?? 0, p.Stickiness ?? 0, rest);
  const seq: number[] = api.generateSequence(m, (p.Start ?? 1) - 1, p.Steps, seed, api.resolveRules(data.rules, data.states));
  return { data, names: seq.map((i) => data.states[i].name) };
}

/** 1-based steps where `note` must play: the groove that names each preset. */
const BACKBONE: Record<string, Record<string, number[]>> = {
  House: { Kick: [1, 5, 9, 13, 17, 21, 25, 29], OpenHat: [3, 7, 11, 15, 19, 23, 27, 31] },
  Trap: { Kick: [1, 11, 17, 28], Snare: [9, 25] },
  'Jungle break': { Kick: [1, 3, 11, 12, 17], Snare: [5, 14, 21] },
  'Lo-fi beat': { Kick: [1, 17], Snare: [5, 13, 21, 29] },
  Breakbeat: { Kick: [1, 11, 17], Snare: [5, 13, 21, 29] },
  'Half-time': { Kick: [1, 17], Snare: [9, 25] },
};

describe('groove presets', () => {
  it('ships every groove, each named after its file', () => {
    expect(presets.map((p: Preset) => p.name).sort()).toEqual(
      ['Breakbeat', 'DnB groove', 'Half-time', 'House', 'Jungle break', 'Lo-fi beat', 'Trap'],
    );
  });

  it.each(Object.keys(BACKBONE))('%s passes the device checks and keeps every rule', (name) => {
    const preset = presets.find((p: Preset) => p.name === name);
    expect(() => checkPreset(preset, defs)).not.toThrow();
    const { data } = patternOf(preset);
    expect(data.ok).toBe(true);
    expect(data.states).toHaveLength(preset.parameters.States);
    const n = preset.parameters.States;
    expect(data.rules).toHaveLength(preset.markovdata[2 + 3 * n + n * n]); // none dropped as invalid
    expect(data.notesMapped).toBe(false); // maps by name to the kit it lands on
  });

  it.each(Object.keys(BACKBONE))('%s plays its groove on the saved seed', (name) => {
    const { names } = patternOf(presets.find((p: Preset) => p.name === name));
    for (const [note, steps] of Object.entries(BACKBONE[name])) {
      for (const step of steps) expect(`${note} at ${step}: ${names[step - 1]}`).toBe(`${note} at ${step}: ${note}`);
    }
  });

  it.each(Object.keys(BACKBONE))('%s keeps its x16 steps and never plays its x0 steps on any seed', (name) => {
    const preset = presets.find((p: Preset) => p.name === name);
    const { data } = patternOf(preset);
    const rules = data.rules as { state: string; type: string; multiplier: number; steps: number[] }[];
    for (let seed = 1; seed <= 40; seed += 1) {
      const { names } = patternOf(preset, seed * 7919);
      for (const rule of rules) {
        expect(rule.type).toBe('list');
        for (const t of rule.steps) {
          if (rule.multiplier === 16) expect(`${rule.state} at ${t + 1}: ${names[t]}`).toBe(`${rule.state} at ${t + 1}: ${rule.state}`);
          if (rule.multiplier === 0) expect(`${rule.state} at ${t + 1}`).not.toBe(`${names[t]} at ${t + 1}`);
        }
      }
    }
  });

  it('saves chance rows that add up to 1, like the Chance tab writes them', () => {
    for (const preset of presets as Preset[]) {
      const { data } = patternOf(preset);
      for (const row of data.matrix as number[][]) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
    }
  });

  it('finds the right pads for every note the presets use', () => {
    const { api } = loadMaxJs();
    const pads = ['Kick', 'Snare', 'Clap', 'Closed Hat', 'Open Hat', 'Ride', 'Rim'].map((name, i) => ({ name, note: 36 + i }));
    const want: Record<string, string> = { Kick: 'Kick', Snare: 'Snare', Clap: 'Clap', Hats: 'Closed Hat', OpenHat: 'Open Hat', Ride: 'Ride', Perc: 'Rim' };
    for (const preset of presets as Preset[]) {
      const { data } = patternOf(preset);
      const mapped = api.mapNotesToPads(data.states, pads, 'change');
      mapped.forEach((s: { name: string; note: number; isRest: boolean }) => {
        if (s.isRest || !(s.name in want)) return;
        expect(`${preset.name} ${s.name}: ${pads.find((p) => p.note === s.note)?.name}`).toBe(`${preset.name} ${s.name}: ${want[s.name]}`);
      });
    }
  });

  it.each(Object.keys(BACKBONE))('%s keeps every rule on its note after a note is renamed', (name) => {
    const preset = presets.find((p: Preset) => p.name === name);
    const { g, api } = loadMaxJs();
    g.loaded();
    g.inlet = 1; // the saved data comes back from [pattr] on the second inlet
    g.list(...preset.markovdata);
    g.inlet = 0;
    const before = api.getDev().rules.length;
    expect(before).toBe(preset.markovdata[2 + 3 * 5 + 25]);
    g.statename(0, 'Boom'); // Kick
    const dev = api.getDev();
    expect(dev.rules).toHaveLength(before);
    expect(dev.rules.some((r: { state: string }) => r.state === 'Kick')).toBe(false);
    expect(dev.rules.filter((r: { state: string }) => r.state === 'Boom').length).toBeGreaterThan(0);
  });

  it.each(Object.keys(BACKBONE))('%s follows the chance table, not a coin toss, where a removed note owned the step', (name) => {
    const preset = presets.find((p: Preset) => p.name === name);
    const { api } = loadMaxJs();
    const data = api.deserialize(preset.markovdata);
    // Without Kick, its forced steps have every other note at x0: the step ignores the rules.
    const states = data.states.slice(1);
    const matrix = data.matrix.slice(1).map((row: number[]) => row.slice(1));
    const rules = data.rules.filter((r: { state: string }) => r.state !== 'Kick');
    const kickStep = data.rules.find((r: { state: string; multiplier: number }) => r.state === 'Kick' && r.multiplier === 16).steps[0];
    const row = api.effectiveMatrix(matrix, 0, 0, states.length - 1)[0];
    expect(api.applyStepRules(row, api.resolveRules(rules, states), kickStep)).toEqual(row);
  });

  it('presets and the README agree that the grooves are made for 32 steps', () => {
    for (const preset of presets as Preset[]) expect(preset.parameters.Steps).toBe(32);
    expect(readFileSync(new URL('../presets/README.md', import.meta.url), 'utf8')).toMatch(/made for 32 steps/);
  });

  it('a "never" note stays silent even where the chance table gives it the only weight', () => {
    const { api } = loadMaxJs();
    const states = [{ name: 'Kick', note: 36, isRest: false }, { name: 'Snare', note: 38, isRest: false }, { name: 'Hats', note: 42, isRest: false }];
    const never = api.resolveRules([{ state: 'Snare', type: 'list', steps: [3], multiplier: 0 }], states);
    expect(api.applyStepRules([0, 1, 0], never, 3)).toEqual([0.5, 0, 0.5]); // the other notes share it
    const all = api.resolveRules(['Kick', 'Snare', 'Hats'].map((n) => ({ state: n, type: 'list', steps: [3], multiplier: 0 })), states);
    expect(api.applyStepRules([0.2, 0.5, 0.3], all, 3)).toEqual([0.2, 0.5, 0.3]); // all "never": chance table
  });
});
