import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../simulator/src/engine/prng';
import { effectiveMatrix, addState, removeState } from '../../simulator/src/engine/matrix';
import { generate } from '../../simulator/src/engine/sampler';
import { DEFAULT_MATRIX } from '../../simulator/src/defaults';
import { fakeTasks } from './fakeLive';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

const SEEDS = [0, 1, 1234, 42, 0xdeadbeef, 16777215];

describe('parity with web prototype', () => {
  it.each([false, true])('mulberry32 identical (imul polyfill=%s)', (noImul) => {
    const { api } = loadMaxJs({ noImul });
    for (const seed of SEEDS) {
      const a = mulberry32(seed);
      const b = api.mulberry32(seed);
      for (let i = 0; i < 1000; i++) expect(b()).toBe(a());
    }
  });

  it('polyfill matches Math.imul', () => {
    const { api } = loadMaxJs();
    const r = mulberry32(7);
    for (let i = 0; i < 5000; i++) {
      const a = (r() * 2 ** 32) | 0;
      const b = (r() * 2 ** 32) | 0;
      expect(api.imulPolyfill(a, b)).toBe(Math.imul(a, b));
    }
  });

  it('sequence identical with macros and no rules', () => {
    const { api } = loadMaxJs({ noImul: true });
    for (const seed of SEEDS)
      for (const [d, s] of [[0, 0], [0.5, -0.3], [-1, 1]]) {
        const ts = generate(effectiveMatrix(DEFAULT_MATRIX, { density: d, stickiness: s, restIndex: 4 }), 0, 256, seed);
        const js = api.generateSequence(api.effectiveMatrix(DEFAULT_MATRIX, d, s, 4), 0, 256, seed, []);
        expect(Array.from(js)).toEqual(ts);
      }
  });

  it('add/remove state matches prototype', () => {
    const { api } = loadMaxJs();
    expect(api.addStateToMatrix(DEFAULT_MATRIX)).toEqual(addState(DEFAULT_MATRIX));
    expect(api.removeStateFromMatrix(DEFAULT_MATRIX, 2)).toEqual(removeState(DEFAULT_MATRIX, 2));
  });
});

