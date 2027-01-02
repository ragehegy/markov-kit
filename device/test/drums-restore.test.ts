// Loading a Set or preset: the saved drum list and the Notes count (parameter "States")
// are restored separately, in whichever order Max picks. The drum list must win, and the
// Notes box must end up showing its length.
import { describe, expect, it } from 'vitest';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

/** Saved data of a five-drum device (Kick, Snare, Hats, Perc, Rest). */
function fiveDrumBlob(): unknown[] {
  const { api } = loadMaxJs();
  return api.serialize();
}

function restore(g: { inlet: number; list: (...a: unknown[]) => void }, data: unknown[]) {
  g.inlet = 1;
  g.list(...data);
  g.inlet = 0;
}

function device() {
  const objects = deviceObjects();
  const loaded = loadMaxJs({ patcher: fakePatcher(objects) });
  const drumsBox = objects.find((o) => o.varname === 'note_count') as FakeObj;
  return { ...loaded, objects, drumsBox };
}

const names = (dev: { states: { name: string }[] }) => dev.states.map((s) => s.name);

describe('restoring drums on load', () => {
  it('a stale Drums value restored after the drum list does not drop a drum', () => {
    const { g, api } = device();
    restore(g, fiveDrumBlob());
    g.statesparam(4); // the saved control, restored last
    g.loaded();
    expect(names(api.getDev())).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
  });

  it('a stale Drums value restored before the drum list gives the same drums', () => {
    const { g, api } = device();
    g.statesparam(4);
    restore(g, fiveDrumBlob());
    g.loaded();
    expect(names(api.getDev())).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
  });

  it('both orders give the same pattern', () => {
    const a = device();
    restore(a.g, fiveDrumBlob());
    a.g.statesparam(4);
    a.g.loaded();
    const b = device();
    b.g.statesparam(4);
    restore(b.g, fiveDrumBlob());
    b.g.loaded();
    expect(a.api.getDev().sequence).toEqual(b.api.getDev().sequence);
  });

  it('the Drums control shows the restored drum count', () => {
    const { g, drumsBox } = device();
    g.statesparam(4);
    restore(g, fiveDrumBlob());
    g.loaded();
    expect(drumsBox.value).toBe(5);
  });

  it('after loading, the Drums control still adds and removes drums', () => {
    const { g, api, drumsBox } = device();
    restore(g, fiveDrumBlob());
    g.loaded();
    g.numstates(3);
    expect(names(api.getDev())).toEqual(['Kick', 'Snare', 'Hats']);
    expect(drumsBox.value).toBe(3);
  });

  it('a drum list restored while playing updates the Drums control', () => {
    const { g, drumsBox } = device();
    g.loaded();
    g.numstates(7);
    restore(g, fiveDrumBlob());
    expect(drumsBox.value).toBe(5);
  });

  it('the parameter is never written: for Live that would be a new Undo step', () => {
    const { g, objects } = device();
    const param = objects.find((o) => o.longname === 'States') as FakeObj;
    const sent: unknown[] = [];
    param.message = (...args) => sent.push(args);
    g.loaded();
    g.removenote(1);
    restore(g, fiveDrumBlob());
    g.loaded();
    expect(sent).toEqual([]);
  });
});

describe('the States parameter on a running device', () => {
  const count = (d: { api: { getDev(): { states: unknown[] } } }) => d.api.getDev().states.length;

  it('automation and MIDI mapping still set the count; the same value sent again does nothing', () => {
    const d = device();
    d.g.statesparam(5);
    d.g.loaded();
    d.g.statesparam(7);
    expect(count(d)).toBe(7);
    d.g.removenote(0);
    d.g.statesparam(7); // Live sends every control again on Undo
    expect(count(d)).toBe(6);
    d.g.statesparam(4);
    expect(count(d)).toBe(4);
  });

  it('a stale value that comes with a preset, before or after its notes, changes nothing', () => {
    for (const first of [true, false]) {
      const d = device();
      d.g.statesparam(5);
      d.g.loaded();
      if (first) d.g.statesparam(3);
      restore(d.g, fiveDrumBlob());
      if (!first) d.g.statesparam(3);
      expect(count(d), String(first)).toBe(5);
    }
  });
});
