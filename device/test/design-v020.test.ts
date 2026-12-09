// The v0.2.0 design: remove any note, copy / paste the chance table, typed Every / from,
// Follow Rack, and the new wording on the built device.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { applyLayout } from '../../scripts/device-layout.mjs';
import { ACTION_BUTTONS, CONTROLS, LABELS, RULE_NUMBERS, DRUM_ROW } from '../src/ui-layout.mjs';
import { deviceObjects, fakePatcher, obj, type FakeObj } from './fakePatcher';
import { loadJsui } from './jsuiHarness';
import { loadMaxJs } from './loadMaxJs';

/** Max's Global: one shared object per name (across every js instance). */
function globalClass() {
  const shared: Record<string, Record<string, unknown>> = {};
  return function Global(this: unknown, name: string) {
    shared[name] = shared[name] ?? {};
    return shared[name];
  } as unknown as new (name: string) => Record<string, unknown>;
}

function extraObjects(): FakeObj[] {
  const objects = deviceObjects();
  const more = ['chance_copy', 'chance_paste', 'map_remove', 'remove_marks', 'rule_n', 'rule_k'].map((v) => {
    const o = { ...objects[0], varname: v, maxclass: 'live.text', attrs: {}, hidden: false, rect: [0, 0, 10, 10] } as FakeObj;
    o.message = (cmd: string, ...args: unknown[]) => {
      if (cmd === 'set') o.value = args[0];
      else o.attrs[String(cmd)] = args;
    };
    o.setboxattr = (name: string, value: unknown) => {
      if (name === 'presentation_rect') o.rect = [...(value as number[])];
    };
    o.getboxattr = (name: string) => (name === 'presentation_rect' ? [...o.rect] : null);
    return o;
  });
  return [...objects, ...more];
}

function device(Global = globalClass()) {
  const objects = extraObjects();
  const { g, api } = loadMaxJs({ patcher: fakePatcher(objects), globals: { Global } });
  g.loaded();
  g.edit(1);
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  return { g, api, find, dev: () => api.getDev() };
}

describe('remove any note', () => {
  it('× then Remove takes the note out, with its chances, roll and rules', () => {
    const d = device();
    d.g.page(3);
    d.g.rollchance(1, 40); // Snare's roll
    d.g.rollchance(2, 25); // Hats' roll
    d.g.ruleadd(); // a rule on Kick
    d.g.ruleedit(0, JSON.stringify({ state: 'Snare', type: 'mod', n: 4, k: 1, multiplier: 2 }));
    d.g.startslot(1);
    d.g.removeask(1);
    expect(d.api.removeWaiting()).toBe(1);
    expect(d.find('map_remove').hidden).toBe(false);
    expect(d.find('rest_1').hidden).toBe(true);
    expect(d.find('map_remove').rect[1]).toBe(DRUM_ROW); // moved into Snare's row (row 1)
    d.g.removeyes();
    const dev = d.dev();
    expect(dev.states.map((s: { name: string }) => s.name)).toEqual(['Kick', 'Hats', 'Perc', 'Rest']);
    expect(dev.matrix.length).toBe(4);
    expect(dev.matrix.every((r: number[]) => r.length === 4)).toBe(true);
    expect(dev.rules).toEqual([]);
    expect(dev.startIndex).toBe(0); // Snare was Start
    expect(dev.rollChance[1]).toBeCloseTo(0.25); // Hats' roll moved up with Hats
    expect(d.api.removeWaiting()).toBe(-1);
    expect(d.find('map_remove').hidden).toBe(true);
  });

  it('a second click on × keeps the note; other edits cancel too', () => {
    const d = device();
    d.g.page(3);
    d.g.removeask(2);
    d.g.removeask(2);
    expect(d.api.removeWaiting()).toBe(-1);
    d.g.removeask(2);
    d.g.page(0);
    expect(d.api.removeWaiting()).toBe(-1);
    expect(d.dev().states.length).toBe(5);
  });

  it('the rest note and the last two notes cannot be removed', () => {
    const d = device();
    d.g.removeask(4); // Rest
    expect(d.api.removeWaiting()).toBe(-1);
    for (const k of [3, 2, 1]) {
      d.g.removeask(k);
      d.g.removeyes();
    }
    expect(d.dev().states.length).toBe(2);
    d.g.removeask(0);
    expect(d.api.removeWaiting()).toBe(-1);
  });

  it('the × column follows the Map rows', () => {
    const { api } = loadJsui('remove_marks.js');
    expect(api.ROW).toBe(DRUM_ROW);
    const v = { count: 5, rest: 4, waiting: 1, min: 2 };
    expect([0, 1, 4].map((r) => api.markState(v, r))).toEqual(['on', 'waiting', 'off']);
    expect(api.markState({ count: 2, rest: 1, waiting: -1, min: 2 }, 0)).toBe('off');
  });
});

