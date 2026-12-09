// Phase 4: timing, note output and multi-instance checks that don't need Live.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { loadMaxJs, type Outlet } from './loadMaxJs';

const RES = 480; // Live's ticks per quarter note

function device() {
  const d = loadMaxJs();
  d.g.loaded();
  d.outlets.length = 0;
  return d;
}

function steps(outlets: Outlet[]) {
  return outlets.filter((o) => o.n === 2 && o.args[0] === 'step').map((o) => o.args[1]);
}

describe('clock: song position to pattern step', () => {
  it('4/4: every 16th is one step, bar 2 starts at step 16 (pattern step 0)', () => {
    const { g, outlets } = device();
    g.pos(1, 1, 0, RES, 120, 4, 4);
    g.pos(1, 2, 0, RES, 120, 4, 4);
    g.pos(2, 1, 0, RES, 120, 4, 4);
    expect(steps(outlets)).toEqual([0, 4, 0]);
  });

  it('3/4: steps keep counting across bars (bar 2 = step 12)', () => {
    const { g, outlets } = device();
    g.pos(2, 1, 0, RES, 120, 3, 4);
    expect(steps(outlets)).toEqual([12]);
  });

  it('7/8 and 6/8: eighth-note beats are two 16th steps (bar 2 = step 14 / 12)', () => {
    const a = device();
    a.g.pos(2, 1, 0, RES, 120, 7, 8);
    expect(steps(a.outlets)).toEqual([14]);
    const b = device();
    b.g.pos(2, 1, 0, RES, 120, 6, 8);
    expect(steps(b.outlets)).toEqual([12]);
  });

  it('starting mid-song plays the step that belongs there', () => {
    const { g, outlets } = device();
    g.pos(5, 3, 240, RES, 120, 4, 4); // (4 bars * 4 + 2 beats) * 4 + 2 = step 74 -> 74 % 16 = 10
    expect(steps(outlets)).toEqual([10]);
  });

  it('follows Rate: at 1/8 a bar of 4/4 is 8 steps', () => {
    const { g, outlets } = device();
    g.rate(8);
    g.pos(1, 3, 0, RES, 120, 4, 4);
    expect(steps(outlets)).toEqual([4]);
  });

  it('ignores repeated ticks for the same step', () => {
    const { g, outlets } = device();
    g.pos(1, 1, 0, RES, 120, 4, 4);
    g.pos(1, 1, 30, RES, 120, 4, 4);
    g.pos(1, 1, 59, RES, 120, 4, 4);
    expect(steps(outlets)).toEqual([0]);
  });
});