describe('step-weight rules', () => {
  const states = ['Kick', 'Snare', 'Hats', 'Perc', 'Rest'].map((name) => ({ name, isRest: name === 'Rest' }));

  it('parses modulo and list forms', () => {
    const { api } = loadMaxJs();
    const a = api.parseRuleText('Snare step % 3 == 0 x2.0');
    expect(a.ok).toBe(true);
    expect(a.rule).toMatchObject({ state: 'Snare', type: 'mod', n: 3, k: 0, multiplier: 2 });
    const b = api.parseRuleText('Snare step in [3, 7, 19] 2');
    expect(b.rule).toMatchObject({ type: 'list', multiplier: 2 });
    expect(Array.from(b.rule.steps)).toEqual([3, 7, 19]);
    expect(api.parseRuleText('Snare step % 3 == 5 x2').ok).toBe(false);
    expect(api.parseRuleText('garbage').ok).toBe(false);
  });

  it('adjusts only matching steps, renormalizes, never mutates the row', () => {
    const { api } = loadMaxJs();
    const row = [0.25, 0.25, 0.25, 0.25, 0];
    const frozen = row.slice();
    const rules = api.resolveRules([api.parseRuleText('Snare step % 2 == 0 x3').rule], states);
    expect(api.applyStepRules(row, rules, 1)).toBe(row); // no match: same reference
    const adj = api.applyStepRules(row, rules, 2);
    expect(adj[1]).toBeCloseTo(0.5);
    expect(adj.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(1);
    expect(row).toEqual(frozen);
  });

  it('multiplier 0 forbids a state on matching steps; matrix untouched', () => {
    const { api } = loadMaxJs();
    const m = DEFAULT_MATRIX.map((r) => r.slice());
    const frozen = JSON.stringify(m);
    const rules = api.resolveRules([api.parseRuleText('Kick step % 4 == 0 x0').rule], states);
    const seq = api.generateSequence(m, 0, 512, 99, rules);
    for (let t = 4; t < 512; t += 4) expect(seq[t]).not.toBe(0);
    expect(JSON.stringify(m)).toBe(frozen);
  });

  it('"never" holds when the chances only lead to forbidden notes: the rules pick among the rest', () => {
    const { api } = loadMaxJs();
    const row = [1, 0, 0, 0, 0]; // after this note: always Kick
    const rules = api.resolveRules([api.parseRuleText('Kick step % 4 == 0 x0').rule], states);
    const adj = api.applyStepRules(row, rules, 4);
    expect(adj[0]).toBe(0); // never Kick here
    expect(adj.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(1);
    const seq = api.generateSequence([row, row, row, row, row], 0, 64, 7, rules);
    for (let t = 4; t < 64; t += 4) expect(seq[t]).not.toBe(0);
  });

  it('boost raises frequency on matching steps', () => {
    const { api } = loadMaxJs();
    const rules = api.resolveRules([api.parseRuleText('Snare step % 2 == 0 x8').rule], states);
    const base = api.generateSequence(DEFAULT_MATRIX, 0, 512, 5, []);
    const biased = api.generateSequence(DEFAULT_MATRIX, 0, 512, 5, rules);
    const count = (s: number[]) => s.filter((v, t) => t % 2 === 0 && v === 1).length;
    expect(count(biased)).toBeGreaterThan(count(base) * 2);
  });
});

describe('roll layer', () => {
  const states = [{ isRest: false }, { isRest: false }, { isRest: true }];

  it('never changes the sequence and skips rests', () => {
    const { api } = loadMaxJs();
    const seq = [0, 1, 2, 0, 2, 1, 0, 0];
    const frozen = seq.slice();
    const rolls = api.computeRolls(seq, states, [1, 0, 1], { count: 2, offset: 0.5, velScale: 0.5 }, 1);
    expect(seq).toEqual(frozen);
    rolls.forEach((ev: unknown[], i: number) => {
      if (seq[i] === 0) expect(ev.length).toBe(2);
      else expect(ev.length).toBe(0);
    });
    expect(rolls[0][0].delayFrac).toBeCloseTo(0.5);
    expect(rolls[0][1].delayFrac).toBeCloseTo(0.75);
  });

  it('deterministic for a seed; chance of one state does not reshuffle another', () => {
    const { api } = loadMaxJs();
    const seq = api.generateSequence(DEFAULT_MATRIX, 0, 128, 3, []);
    const st = [0, 1, 2, 3, 4].map((i) => ({ isRest: i === 4 }));
    const roll = { count: 1, offset: 0.5, velScale: 0.5 };
    const a = api.computeRolls(seq, st, [0.5, 0, 0, 0, 0], roll, 3);
    const b = api.computeRolls(seq, st, [0.5, 0.9, 0, 0, 0], roll, 3);
    seq.forEach((s: number, i: number) => {
      if (s === 0) expect(b[i].length).toBe(a[i].length);
    });
    expect(JSON.stringify(api.computeRolls(seq, st, [0.5, 0, 0, 0, 0], roll, 3))).toBe(JSON.stringify(a));
  });
});

describe('device glue', () => {
  it('serialize/deserialize round-trip, rejects junk', () => {
    const { g, api } = loadMaxJs();
    g.rule('Snare', 'step', 'in', '[3,', '7]', 'x2');
    g.rule('Kick step % 4 == 0 x1.5');
    const data = api.serialize();
    const back = api.deserialize(data);
    expect(back.ok).toBe(true);
    expect(back.rules.length).toBe(2);
    expect(back.matrix).toEqual(DEFAULT_MATRIX);
    expect(api.deserialize([9, 1]).ok).toBe(false);
    expect(api.deserialize([1, 5, 'Kick']).ok).toBe(false);
  });

  it('reads rules from the text box however commas arrive (inside words or as separate atoms)', () => {
    const { g, api } = loadMaxJs();
    g.text('Snare', 'step', 'in', '[3', ',', '7', ',', '19]', 'x2');
    g.text('Kick', 'step', 'in', '[4,', '8]', 'x0');
    g.text('Hats', 'step', '%', '4', '==', '2', ',', 'x3');
    const rules = api.getDev().rules;
    expect(rules.map((r: { state: string }) => r.state)).toEqual(['Snare', 'Kick', 'Hats']);
    expect(Array.from(rules[0].steps)).toEqual([3, 7, 19]);
    expect(Array.from(rules[1].steps)).toEqual([4, 8]);
    expect(rules[2]).toMatchObject({ type: 'mod', n: 4, k: 2, multiplier: 3 });
  });

  it('removerule with no index removes the rule selected in the menu', () => {
    const { g, api } = loadMaxJs();
    g.rule('Kick step % 4 == 0 x2');
    g.rule('Snare step % 4 == 2 x3');
    const texts = () => api.getDev().rules.map((r: { state: string }) => r.state);

    g.selectrule(0);
    g.removerule();
    expect(texts()).toEqual(['Snare']);

    g.rule('Hats step % 2 == 1 x2');
    expect(api.getDev().ruleSel).toBe(1); // new rule is selected
    g.selectrule(1);
    g.removerule();
    expect(texts()).toEqual(['Snare']);
    expect(api.getDev().ruleSel).toBe(0); // clamped after removing the last item

    g.selectrule(9); // out of range: clamped, never removes the wrong one
    g.removerule();
    expect(texts()).toEqual([]);
    g.removerule(); // empty list: no-op
    expect(texts()).toEqual([]);
  });

  it('removerule <index> still works', () => {
    const { g, api } = loadMaxJs();
    g.rule('Kick step % 4 == 0 x2');
    g.rule('Snare step % 4 == 2 x3');
    g.removerule(1);
    expect(api.getDev().rules.map((r: { state: string }) => r.state)).toEqual(['Kick']);
  });

  it('init restores the factory state after edits, keeps playback ready', () => {
    const fresh = loadMaxJs();
    fresh.g.loaded();
    const { g, api, outlets } = loadMaxJs();
    g.loaded();
    g.statename(2, 'Hat');
    g.cell(0, 0, 0.5);
    g.rule('Snare step % 4 == 2 x8');
    g.steps(12);
    g.seed(777);
    g.rollchance(1, 100);
    g.density(0.4);
    outlets.length = 0;

    g.init();

    const d = api.getDev();
    const f = fresh.api.getDev();
    expect(d.ready).toBe(true);
    expect(d.states).toEqual(f.states);
    expect(d.matrix).toEqual(f.matrix);
    expect(d.rules).toEqual([]);
    expect(d.ruleSel).toBe(0);
    for (const k of ['steps', 'seed', 'seeded', 'startIndex', 'density', 'stickiness', 'velocity', 'gate', 'division', 'autoRegen'])
      expect(d[k]).toEqual(f[k]);
    expect(d.rollChance).toEqual(f.rollChance);
    expect(d.roll).toEqual(f.roll);
    expect(Array.from(d.sequence)).toEqual(Array.from(f.sequence));
    // the default structure is written to [pattr] so the next save is clean
    const stored = outlets.filter((o) => o.n === 4);
    expect(stored.length).toBe(1);
    expect(stored[0].args).toEqual(fresh.api.serialize());
  });

  it('live.* defaults used by init match the engine defaults', () => {
    const { api } = loadMaxJs();
    const d = api.getDev();
    const byName = Object.fromEntries(api.LIVE_DEFAULTS);
    expect(byName['Steps']).toBe(d.steps);
    expect(byName['Seed']).toBe(d.seed);
    expect(byName['Seeded']).toBe(d.seeded ? 1 : 0);
    expect(byName['Auto Regen']).toBe(d.autoRegen ? 1 : 0);
    expect(byName['States']).toBe(d.states.length);
    expect(byName['Start']).toBe(d.startIndex + 1);
    expect([4, 8, 16, 32][byName['Rate']]).toBe(d.division);
    expect(byName['Velocity']).toBe(d.velocity);
    expect(byName['Gate']).toBe(d.gate);
    expect(byName['Density']).toBe(d.density);
    expect(byName['Stickiness']).toBe(d.stickiness);
    for (let i = 1; i <= 8; i++) expect(byName[`Roll ${i}`]).toBe(d.rollChance[i - 1]);
    expect(byName['Roll Count']).toBe(d.roll.count);
    expect(byName['Roll Offset']).toBe(d.roll.offset);
    expect(byName['Roll Velocity']).toBe(d.roll.velScale);
  });

  it('exposes the device version', () => {
    const { api } = loadMaxJs();
    expect(api.VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('pos clock plays notes, dedupes, first tick counts from its bar', () => {
    const { g, outlets } = loadMaxJs();
    g.loaded();
    outlets.length = 0;
    // bar 2, beat 1, 0 ticks at 4/4, 16ths: the first tick is a Play, counted from bar 2 => step 0
    g.pos(2, 1, 0, 480, 120, 4, 4);
    g.pos(2, 1, 1, 480, 120, 4, 4); // jitter, same step: ignored
    const steps = outlets.filter((o) => o.n === 2 && o.args[0] === 'step');
    expect(steps).toEqual([{ n: 2, args: ['step', 0] }]);
    const notes = outlets.filter((o) => o.n === 0);
    expect(notes.length).toBeLessThanOrEqual(1);
    if (notes.length) expect(notes[0].args).toEqual([36, 100, 63]); // start = Kick, 125ms * 0.5
  });

  it('numstates grows and shrinks keeping a stochastic matrix', () => {
    const { g, api } = loadMaxJs();
    g.loaded();
    g.numstates(8);
    expect(api.getDev().states.length).toBe(8);
    expect(api.getDev().states.filter((s: { isRest: boolean }) => s.isRest).length).toBe(1);
    g.numstates(3);
    const d = api.getDev();
    expect(d.matrix.length).toBe(3);
    d.matrix.forEach((r: number[]) => expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(1));
    expect(Math.max(...d.sequence)).toBeLessThan(3);
  });

  it('cell edit never alters generation layers input except the matrix itself', () => {
    const { g, api } = loadMaxJs();
    g.loaded();
    const before = api.getDev().matrix;
    g.cell(0, 0, 0.9);
    expect(before[0][0]).toBe(0.05); // old matrix object untouched
    expect(api.getDev().matrix[0][0]).toBe(0.9);
    expect(api.getDev().dirty).toBe(true);
  });
});

describe('builder script', () => {
  it('is syntactically valid JS', async () => {
    const { readFileSync } = await import('node:fs');
    const vm = await import('node:vm');
    const src = readFileSync(new URL('../tools/markov_ui_builder.js', import.meta.url), 'utf8');
    expect(() => new vm.Script(src)).not.toThrow();
  });

  it('rate retimes metro interval and quantize', () => {
    const { g, outlets } = loadMaxJs();
    g.rate(8);
    expect(outlets.filter((o) => o.n === 3).map((o) => o.args)).toEqual([
      ['interval', '8n'],
      ['quantize', '8n'],
    ]);
  });

});

describe('roll sliders in percent', () => {
  it('rollchance takes 0 to 100 and stores a share of 1', () => {
    const { g, api } = loadMaxJs();
    g.rollchance(2, 60);
    expect(api.getDev().rollChance[2]).toBeCloseTo(0.6);
    g.rollchance(2, 250);
    expect(api.getDev().rollChance[2]).toBe(1);
  });
});

describe('roll values saved before v0.2.0 (0 to 1)', () => {
  /** Saved data as v0.1 wrote it: no "notes mapped" flag at the end. */
  function oldData() {
    const data = loadMaxJs().api.serialize();
    return data.slice(0, -2); // no flag, no clip memory
  }
  function restore(g: Record<string, (...a: unknown[]) => unknown> & { inlet: number }, data: unknown[]) {
    g.inlet = 1;
    g.list(...data);
    g.inlet = 0;
  }
  const chances = (api: { getDev: () => { rollChance: number[] } }) => api.getDev().rollChance.slice(0, 3);

  it('converts them when the sliders load before the saved data (DnB groove: Snare 0.4, Hats 0.2)', () => {
    const { g, api } = loadMaxJs();
    g.rollchance(0, 0);
    g.rollchance(1, 0.4);
    g.rollchance(2, 0.2);
    restore(g, oldData());
    g.loaded();
    expect(chances(api).map((c) => +c.toFixed(3))).toEqual([0, 0.4, 0.2]);
  });

  it('converts them when the saved data loads first', () => {
    const { g, api } = loadMaxJs();
    restore(g, oldData());
    g.rollchance(1, 0.4);
    g.rollchance(2, 1);
    g.loaded();
    expect(chances(api).map((c) => +c.toFixed(3))).toEqual([0, 0.4, 1]);
  });

  it('converts only once: data saved since has the flag, and 1 % stays 1 %', () => {
    const { g, api, outlets } = loadMaxJs();
    restore(g, oldData());
    g.rollchance(1, 0.4);
    g.loaded();
    const stored = outlets.filter((o) => o.n === 4).pop()!.args; // store() wrote the data again
    expect(stored).toEqual(api.serialize());
    const next = loadMaxJs();
    next.g.rollchance(1, 1);
    restore(next.g, stored);
    next.g.loaded();
    expect(next.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });

  it('after loading, a slider move of 1 % is not converted', () => {
    const { g, api } = loadMaxJs();
    restore(g, oldData());
    g.loaded();
    g.rollchance(1, 1);
    expect(api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });
});

describe('an old preset recalled on a running device', () => {
  it('converts sliders that arrive after the saved data, then stops converting', () => {
    const tasks = fakeTasks();
    const { g, api } = loadMaxJs({ globals: { Task: tasks.Task } });
    g.loaded();
    const old = loadMaxJs().api.serialize().slice(0, -2);
    g.inlet = 1;
    g.list(...old);
    g.inlet = 0;
    g.rollchance(1, 0.4);
    expect(api.getDev().rollChance[1]).toBeCloseTo(0.4);
    tasks.flush();
    g.rollchance(1, 1);
    expect(api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });
});

describe('converted roll values reach the sliders after the load', () => {
  it('sends 40 and 20 to Roll 2 and Roll 3 once the load settles (Live overwrites earlier values)', () => {
    const tasks = fakeTasks();
    const objects = deviceObjects();
    const { g } = loadMaxJs({ patcher: fakePatcher(objects), globals: { Task: tasks.Task } });
    const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
    g.rollchance(1, 0.4);
    g.rollchance(2, 0.2);
    g.inlet = 1;
    g.list(...loadMaxJs().api.serialize().slice(0, -2));
    g.inlet = 0;
    g.loaded();
    expect(long('Roll 2').attrs.float).toBeUndefined(); // not while loading
    tasks.flush();
    expect(Number(long('Roll 2').attrs.float?.[0])).toBeCloseTo(40);
    expect(Number(long('Roll 3').attrs.float?.[0])).toBeCloseTo(20);
  });
});


describe('roll conversion timing (heavy Sets, quick preset changes)', () => {
  function setup() {
    const tasks = fakeTasks();
    const objects = deviceObjects();
    const d = loadMaxJs({ patcher: fakePatcher(objects), globals: { Task: tasks.Task } });
    const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
    const restore = (data: unknown[]) => {
      d.g.inlet = 1;
      d.g.list(...data);
      d.g.inlet = 0;
    };
    const old = () => loadMaxJs().api.serialize().slice(0, -2);
    return { ...d, tasks, long, restore, old };
  }

  it('waits for the load to end, and converts an old value Live puts back late', () => {
    const t = setup();
    t.g.rollchance(1, 0.4);
    t.restore(t.old());
    t.tasks.flush(); // however long the Set takes, nothing is sent before loaded()
    expect(t.long('Roll 2').attrs.float).toBeUndefined();
    t.g.loaded();
    t.tasks.flushBelow(400); // the values go to the sliders
    expect(Number(t.long('Roll 2').attrs.float?.[0])).toBeCloseTo(40);
    t.long('Roll 2').attrs.float = undefined;
    t.g.rollchance(1, 0.4); // Live puts the saved 0.4 back afterwards
    t.tasks.flush();
    expect(Number(t.long('Roll 2').attrs.float?.[0])).toBeCloseTo(40);
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.4);
  });

  it('our own value coming back is not converted again (0.01 becomes 1 %, not 100 %)', () => {
    const t = setup();
    t.g.rollchance(1, 0.01);
    t.restore(t.old());
    t.g.loaded();
    t.tasks.flushBelow(400);
    t.g.rollchance(1, 1); // the slider sends our 1 % back
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });

  it('a newer preset recalled right after an old one wins', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(1, 0.4); // old preset: converted to 40, on its way to the slider
    t.restore(loadMaxJs().api.serialize()); // a newer preset
    t.g.rollchance(1, 70);
    t.tasks.flush();
    expect(t.long('Roll 2').attrs.float).toBeUndefined();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.7);
  });

  it('a newer slider value replaces a converted one still queued (no stale 100 %)', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.g.rollchance(0, 1); // the user sets Roll 1 to 1 %...
    t.restore(t.old()); // ...an old preset comes...
    t.g.rollchance(0, 0); // ...with Roll 1 = 0
    t.tasks.flush();
    expect(t.long('Roll 1').attrs.float).toBeUndefined();
    expect(t.api.getDev().rollChance[0]).toBe(0);
  });

  it('an echo that comes back as a 32-bit float is not converted again', () => {
    const t = setup();
    t.g.rollchance(1, 0.003);
    t.restore(t.old());
    t.g.loaded();
    t.tasks.flushBelow(400); // 0.3 goes to the slider
    t.g.rollchance(1, 0.30000001192092896);
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.003);
  });

  it('a value the user set long before an old preset (or Undo) is not multiplied', () => {
    const t = setup();
    t.g.loaded();
    t.g.rollchance(1, 1); // 1 %
    t.tasks.flush(); // a while later...
    t.restore(t.old()); // ...Undo brings back old data; the slider isn't sent again
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
    expect(t.long('Roll 2').attrs.float).toBeUndefined();
  });

  it('old data that converts nothing stores nothing (Undo keeps its Redo)', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    const before = t.outlets.filter((o) => o.n === 4).length;
    t.restore(t.old());
    t.tasks.flush();
    expect(t.outlets.filter((o) => o.n === 4).length).toBe(before);
  });

  it('old data kept as it was is saved as new before a 1 % roll counts', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.tasks.flush();
    t.g.rollchance(2, 0.5); // the user sets 0.5 %
    const stored = t.outlets.filter((o) => o.n === 4).pop()!.args;
    expect(t.api.deserialize(stored).legacy).toBe(false);
  });

  it('the same data as stored, from a preset, still ends an old conversion', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(1, 0.4);
    t.g.statenote(0, 40); // stores
    t.restore(t.api.serialize()); // [pattr] passes it back: our own echo
    t.restore(t.api.serialize()); // then a preset with the same data
    t.g.rollchance(1, 1);
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });

  it('our own data echoed back late does not end an old conversion', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.statenote(0, 40);
    t.tasks.flushBelow(260); // stored while the conversion is open; the echo is on its way
    t.restore(t.api.serialize()); // the echo arrives
    t.g.rollchance(1, 0.4); // the old preset's Roll 2
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.4);
  });

  it('a newer preset whose 1 % arrives before its data keeps 1 %', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(1, 1); // the newer preset's Roll 2 (converted while the old one is open)...
    t.restore(loadMaxJs().api.serialize()); // ...then its data
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });

  it('a second old preset keeps the conversion open until its values are shown', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(0, 0.2);
    t.tasks.flushBelow(400); // 20 shown; the conversion would close 500 ms later...
    t.restore(t.old()); // ...but another old preset comes
    t.g.rollchance(1, 0.3);
    expect(t.tasks.pending()).toBe(1); // the show (it closes the conversion after); no close
    t.tasks.flushBelow(400);
    t.g.rollchance(0, 0.6);
    t.tasks.flush();
    expect(t.api.getDev().rollChance[0]).toBeCloseTo(0.6);
  });

  it('deleting the device stops a conversion: nothing sent, nothing stored', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(1, 0.4);
    t.g.notifydeleted();
    expect(t.tasks.pending()).toBe(0);
  });

  it('Reset stops a conversion under way', () => {
    const t = setup();
    t.g.loaded();
    t.tasks.flush();
    t.restore(t.old());
    t.g.rollchance(1, 0.4);
    t.g.init();
    t.tasks.flush();
    expect(t.long('Roll 2').attrs.float).toBeUndefined();
    t.g.rollchance(1, 1);
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });
});