describe('copy and paste the chance table', () => {
  it('copies between devices with the same number of notes', () => {
    const Global = globalClass();
    const a = device(Global);
    const b = device(Global);
    expect(b.find('chance_paste').attrs.active).toEqual([0]);
    a.g.setrow(0, 1, 0, 0, 0, 0);
    a.g.chancecopy();
    expect(b.find('chance_paste').attrs.active).toEqual([1]); // lit on every Seed Runner
    b.g.chancepaste();
    expect(b.dev().matrix[0]).toEqual([1, 0, 0, 0, 0]);
  });

  it('refuses a table with a different number of notes, and says so', () => {
    const Global = globalClass();
    const a = device(Global);
    const b = device(Global);
    b.g.numstates(6);
    const before = b.dev().matrix;
    a.g.chancecopy();
    b.g.chancepaste();
    expect(b.dev().matrix).toEqual(before);
  });

  it('the readout shows the result until the next change', () => {
    const { api } = loadJsui('chance_view.js');
    const text = api.footerText([{ name: 'Kick', weights: [1, 1], isRest: false }, { name: 'Rest', weights: [1, 1], isRest: true }], 0);
    expect(text).toMatch(/^After Kick/);
  });
});

describe('typed Every and from', () => {
  it('sets the selected Every rule, clamped to Steps', () => {
    const d = device();
    d.g.ruleadd();
    d.g.ruleevery(8);
    expect(d.dev().rules[0]).toMatchObject({ type: 'mod', n: 8 });
    d.g.ruleevery(500);
    expect(d.dev().rules[0].n).toBe(16);
    d.g.rulefrom(3);
    expect(d.dev().rules[0].k).toBe(2);
    d.g.ruleevery(2); // from 3 no longer fits: it moves to the last step of the cycle
    expect(d.dev().rules[0]).toMatchObject({ n: 2, k: 1 });
  });

  it('the boxes show only for an Every rule', () => {
    const d = device();
    expect(d.api.hiddenByState('rule_n')).toBe(true);
    d.g.ruleadd();
    expect(d.api.hiddenByState('rule_n')).toBe(false);
    d.g.ruleedit(0, JSON.stringify({ state: 'Kick', type: 'list', steps: [4], multiplier: 2 }));
    expect(d.api.hiddenByState('rule_k')).toBe(true);
  });
});

describe('Follow Rack', () => {
  it('is on by default and can be turned off', () => {
    const d = device();
    expect(d.dev().followRack).toBe(true);
    d.g.followrack(0);
    expect(d.dev().followRack).toBe(false);
  });

  it('marks the notes no pad name matched', () => {
    const d = device();
    const pads = [{ note: 36, name: 'Kick 808' }, { note: 38, name: 'Snare' }, { note: 42, name: 'Closed Hat' }, { note: 39, name: 'Zap' }];
    expect(d.api.unmatchedNotes(d.dev().states, pads)).toEqual([false, false, false, true, false]);
  });
});

describe('built device', () => {
  const doc = applyLayout(readPatcher(parseAmxd(readFileSync(new URL('../Seed Runner.amxd', import.meta.url))))).doc;
  const boxes = doc.patcher.boxes.map((b: { box: Record<string, any> }) => b.box);
  const byVar = (v: string) => boxes.find((b: Record<string, any>) => b.varname === v);
  const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);

  it('has the agreed labels', () => {
    expect(LABELS.find((l: { id: string; page: string }) => l.id === 'title' && l.page === 'chance')!.text).toBe('Plays after…');
    expect(LABELS.find((l: { id: string }) => l.id === 'count')!.text).toBe('Notes');
  });

  it('wires Copy, Paste, Remove and the Every / from boxes into markov.js', () => {
    const markov = byVar('markov');
    for (const spec of [...ACTION_BUTTONS, ...RULE_NUMBERS]) {
      const box = byVar(spec.varname);
      const pre = byVar(`${spec.varname}_prepend`);
      expect(box, spec.varname).toBeDefined();
      expect(box.parameter_enable).toBe(0);
      expect(pre.text).toBe(`prepend ${spec.message}`);
      expect(links).toContain(`${box.id}>${pre.id}`);
      expect(links).toContain(`${pre.id}>${markov.id}`);
    }
  });

  it('Follow Rack is a stored, non-automatable switch, on by default, between Notes and Reset', () => {
    const box = boxes.find((b: Record<string, any>) => b.saved_attribute_attributes?.valueof?.parameter_longname === 'Follow Rack');
    expect(box.maxclass).toBe('live.text');
    expect(box.saved_attribute_attributes.valueof.parameter_initial).toEqual([1]);
    expect(box.saved_attribute_attributes.valueof.parameter_invisible).toBe(1);
    expect(CONTROLS.States[0] + CONTROLS.States[2]).toBeLessThan(CONTROLS['Follow Rack'][0]);
    expect(CONTROLS['Follow Rack'][0] + CONTROLS['Follow Rack'][2]).toBeLessThan(CONTROLS.Reset[0]);
  });

  it('the Chance header fits: title, Size | Edge, Normalize, Copy, Paste in 268 px', () => {
    const x0 = CONTROLS.Normalize[0] - 154;
    const copy = ACTION_BUTTONS.find((b: { varname: string }) => b.varname === 'chance_copy')!.rect;
    const paste = ACTION_BUTTONS.find((b: { varname: string }) => b.varname === 'chance_paste')!.rect;
    expect(CONTROLS.Normalize[0] + CONTROLS.Normalize[2]).toBeLessThanOrEqual(copy[0]);
    expect(copy[0] + copy[2]).toBeLessThanOrEqual(paste[0]);
    expect(paste[0] + paste[2]).toBeLessThanOrEqual(x0 + 268);
  });
});