describe('note output', () => {
  function stepLengthMs(bpm: number, division = 16) {
    return (60000 / bpm) * (4 / division);
  }

  it('note length follows tempo and Length (gate)', () => {
    const { g, outlets } = device();
    g.pos(1, 1, 0, RES, 60, 4, 4); // step 0 = Kick (start state)
    expect(outlets.find((o) => o.n === 0)?.args).toEqual([36, 100, Math.round(stepLengthMs(60) * 0.5)]);
    outlets.length = 0;
    g.gate(1);
    g.pos(2, 1, 0, RES, 174, 4, 4);
    // Length 1.0 fills the step minus a 2 ms gap, so it never touches the next step's note
    // (which may be the same drum; see "hits of the same drum never touch").
    expect(outlets.find((o) => o.n === 0)?.args[2]).toBe(Math.floor(stepLengthMs(174)) - 2);
  });

  it('every note and roll hit has a finite length inside its step (no stuck notes from the device)', () => {
    for (const seed of [1, 1234, 99, 4242]) {
      for (const bpm of [60, 120, 200]) {
        const { g, outlets } = device();
        g.seed(seed);
        g.steps(64);
        g.gate(1);
        for (let i = 0; i < 8; i += 1) g.rollchance(i, 100);
        g.rollcount(4);
        g.rolloffset(0.95);
        g.regenerate();
        outlets.length = 0;
        for (let s = 0; s < 64; s += 1) g.pos(1, 1, s * 120, RES, bpm, 4, 4);
        const len = stepLengthMs(bpm);
        for (const o of outlets.filter((x) => x.n === 0)) {
          const [note, vel, dur] = o.args as number[];
          expect(note).toBeGreaterThanOrEqual(0);
          expect(note).toBeLessThanOrEqual(127);
          expect(vel).toBeGreaterThanOrEqual(1);
          expect(vel).toBeLessThanOrEqual(127);
          expect(dur).toBeGreaterThanOrEqual(1);
          expect(dur).toBeLessThanOrEqual(Math.ceil(len));
        }
        const graces = outlets.filter((x) => x.n === 1);
        expect(graces.length).toBeGreaterThan(0);
        for (const o of graces) {
          const [, vel, dur, delay] = o.args as number[];
          expect(vel).toBeGreaterThanOrEqual(1);
          expect(dur).toBeGreaterThanOrEqual(1);
          expect(delay).toBeLessThan(len);
          expect(delay + dur).toBeLessThanOrEqual(Math.ceil(len)); // roll hits end inside the step
        }
      }
    }
  });

  it('hits of the same drum never touch: each ends before the next one of that step starts', () => {
    // Overlapping same-pitch notes get cut or retriggered by Live and instruments (found by the
    // golden-pattern test in Live: docs/dev/LIVE_TEST.md).
    for (const bpm of [60, 120, 200]) {
      for (const count of [1, 2, 3, 4]) {
        for (const offset of [0, 0.5, 0.95]) {
          const { g, outlets } = device();
          g.gate(1);
          for (let i = 0; i < 8; i += 1) g.rollchance(i, 100);
          g.rollcount(count);
          g.rolloffset(offset);
          g.regenerate();
          outlets.length = 0;
          for (let s = 0; s < 16; s += 1) g.pos(1, 1, s * 120, RES, bpm, 4, 4);
          const len = stepLengthMs(bpm);
          // Each step: one main note (outlet 0) followed by its roll hits (outlet 1).
          let hits: { start: number; end: number }[] = [];
          const check = () => {
            for (let i = 0; i + 1 < hits.length; i += 1) {
              // a gap, not just no overlap: a note-off and the next note-on in the same millisecond
              // can arrive in either order, and a late note-off kills the new note
              if (hits[i + 1].start > hits[i].start) expect(hits[i].end, `${bpm} BPM, ${count} hits, offset ${offset}`).toBeLessThan(hits[i + 1].start);
            }
          };
          for (const o of outlets) {
            const a = o.args as number[];
            if (o.n === 0) {
              check();
              hits = [{ start: 0, end: a[2] }];
              expect(a[2], 'main note ends before the next step (which may be the same drum)').toBeLessThan(len);
            } else if (o.n === 1) {
              hits.push({ start: a[3], end: a[3] + a[2] });
              expect(a[2]).toBeGreaterThanOrEqual(1);
              expect(a[3] + a[2], 'roll hit ends before the next step').toBeLessThan(len);
            }
          }
          check();
        }
      }
    }
  });

  it('rest steps and silent drums (note -1) send nothing', () => {
    const { g, outlets } = device();
    for (let i = 0; i < 5; i += 1) g.statenote(i, -1);
    for (let s = 0; s < 16; s += 1) g.pos(1, 1, s * 120, RES, 120, 4, 4);
    expect(outlets.filter((o) => o.n === 0 || o.n === 1)).toEqual([]);
  });

  it('unlocked pattern: a new seed at every loop, and the UI is told to refresh', () => {
    const { g, api, outlets } = device();
    g.seeded(0);
    g.steps(4);
    g.regenerate();
    const first = api.getDev().activeSeed;
    for (let s = 0; s < 9; s += 1) g.pos(1, 1, s * 120, RES, 120, 4, 4);
    expect(api.getDev().activeSeed).not.toBe(first);
    expect(outlets.some((o) => o.n === 2 && o.args[0] === 'refresh')).toBe(true);
  });
});

describe('several copies of the device', () => {
  it('two copies keep their own settings and patterns', () => {
    const a = device();
    const b = device();
    a.g.seed(777);
    a.g.statename(2, 'Hat');
    a.g.regenerate();
    expect(b.api.getDev().seed).toBe(1234);
    expect(b.api.getDev().states[2].name).toBe('Hats');
    expect(Array.from(a.api.getDev().sequence)).not.toEqual(Array.from(b.api.getDev().sequence));
  });

  it('the patch has no objects that share data between copies (send/receive, value, global names)', () => {
    const patcher = readPatcher(parseAmxd(readFileSync(new URL('../Seed Runner.amxd', import.meta.url)))).patcher;
    const shared = /^(s|r|send|receive|value|v|pv|forward|coll|dict|buffer~|table)\b/;
    const texts = patcher.boxes.map((b: { box: { text?: string } }) => b.box.text || '').filter((t: string) => shared.test(t));
    expect(texts).toEqual([]);
  });
});

describe('heavy settings', () => {
  it('8 drums, 512 steps and 32 rules build quickly', () => {
    const { g, api } = device();
    g.numstates(8);
    g.steps(512);
    const names = ['Kick', 'Snare', 'Hats', 'Perc', 'Tom', 'Ride', 'Clap', 'Rest'];
    for (let r = 0; r < 32; r += 1) g.rule(`${names[r % 7]} step % ${(r % 7) + 2} == ${r % 2} x${(r % 5) + 1}`);
    const started = performance.now();
    g.regenerate();
    const ms = performance.now() - started;
    expect(api.getDev().sequence.length).toBe(512);
    expect(api.getDev().rules.length).toBe(32);
    expect(ms).toBeLessThan(50);
  });
});