describe('note names follow the Rack', () => {
  const { api } = loadMaxJs();
  const states = [
    { name: 'Kick', note: 36, isRest: false },
    { name: 'Snare', note: 38, isRest: false },
    { name: 'Hats', note: 42, isRest: false },
    { name: 'Perc', note: 39, isRest: false },
    { name: 'Rest', note: -1, isRest: true },
  ];
  const pads = [{ note: 36, name: 'BD 909' }, { note: 38, name: 'Snare 909' }, { note: 42, name: 'Closed Hat 909' }, { note: 39, name: 'Zap' }];

  it('a pad name becomes a short note name', () => {
    expect(api.nameFromPad('Kick 808')).toBe('Kick808');
    expect(api.nameFromPad('Closed Hat 909')).toBe('ClosedHat');
    expect(api.nameFromPad('bd 909')).toBe('Bd909');
  });

  it('each note on a matching pad takes its name; rules follow; no match keeps its name', () => {
    const renames = api.padRenames(states, pads);
    expect(renames.map((r: { to: string }) => r.to)).toEqual(['BD909', 'Snare909', 'ClosedHat']);
    const rules = [{ state: 'Snare', type: 'mod', n: 4, k: 1, multiplier: 2 }];
    const out = api.withRenames(states, rules, renames);
    expect(out.states.map((s: { name: string }) => s.name)).toEqual(['BD909', 'Snare909', 'ClosedHat', 'Perc', 'Rest']);
    expect(out.rules[0].state).toBe('Snare909');
  });

  it('a name taken from a pad still finds the next kit', () => {
    const renamed = [{ name: 'BD909', note: 36, isRest: false }, { name: 'ClosedHat', note: 42, isRest: false }];
    const next = api.mapNotesToPads(renamed, [{ note: 40, name: 'Kick 808' }, { note: 44, name: 'Hihat Closed' }], 'change');
    expect(next.map((s: { note: number }) => s.note)).toEqual([40, 44]);
  });
});

describe('review of PR 11', () => {
  it('the Remove button stays in its row when the editor is laid out again (Pattern toggled)', () => {
    const d = device();
    d.g.page(3);
    d.g.removeask(2);
    d.g.pattern(1);
    d.g.pattern(0);
    expect(d.api.removeWaiting()).toBe(2);
    expect(d.find('map_remove').rect[1]).toBe(2 * DRUM_ROW);
  });

  it('picking a Steps rule hides Every and from', () => {
    const d = device();
    d.g.page(2);
    d.g.ruleadd(); // Every rule
    d.g.ruleadd();
    d.g.ruleedit(1, JSON.stringify({ state: 'Kick', type: 'list', steps: [4], multiplier: 2 }));
    d.g.selectrule(0);
    expect(d.find('rule_n').hidden).toBe(false);
    d.g.selectrule(1);
    expect(d.find('rule_n').hidden).toBe(true);
  });

  it('from is clamped to Every, not the other way round', () => {
    const d = device();
    d.g.ruleadd(); // every 4
    d.g.rulefrom(9);
    expect(d.dev().rules[0]).toMatchObject({ n: 4, k: 3 });
  });

  it('Follow Rack is read from its switch while Live is still restoring it', () => {
    const objects = extraObjects();
    const sw = obj('live.text', 'follow_rack', 'Follow Rack') as FakeObj & { getvalueof: () => number };
    sw.getvalueof = () => 0;
    const { g, api } = loadMaxJs({ patcher: fakePatcher([...objects, sw]), globals: { Global: globalClass() } });
    g.loaded();
    expect(api.followRackOn()).toBe(false);
    expect(api.getDev().followRack).toBe(false);
  });

  it('a note named after an open hat takes the open hat, not the closed one', () => {
    const { api } = loadMaxJs();
    const states = [{ name: 'ClosedHat', note: 0, isRest: false }, { name: 'OpenHat', note: 0, isRest: false }];
    const pads = [{ note: 42, name: 'Closed Hat' }, { note: 46, name: 'Open Hat' }];
    expect(api.mapNotesToPads(states.slice().reverse(), pads, 'change').map((s: { note: number }) => s.note)).toEqual([46, 42]);
  });
});
