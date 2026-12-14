// Phase 4: timing, note output and multi-instance checks that don't need Live.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { loadMaxJs, type Outlet } from './loadMaxJs';

const RES = 480; // Live's ticks per quarter note

/** A wall clock the test moves by hand (the device times a late first tick after Play). */
const clock = { ms: 1_000_000 };
class FakeDate extends Date {
  getTime() {
    return clock.ms;
  }
}

function device() {
  const d = loadMaxJs({ globals: { Date: FakeDate } });
  d.g.loaded();
  d.outlets.length = 0;
  return d;
}

function steps(outlets: Outlet[]) {
  return outlets.filter((o) => o.n === 2 && o.args[0] === 'step').map((o) => o.args[1]);
}

/** The song position each device was last sent, to move the wall clock with the song. */
const lastAt = new WeakMap<object, number>();

/**
 * Song position in ticks (4/4 unless given) as [transport]'s bars, beats, units. The wall
 * clock moves on by the song time since the last tick, as it does in Live.
 */
function at(g: ReturnType<typeof device>['g'], ticks: number, num = 4, den = 4, bpm = 120) {
  const beat = (RES * 4) / den;
  const bar = num * beat;
  const prev = lastAt.get(g);
  if (prev !== undefined && ticks > prev) clock.ms += ((ticks - prev) / RES) * (60000 / bpm);
  lastAt.set(g, ticks);
  g.pos(1 + Math.floor(ticks / bar), 1 + Math.floor((ticks % bar) / beat), ticks % beat, RES, bpm, num, den);
}
const S = 120; // one 1/16 step in ticks
const BAR = 16 * S;

describe('clock: song position to pattern step', () => {
  it('4/4: every 16th is one step, a 16-step pattern starts again each bar', () => {
    const { g, outlets } = device();
    for (let t = 0; t <= BAR; t += 4 * S) at(g, t);
    expect(steps(outlets)).toEqual([0, 4, 8, 12, 0]);
  });

  it('3/4: steps keep counting across bars (bar 2 = step 12)', () => {
    const { g, outlets } = device();
    for (let i = 0; i <= 13; i++) at(g, i * S, 3, 4);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it('7/8: eighth-note beats are two 16th steps (bar 2 = step 14)', () => {
    const { g, outlets } = device();
    for (let i = 0; i <= 15; i++) at(g, i * S, 7, 8);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it('follows Rate: at 1/8 a bar of 4/4 is 8 steps', () => {
    const { g, outlets } = device();
    g.rate(8);
    for (let t = 0; t <= 4 * S; t += 2 * S) at(g, t);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('ignores repeated ticks for the same step', () => {
    const { g, outlets } = device();
    at(g, 0);
    at(g, 30);
    at(g, 59);
    expect(steps(outlets)).toEqual([0]);
  });

  it('a dropped tick does not move the pattern', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    for (const t of [0, S, 3 * S, 4 * S]) at(g, t); // step 2 never arrived
    expect(steps(outlets)).toEqual([0, 1, 3, 4]);
  });

  it('a tick more than half a step late still plays its step, and the next follows', () => {
    const { g, outlets } = device();
    for (const t of [0, S, 2 * S + 61, 3 * S, 4 * S]) at(g, t, 4, 4, 400);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4]);
  });

  it('a tick a little early plays its step once', () => {
    const { g, outlets } = device();
    for (const t of [0, S, 2 * S - 5, 3 * S]) at(g, t);
    expect(steps(outlets)).toEqual([0, 1, 2, 3]);
  });

  it('a long stall while playing keeps the grid (no Play is guessed)', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    for (let i = 0; i < 32; i++) at(g, i * S);
    for (const i of [34, 35, 36]) at(g, i * S); // 2 ticks lost in a stall
    expect(steps(outlets).slice(-3)).toEqual([10, 11, 0]);
  });

  it('odd meter at Rate 1/4: ticks on the song grid or the bar grid both count every step', () => {
    for (const ticks of [[0, 480, 960, 1440, 1920, 2400], [0, 480, 960, 1440, 1680, 2160]]) {
      const { g, outlets } = device();
      g.rate(4);
      for (const t of ticks) at(g, t, 7, 8);
      expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('a Rate change with one late tick at the old Rate plays nothing early', () => {
    const { g, outlets } = device();
    for (let i = 0; i <= 5; i++) at(g, i * S);
    g.rate(4);
    at(g, 720); // the old 1/16 tick, half a quarter after the last one
    at(g, 960);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5, 2]);
  });

  it('changing Rate while playing keeps the pattern in place', () => {
    const { g, outlets } = device();
    at(g, 0);
    at(g, S);
    g.rate(8);
    at(g, 2 * S); // 1/8 step 1
    at(g, 4 * S);
    expect(steps(outlets)).toEqual([0, 1, 1, 2]);
  });

  it('a repeated tick right after a Rate change is not taken for a jump back', () => {
    const { g, outlets } = device();
    for (let i = 0; i <= 9; i++) at(g, i * S); // 1/16 steps 0..9
    g.rate(4);
    at(g, 9 * S + 2); // the same tick again (double bang), 2 ticks later
    expect(steps(outlets)).toHaveLength(10);
    at(g, 12 * S); // next quarter
    expect(steps(outlets).at(-1)).toBe(3);
  });

  it('Reset (init) while playing keeps playing in place', () => {
    const { g, outlets } = device();
    g.rate(8);
    for (let t = 0; t <= 6 * S; t += 2 * S) at(g, t);
    g.init();
    at(g, 7 * S);
    at(g, 8 * S);
    expect(steps(outlets).slice(-2)).toEqual([7, 8]);
  });
});

describe('clock: Play starts the pattern from step 1', () => {
  /** Live's transport observer: Play from `startTicks`, or Stop. */
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  const stop = (g: ReturnType<typeof device>['g']) => g.transportChanged(0);

  it('Play from the song start plays step 1 first', () => {
    const { g, outlets } = device();
    play(g);
    for (let i = 0; i < 3; i++) at(g, i * S);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('Play from a later bar starts at step 1, whatever the pattern length', () => {
    const { g, outlets } = device();
    g.steps(12); // bar 5 is song step 64, which is step 4 of a 12-step pattern counted from bar 1
    g.regenerate();
    play(g);
    for (let i = 0; i < 3; i++) at(g, 4 * BAR + i * S);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('Play from inside a bar keeps the bar grid: beat 3 is step 9, 5.1.3 is step 3', () => {
    const a = device();
    a.g.steps(12);
    a.g.regenerate();
    play(a.g, 4 * BAR + 8 * S);
    for (const i of [8, 9]) at(a.g, 4 * BAR + i * S);
    expect(steps(a.outlets)).toEqual([8, 9]);
    const b = device();
    play(b.g, 4 * BAR + 2 * S);
    for (const i of [2, 3, 4]) at(b.g, 4 * BAR + i * S);
    expect(steps(b.outlets)).toEqual([2, 3, 4]);
  });

  it('Stop, then Play from the start again at once: step 1 plays again', () => {
    const { g, outlets } = device();
    g.rate(4);
    play(g);
    at(g, 0);
    stop(g);
    play(g);
    at(g, 0);
    at(g, 480);
    expect(steps(outlets)).toEqual([0, 0, 1]);
  });

  it('Stop mid-song, then Play from the start: the pattern starts over', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    play(g);
    for (let i = 0; i < 7; i++) at(g, 2 * BAR + i * S);
    stop(g);
    outlets.length = 0;
    play(g);
    at(g, 0);
    at(g, S);
    expect(steps(outlets)).toEqual([0, 1]);
  });

  it('a late first tick after Play plays the step where Play started, then keeps the grid', () => {
    const { g, outlets } = device();
    g.tempo(174);
    play(g);
    clock.ms += 500;
    at(g, 696, 4, 4, 174); // first tick 500 ms late, past the first beat
    at(g, 720, 4, 4, 174);
    at(g, 840, 4, 4, 174);
    expect(steps(outlets)).toEqual([0, 6, 7]);
  });

  it('a loop back to the loop start starts the pattern over', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    play(g);
    for (let i = 0; i < 16; i++) at(g, 2 * BAR + i * S);
    at(g, 2 * BAR); // loop wraps to bar 3
    at(g, 2 * BAR + S);
    expect(steps(outlets).slice(-4)).toEqual([2, 3, 0, 1]);
  });

  it('a loop that starts just after a bar line plays the step it lands on', () => {
    const { g, outlets } = device();
    play(g);
    for (let i = 0; i < 8; i++) at(g, 2 * BAR + i * S);
    at(g, 2 * BAR + 2 * S); // loop wraps to 3.1.3
    expect(steps(outlets).slice(-2)).toEqual([7, 2]);
  });

  it('without the transport observer the first tick still counts from its bar', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    for (let i = 0; i < 3; i++) at(g, 4 * BAR + i * S);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('the observer firing while already playing changes nothing', () => {
    const { g, outlets } = device();
    play(g);
    at(g, 0);
    at(g, S);
    play(g); // Live calls the observer when it is set up
    at(g, 2 * S);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('the start note of step 1 sounds on every Play', () => {
    const { g, outlets } = device();
    play(g);
    at(g, 0);
    stop(g);
    play(g);
    at(g, 0);
    const kicks = outlets.filter((o) => o.n === 0 && o.args[0] === 36);
    expect(kicks.length).toBe(2);
  });

  it('reads Play and Stop from the is_playing observer', () => {
    const watchers: { cb: (a: unknown[]) => void; property: string }[] = [];
    function LiveAPI(this: Record<string, unknown>, a: unknown, path?: string) {
      if (typeof a === 'function') {
        const w = { cb: a as (x: unknown[]) => void, property: '' };
        watchers.push(w);
        Object.defineProperty(this, 'property', { set: (p: string) => (w.property = p), get: () => w.property });
      }
      this.path = path ?? a;
      this.get = () => [];
      this.getcount = () => 0;
      this.id = 0;
    }
    const d = loadMaxJs({ globals: { LiveAPI, Date: FakeDate } });
    d.g.loaded();
    d.outlets.length = 0;
    d.g.steps(12);
    d.g.regenerate();
    const w = watchers.find((x) => x.property === 'is_playing');
    expect(w).toBeDefined();
    w!.cb(['is_playing', 1]);
    clock.ms += 312; // first tick 2.5 steps late
    at(d.g, 4 * BAR + 300);
    at(d.g, 4 * BAR + 3 * S);
    expect(steps(d.outlets)).toEqual([0, 3]);
    w!.cb(['is_playing', 0]);
    w!.cb(['is_playing', 1]);
    at(d.g, 4 * BAR + 3 * S); // Play again from the same step: it plays (Stop cleared the repeat check)
    expect(steps(d.outlets).at(-1)).toBe(3);
    w!.cb(['is_playing', 0]);
    w!.cb(['is_playing', 1]);
    at(d.g, 4 * BAR);
    expect(steps(d.outlets)).toEqual([0, 3, 3, 0]);
  });
});

describe('clock: review round 2', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  const stop = (g: ReturnType<typeof device>['g']) => g.transportChanged(0);

  it("Play's start read a little late still plays step 1 first", () => {
    const a = device();
    a.g.rate(32);
    play(a.g, 48); // read 0.8 step after the bar line
    for (let t = 0; t <= 240; t += 60) at(a.g, t);
    expect(steps(a.outlets)).toEqual([0, 1, 2, 3, 4]);
    const b = device();
    play(b.g, 96);
    for (let t = 0; t <= 3 * S; t += S) at(b.g, t);
    expect(steps(b.outlets)).toEqual([0, 1, 2, 3]);
  });

  it('a tick 3/4 of a step late plays its own step, not the next', () => {
    const { g, outlets } = device();
    for (const t of [0, S, 2 * S + 90, 3 * S, 4 * S]) at(g, t);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4]);
  });

  it('a Rate change near a coarser step edge drops no step', () => {
    for (const [lastI, ticks, want] of [
      [11, [1440, 1920], [3, 4]],
      [7, [960, 1440, 1920], [2, 3, 4]],
    ] as const) {
      const { g, outlets } = device();
      for (let i = 0; i <= lastI; i++) at(g, i * S);
      g.rate(4);
      outlets.length = 0;
      for (const t of ticks) at(g, t);
      expect(steps(outlets)).toEqual(want);
    }
  });

  it('time signature changes keep one count', () => {
    const { g, outlets } = device();
    g.steps(64);
    g.regenerate();
    // 2 bars of 4/4 (32 steps), 2 bars of 7/8 (28 steps), then 4/4 again
    // Live's bars count true bars: bars 1-2 in 4/4, 3-4 in 7/8, 5 in 4/4
    const ticks: [number, number, number][] = [];
    for (let i = 0; i < 32; i++) ticks.push([1 + Math.floor(i / 16), (i % 16) * S, 4]);
    for (let i = 0; i < 28; i++) ticks.push([3 + Math.floor(i / 14), (i % 14) * S, 7]);
    for (let i = 0; i < 2; i++) ticks.push([5, i * S, 4]);
    for (const [bar, inBar, num] of ticks) {
      const den = num === 7 ? 8 : 4;
      const beat = (RES * 4) / den;
      g.pos(bar, 1 + Math.floor(inBar / beat), inBar % beat, RES, 120, num, den);
    }
    expect(steps(outlets)).toEqual(Array.from({ length: 62 }, (_, i) => i));
  });

  it('Play after earlier meter changes starts on the right bar line', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    play(g); // bar 4 of a song with 2 bars 4/4 then 7/8: 3840 + 1680
    g.pos(4, 1, 0, RES, 120, 7, 8);
    g.pos(4, 1, 120, RES, 120, 7, 8);
    expect(steps(outlets)).toEqual([0, 1]);
  });

  it("the observer's call at set-up is ignored (no stale start)", () => {
    const watchers: { cb: (a: unknown[]) => void; property: string }[] = [];
    function LiveAPI(this: Record<string, unknown>, a: unknown, path?: string) {
      if (typeof a === 'function') {
        const w = { cb: a as (x: unknown[]) => void, property: '' };
        watchers.push(w);
        Object.defineProperty(this, 'property', {
          set: (p: string) => {
            w.property = p;
            if (p) w.cb([p, 1]); // Live calls back at once with the current value
          },
          get: () => w.property,
        });
      }
      this.path = path ?? a;
      this.get = (p: string) => (p === 'current_song_time' ? [28.5] : []); // stale: 7.4.3
      this.getcount = () => 0;
      this.id = 0;
    }
    const d = loadMaxJs({ globals: { LiveAPI } });
    d.g.loaded(); // loaded while Live plays
    d.outlets.length = 0;
    d.g.steps(12);
    d.g.regenerate();
    at(d.g, 7 * BAR + 3 * S);
    at(d.g, 7 * BAR + 4 * S);
    expect(steps(d.outlets)).toEqual([3, 4]);
    d.g.notifydeleted();
    expect(watchers.every((w) => w.property === '')).toBe(true);
  });

  it('a first tick 0.75 to 1 step late still plays step 1 when Play started on the bar', () => {
    for (const off of [90, 100, 115]) {
      const { g, outlets } = device();
      play(g);
      clock.ms += (off / S) * 125; // the tick is `off` ticks late, at 120 BPM
      for (let i = 0; i < 3; i++) at(g, i * S + off);
      expect(steps(outlets)).toEqual([0, 1, 2]);
    }
  });

  it('a late first tick repeated plays the downbeat once and the next step on time', () => {
    const { g, outlets } = device();
    play(g);
    clock.ms += 125;
    at(g, S); // late by a step
    at(g, S); // the same tick again
    at(g, 2 * S);
    expect(steps(outlets)).toEqual([0, 2]);
  });
});

describe('clock: review round 4 (meter changes, one frame)', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  const stop = (g: ReturnType<typeof device>['g']) => g.transportChanged(0);
  /** Live's bars: meters[i] = [num, den] of bar i + 1. One 16th tick: [bar, beat, units, num, den]. */
  function ticksOf(meters: [number, number][], fromBar: number, toBar: number) {
    const out: [number, number, number, number, number][] = [];
    for (let b = fromBar; b <= toBar; b++) {
      const [num, den] = meters[b - 1];
      const beat = (RES * 4) / den;
      for (let t = 0; t < num * beat; t += S) out.push([b, 1 + Math.floor(t / beat), t % beat, num, den]);
    }
    return out;
  }
  const send = (g: ReturnType<typeof device>['g'], ts: [number, number, number, number, number][]) =>
    ts.forEach(([b, bt, u, n, d]) => g.pos(b, bt, u, RES, 120, n, d));
  const song: [number, number][] = [[4, 4], [4, 4], [7, 8], [7, 8], [4, 4], [4, 4], [4, 4]];

  it('Play on a bar line after earlier meter changes starts at step 1', () => {
    for (const bar of [3, 5, 6]) {
      const { g, outlets } = device();
      g.steps(12);
      g.regenerate();
      play(g);
      send(g, ticksOf(song, bar, bar).slice(0, 4));
      expect(steps(outlets)).toEqual([0, 1, 2, 3]);
    }
  });

  it('a loop over a meter change starts over at the loop start', () => {
    const { g, outlets } = device();
    g.steps(64);
    g.regenerate();
    play(g);
    send(g, ticksOf(song, 1, 4)); // 4/4 4/4 7/8 7/8 = 60 steps
    send(g, ticksOf(song, 1, 1).slice(0, 2)); // wrap to bar 1
    expect(steps(outlets).slice(-4)).toEqual([58, 59, 0, 1]);
  });

  it('a loop from 4/4 bars into 7/8 and back keeps counting with no restart inside', () => {
    const { g, outlets } = device();
    g.steps(12);
    g.regenerate();
    play(g);
    for (let pass = 0; pass < 3; pass++) send(g, ticksOf(song, 1, 7));
    const all = steps(outlets);
    const pass = 32 + 28 + 48; // steps in bars 1-7
    expect(all.length).toBe(3 * pass);
    for (let p = 0; p < 3; p++) expect(all.slice(p * pass, (p + 1) * pass)).toEqual(Array.from({ length: pass }, (_, i) => i % 12));
  });

  it('a late or dropped first tick in the new meter keeps the grid', () => {
    for (const mangle of ['late', 'drop'] as const) {
      const { g, outlets } = device();
      g.steps(64);
      g.regenerate();
      play(g);
      send(g, ticksOf(song, 1, 2));
      const bar3 = ticksOf(song, 3, 3);
      if (mangle === 'late') bar3[0] = [3, 1, 100, 7, 8];
      else bar3.shift();
      send(g, bar3);
      const want = Array.from({ length: 46 }, (_, i) => i).filter((i) => mangle === 'late' || i !== 32);
      expect(steps(outlets)).toEqual(want);
    }
  });

  it('Stop clears the frame: Play in a 7/8 bar after 4/4 bars starts at step 1', () => {
    const { g, outlets } = device();
    play(g);
    send(g, ticksOf(song, 1, 2));
    stop(g);
    outlets.length = 0;
    play(g);
    send(g, ticksOf(song, 4, 4).slice(0, 3));
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });
});

describe('clock: review round 5', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  const stop = (g: ReturnType<typeof device>['g']) => g.transportChanged(0);
  /** One 16th tick at 120 BPM in Live's bar numbers, the wall clock moving with it. */
  const tick = (g: ReturnType<typeof device>['g'], bar: number, i: number, num = 4, den = 4) => {
    const beat = (RES * 4) / den;
    g.pos(bar, 1 + Math.floor((i * S) / beat), (i * S) % beat, RES, 120, num, den);
    clock.ms += 125;
  };

  it('a bar cut short by a time signature marker inside it keeps one count', () => {
    const { g, outlets } = device();
    g.steps(32);
    g.regenerate();
    outlets.length = 0;
    play(g);
    for (let i = 0; i < 16; i++) tick(g, 1, i);
    for (let i = 0; i < 8; i++) tick(g, 2, i); // bar 2 ends after 2 beats; Live still says 4/4
    for (let i = 0; i < 4; i++) tick(g, 3, i, 7, 8);
    expect(steps(outlets)).toEqual([...Array(28).keys()]);
  });

  it('a stall over a bar line still keeps the full bar', () => {
    const { g, outlets } = device();
    g.steps(32);
    g.regenerate();
    outlets.length = 0;
    play(g);
    for (let i = 0; i < 14; i++) tick(g, 1, i);
    clock.ms += 2 * 125; // two ticks lost
    tick(g, 2, 0);
    expect(steps(outlets).slice(-2)).toEqual([13, 16]);
  });

  it('Rate 1/32 to 1/16: the old Rate\'s last tick half a step on plays nothing early', () => {
    const { g, outlets } = device();
    g.rate(32);
    for (let t = 0; t <= 240; t += 60) at(g, t); // 32nd steps 0..4
    g.rate(16);
    outlets.length = 0;
    at(g, 300); // the old metro's next 32nd
    for (let t = 360; t <= 720; t += S) at(g, t);
    expect(steps(outlets)).toEqual([3, 4, 5, 6]);
  });

  it('an on-time first tick a little after the Play callback at a fast tempo plays step 1', () => {
    const { g, outlets } = device();
    g.rate(32); // 300 BPM: a step is 25 ms
    play(g);
    clock.ms += 20; // observer and audio latency
    g.pos(5, 1, 0, RES, 300, 4, 4);
    g.pos(5, 1, 60, RES, 300, 4, 4);
    expect(steps(outlets)).toEqual([0, 1]);
  });

  it('a count-in: bars before 1 play nothing, and bar 1 is step 1', () => {
    const { g, outlets } = device();
    play(g);
    for (const b of [-1, 0]) for (let i = 0; i < 16; i++) tick(g, b, i);
    for (let i = 0; i < 2; i++) tick(g, 1, i);
    expect(steps(outlets)).toEqual([0, 1]);
  });

  it('a count-in without ticks: a first tick a whole bar after Play is not late', () => {
    const { g, outlets } = device();
    play(g);
    clock.ms += 2000; // one bar of count-in at 120 BPM
    for (let i = 0; i < 3; i++) tick(g, 1, i);
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });

  it('a stray tick after Stop does not stop the next Play catching up a late first tick', () => {
    const { g, outlets } = device();
    play(g);
    for (let i = 0; i < 4; i++) tick(g, 1, i);
    stop(g);
    tick(g, 1, 4); // the last tick, handled after the Stop
    clock.ms += 3000;
    outlets.length = 0;
    play(g);
    clock.ms += 125; // the first tick a step late
    g.pos(1, 1, S, RES, 120, 4, 4);
    tick(g, 1, 2);
    expect(steps(outlets)).toEqual([0, 2]);
  });

  it('odd meter at Rate 1/4: an early first tick at the bar line counts as the next bar', () => {
    const { g, outlets } = device();
    g.rate(4); // 7/8 is 3.5 quarters
    play(g);
    g.pos(1, 7, 230, RES, 120, 7, 8); // 10 ticks before bar 2
    g.pos(2, 1, 0, RES, 120, 7, 8);
    clock.ms += 500;
    g.pos(2, 3, 0, RES, 120, 7, 8);
    expect(steps(outlets)).toEqual([0, 1]);
  });
});

describe('clock: review round 6', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  /** A 4/4 16th tick at 120 BPM, then the wall clock moves one step. */
  const tick = (g: ReturnType<typeof device>['g'], bar: number, i: number) => {
    g.pos(bar, 1 + Math.floor(i / 4), (i % 4) * S, RES, 120, 4, 4);
    clock.ms += 125;
  };
  const long = (g: ReturnType<typeof device>['g']) => {
    g.steps(64);
    g.regenerate();
  };

  it('a tick 0.3 of a step early after an on-time one still plays its step', () => {
    const { g, outlets } = device();
    for (let i = 0; i < 8; i++) at(g, i === 5 ? 5 * S - 36 : i * S);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('a locate into the middle of the next bar keeps the bar grid', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    for (let i = 0; i < 16; i++) tick(g, 1, i);
    for (let i = 0; i < 5; i++) tick(g, 2, i); // 2.2.1
    tick(g, 3, 5); // locate to 3.2.2
    tick(g, 3, 6);
    expect(steps(outlets).slice(-2)).toEqual([37, 38]);
  });

  it('a Rate change near a bar line keeps the full bar', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    for (let i = 0; i < 16; i++) tick(g, 1, i);
    for (let i = 0; i < 14; i++) tick(g, 2, i); // last 16th: 2.4.3
    g.rate(8);
    clock.ms += 250; // the first 1/8 tick, on the bar line 1.5 eighths on
    g.pos(3, 1, 0, RES, 120, 4, 4);
    clock.ms += 250;
    g.pos(3, 1, 240, RES, 120, 4, 4);
    expect(steps(outlets).slice(-2)).toEqual([16, 17]);
  });

  it('a count-in with a Play callback a little late: bar 1 is step 1', () => {
    for (const lateMs of [20, 40]) {
      const { g, outlets } = device();
      play(g);
      clock.ms += 2000 - lateMs; // one bar of count-in, minus the callback's delay
      for (let i = 0; i < 3; i++) tick(g, 1, i);
      expect(steps(outlets)).toEqual([0, 1, 2]);
    }
  });
});

describe('clock: review round 7', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  const long = (g: ReturnType<typeof device>['g']) => {
    g.steps(64);
    g.regenerate();
  };

  it('odd meter at Rate 1/4: a bar line tick a few ticks off still plays its step', () => {
    for (const off of [2, 6, -2, -6]) {
      const { g, outlets } = device();
      long(g);
      g.rate(4);
      outlets.length = 0;
      play(g);
      const bar = 1680; // 7/8
      const ticks = [0, 480, 960, 1440, bar + off, bar + 480, bar + 960, bar + 1440, 2 * bar + off, 2 * bar + 480];
      let last = 0;
      for (const t of ticks) {
        clock.ms += ((t - last) / RES) * 500;
        last = t;
        const b = Math.floor(t / bar);
        g.pos(b + 1, 1 + Math.floor((t - b * bar) / 240), (t - b * bar) % 240, RES, 120, 7, 8);
      }
      expect(steps(outlets), `off ${off}`).toEqual([...Array(10).keys()]);
    }
  });

  it('an early tick at a bar cut one step short keeps one count', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    const ts: [number, number][] = [];
    for (let i = 0; i < 16; i++) ts.push([1, i * S]);
    for (let i = 0; i < 15; i++) ts.push([2, i * S]); // bar 2 is 15 steps long
    ts.push([2, 15 * S - 24]); // bar 3's first tick, a fifth of a step early
    ts.push([3, S], [3, 2 * S]);
    for (const [b, t] of ts) {
      g.pos(b, 1 + Math.floor(t / RES), t % RES, RES, 120, 4, 4);
      clock.ms += 125;
    }
    expect(steps(outlets)).toEqual([...Array(34).keys()]);
  });

  it('3/8 at Rate 1/4: a first tick one step late still plays step 1 first', () => {
    const { g, outlets } = device();
    g.rate(4);
    play(g);
    clock.ms += 510;
    g.pos(1, 3, 0, RES, 120, 3, 8); // one quarter into the bar
    clock.ms += 500;
    g.pos(2, 2, 0, RES, 120, 3, 8);
    expect(steps(outlets)).toEqual([0, 2]);
  });
});

describe('clock: review round 8', () => {
  const play = (g: ReturnType<typeof device>['g']) => g.transportChanged(1);
  /** 4/4 song ticks at 120 BPM; the wall clock moves with song time. */
  const ticksAt = (g: ReturnType<typeof device>['g'], ts: number[]) => {
    let last = ts[0];
    for (const t of ts) {
      clock.ms += ((t - last) / RES) * 500;
      last = t;
      g.pos(1 + Math.floor(t / BAR), 1 + Math.floor((t % BAR) / RES), t % RES, RES, 120, 4, 4);
    }
  };
  const long = (g: ReturnType<typeof device>['g']) => {
    g.steps(64);
    g.regenerate();
  };

  it('an early tick a quarter step before a bar line, then the bar line tick: no extra step', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    const ts = [...Array(16).keys()].map((i) => i * S);
    ticksAt(g, [...ts, 1890, 1920, 2040, 2160]);
    expect(steps(outlets)).toEqual([...Array(19).keys()]);
  });

  it('Rate 1/32 to 1/8 just before a bar line: the old Rate\'s last tick adds no step', () => {
    const { g, outlets } = device();
    long(g);
    g.rate(32);
    outlets.length = 0;
    play(g);
    ticksAt(g, [...Array(31).keys()].map((i) => i * 60));
    g.rate(8);
    outlets.length = 0;
    ticksAt(g, [1800, 1860, 1920, 2160, 2400]);
    expect(steps(outlets)).toEqual([8, 9, 10]);
  });

  it('odd meters: a tick a little early before a bar line half a step on loses no step', () => {
    for (const [num, den, rate] of [[7, 8, 4], [5, 8, 4], [3, 8, 4], [7, 16, 8]]) {
      for (const early of [1, 2, 6]) {
        const { g, outlets } = device();
        long(g);
        g.rate(rate);
        outlets.length = 0;
        play(g);
        const beat = (RES * 4) / den;
        const bar = num * beat;
        const step = (RES * 4) / rate;
        const ts: number[] = [];
        for (let b = 0; b < 3; b++) {
          for (let t = 0; t < bar; t += step) ts.push(b * bar + t - (t + step >= bar ? early : 0));
        }
        let last = 0;
        for (const t of ts) {
          clock.ms += ((t - last) / RES) * 500;
          last = t;
          const b = Math.floor(t / bar);
          const inBar = t - b * bar;
          g.pos(b + 1, 1 + Math.floor(inBar / beat), inBar % beat, RES, 120, num, den);
        }
        expect(steps(outlets), `${num}/${den} rate ${rate} early ${early}`).toEqual([...Array(ts.length).keys()]);
      }
    }
  });

  it('a Rate change right after a tick a little early loses no step', () => {
    const { g, outlets } = device();
    long(g);
    g.rate(4);
    outlets.length = 0;
    play(g);
    ticksAt(g, [0, 480, 960, 1440, 1915]); // bar 2's tick 5 ticks early: step 4
    g.rate(8);
    ticksAt(g, [1915, 2157, 2400, 2640]); // 1/8 steps 9, 10, 11
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 9, 10, 11]);
  });

  it('a finer Rate right after a tick a little early loses no step', () => {
    const { g, outlets } = device();
    long(g);
    g.rate(4);
    outlets.length = 0;
    play(g);
    ticksAt(g, [0, 480, 960, 1440, 1860]); // bar 2's tick 60 ticks early: step 4
    g.rate(16);
    ticksAt(g, [1860, 2040, 2160]); // 1/16 steps 17, 18
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 17, 18]);
  });

  it('a finer Rate right after a late tick loses no step', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    ticksAt(g, [...Array(16).keys()].map((i) => i * S).concat([1965])); // step 16, 45 ticks late
    g.rate(32);
    outlets.length = 0;
    ticksAt(g, [1965, 1980, 2040]); // 1/32 steps 33, 34
    expect(steps(outlets)).toEqual([33 % 64, 34 % 64]);
  });

  it('7/8: a finer Rate right after a tick a little early on the step grid replays no step', () => {
    const { g, outlets } = device();
    long(g);
    g.rate(4);
    outlets.length = 0;
    play(g);
    const bar = 1680; // the bar line is half a quarter off the step grid
    const send = (ts: number[]) => {
      let last = ts[0];
      for (const t of ts) {
        clock.ms += ((t - last) / RES) * 500;
        last = t;
        const b = Math.floor(t / bar);
        const inBar = t - b * bar;
        g.pos(b + 1, 1 + Math.floor(inBar / 240), inBar % 240, RES, 120, 7, 8);
      }
    };
    send([0, 480, 960, 1440, 1915]); // step 4, 5 ticks early
    g.rate(16);
    send([1915, 2040, 2160]);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 17, 18]);
  });

  it('7/8: a finer Rate right after a tick late on the bar grid loses no step', () => {
    for (const late of [0, 30, 90, 100]) {
      const { g, outlets } = device();
      long(g);
      g.rate(4);
      outlets.length = 0;
      play(g);
      const send = (ts: number[]) => {
        let last = ts[0];
        for (const t of ts) {
          clock.ms += ((t - last) / RES) * 500;
          last = t;
          const b = Math.floor(t / 1680);
          const inBar = t - b * 1680;
          g.pos(b + 1, 1 + Math.floor(inBar / 240), inBar % 240, RES, 120, 7, 8);
        }
      };
      send([0, 480, 960, 1440, 1680, 2160 + late]); // steps 0-5 (bar 2 on the bar grid)
      g.rate(16);
      outlets.length = 0;
      send([2160 + late, 2280, 2400]);
      expect(steps(outlets), `late ${late}`).toEqual([19, 20]);
    }
  });

  it('two Rate changes between ticks after an early tick replay no step', () => {
    const { g, outlets } = device();
    long(g);
    g.rate(4);
    outlets.length = 0;
    play(g);
    ticksAt(g, [0, 480, 960, 1440, 1820]); // 100 ticks early: step 4
    g.rate(32);
    g.rate(4);
    ticksAt(g, [1820, 1920, 2400]);
    expect(steps(outlets)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('Reset (init) right after an early tick replays no step', () => {
    const { g, outlets } = device();
    long(g);
    outlets.length = 0;
    play(g);
    ticksAt(g, [...Array(16).keys()].map((i) => i * S).concat([1915])); // step 16, 5 ticks early
    g.init();
    outlets.length = 0;
    ticksAt(g, [1915, 1920, 2040]);
    expect(steps(outlets)).toEqual([1]); // step 17 of the 16-step pattern Reset makes
  });

  it('a count-in with the Play callback 150 ms late at Rate 1/4: bar 1 is step 1', () => {
    const { g, outlets } = device();
    g.rate(4);
    play(g);
    clock.ms += 2000 - 150;
    for (let i = 0; i < 3; i++) {
      g.pos(1, 1 + i, 0, RES, 120, 4, 4);
      clock.ms += 500;
    }
    expect(steps(outlets)).toEqual([0, 1, 2]);
  });
});

describe('clock: a stale first tick after Play (seen in Live)', () => {
  /** A device with a fake is_playing observer whose Live reports `at` as the song position. */
  type Song = { now: number; start: number; loop?: number; loopStart?: number; loopLength?: number };
  function liveDevice(at: () => unknown, beats: Song = { now: 0, start: 0 }) {
    const song: Record<string, number> = {
      current_song_time: beats.now,
      start_time: beats.start,
      loop: beats.loop ?? 0,
      loop_start: beats.loopStart ?? 0,
      loop_length: beats.loopLength ?? 16,
    };
    const watchers: { cb: (a: unknown[]) => void; property: string }[] = [];
    function LiveAPI(this: Record<string, unknown>, a: unknown, path?: string) {
      if (typeof a === 'function') {
        const w = { cb: a as (x: unknown[]) => void, property: '' };
        watchers.push(w);
        Object.defineProperty(this, 'property', { set: (p: string) => (w.property = p), get: () => w.property });
      }
      this.path = path ?? a;
      this.get = (p: string) => (p in song ? [song[p]] : []);
      this.getcount = () => 0;
      this.call = (fn: string) => (fn === 'get_current_beats_song_time' ? at() : undefined);
      this.id = 0;
    }
    const d = loadMaxJs({ globals: { LiveAPI, Date: FakeDate } });
    d.g.loaded();
    d.g.steps(16);
    d.g.regenerate();
    d.outlets.length = 0;
    const w = watchers.find((x) => x.property === 'is_playing')!;
    return { ...d, play: () => w.cb(['is_playing', 1]), stop: () => w.cb(['is_playing', 0]) };
  }
  const tick = (g: ReturnType<typeof device>['g'], bar: number, t: number) =>
    g.pos(bar, 1 + Math.floor(t / RES), t % RES, RES, 120, 4, 4);

  it('Play from 1.1.1, first tick reports 1.4.1, then 1.1.2: plays step 1 first (the log)', () => {
    const d = liveDevice(() => '1.1.1.0');
    d.play();
    clock.ms += 6;
    tick(d.g, 1, 1440); // stale
    clock.ms += 116;
    tick(d.g, 1, 120);
    clock.ms += 125;
    tick(d.g, 1, 240);
    expect(steps(d.outlets)).toEqual([0, 1, 2]);
  });

  it('a first tick at the Play position is used as is', () => {
    const d = liveDevice(() => ['5.3.1.0']);
    d.play();
    clock.ms += 5;
    tick(d.g, 5, 960);
    clock.ms += 125;
    tick(d.g, 5, 1080);
    expect(steps(d.outlets)).toEqual([8, 9]);
  });

  it('a first tick late by its own time is not stale: the late catch-up still plays Play\'s step', () => {
    const d = liveDevice(() => '5.1.1.0');
    d.play();
    clock.ms += 312; // 2.5 steps late
    tick(d.g, 5, 300);
    clock.ms += 63;
    tick(d.g, 5, 360);
    expect(steps(d.outlets)).toEqual([0, 3]);
  });

  it('reads the position when Max returns it as separate numbers', () => {
    const d = liveDevice(() => [1, 1, 1, 0]);
    d.play();
    clock.ms += 6;
    tick(d.g, 1, 1440);
    clock.ms += 116;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('takes the last bars.beats.sixteenths in a reply with other numbers', () => {
    const d = liveDevice(() => 'id 3 1.1.1.0');
    d.play();
    clock.ms += 6;
    tick(d.g, 1, 1440);
    expect(steps(d.outlets)).toEqual([0]);
  });

  it('latency at a fast Rate does not skip step 1 (1/32, 240 BPM, 29 ms)', () => {
    const d = liveDevice(() => '1.1.1.0');
    d.g.rate(32);
    d.play();
    clock.ms += 29;
    d.g.pos(1, 4, 0, RES, 240, 4, 4);
    clock.ms += 31;
    d.g.pos(1, 1, 60, RES, 240, 4, 4);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('Play mid-step at a coarse Rate: the stale tick lands on the next step, as a real one would (5/8, 1/4)', () => {
    const d = liveDevice(() => '1.1.2.0');
    d.g.rate(4);
    d.play();
    clock.ms += 6;
    d.g.pos(2, 2, 0, RES, 120, 5, 8); // stale
    clock.ms += 494;
    d.g.pos(1, 3, 0, RES, 120, 5, 8); // 480: step 1
    expect(steps(d.outlets)).toEqual([1]);
  });

  it('a first tick behind Play (loop wrap) is used as is', () => {
    const d = liveDevice(() => '4.4.4.100', { now: 15.97, start: 15.97, loop: 1, loopStart: 0, loopLength: 16 });
    d.g.rate(32);
    d.play();
    clock.ms += 20;
    tick(d.g, 1, 0); // wrapped to the loop start
    clock.ms += 62;
    tick(d.g, 1, 60);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('a late stale tick lands on the late step, carried into the next bar', () => {
    const d = liveDevice(() => '1.4.4.0');
    d.play();
    clock.ms += 260; // 2 steps late
    tick(d.g, 3, 960); // stale
    clock.ms += 115;
    tick(d.g, 2, 240);
    expect(steps(d.outlets)).toEqual([15, 2]); // step 18 of a 16-step pattern
  });

  it('a Play position from before Play (where Stop left it) is not trusted', () => {
    // Seen in Live: the callback read 1.2.4 while Play started at 1.1.1.
    const d = liveDevice(() => '1.2.4.19', { now: 1.75, start: 0 });
    d.play();
    clock.ms += 3;
    tick(d.g, 1, 0);
    clock.ms += 125;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('Play from a start marker after where Stop left the playhead: the real first tick is kept', () => {
    const d = liveDevice(() => '3.2.1.0', { now: 9, start: 16 });
    d.play();
    clock.ms += 3;
    tick(d.g, 5, 0);
    clock.ms += 125;
    tick(d.g, 5, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('an unreadable start_time skips the check', () => {
    const d = liveDevice(() => '1.1.1.0', { now: Number.NaN, start: 0 });
    d.play();
    tick(d.g, 1, 1440);
    expect(steps(d.outlets)).toEqual([12]);
  });

  it('a stale tick behind Play (1.4.1 for a Play from 2.1.1) is caught', () => {
    const d = liveDevice(() => '2.1.1.0');
    d.play();
    clock.ms += 5;
    tick(d.g, 1, 1440); // stale, behind Play
    clock.ms += 120;
    tick(d.g, 2, 120);
    clock.ms += 125;
    tick(d.g, 2, 240);
    expect(steps(d.outlets)).toEqual([0, 1, 2]);
  });

  it('Play mid-step at a coarse Rate counts lateness from the first step, not from Play (stale tick)', () => {
    const d = liveDevice(() => '3.1.2.0');
    d.g.rate(4);
    d.play();
    clock.ms += 455; // 0.75 step at 100 BPM to the first step, plus latency
    d.g.pos(3, 4, 0, RES, 100, 4, 4); // stale
    clock.ms += 600;
    d.g.pos(3, 3, 0, RES, 100, 4, 4);
    expect(steps(d.outlets)).toEqual([1, 2]);
  });

  it('Play mid-step at a coarse Rate: a real first tick plays the step after Play, then on', () => {
    const d = liveDevice(() => '3.1.2.0');
    d.g.rate(4);
    d.play();
    clock.ms += 455;
    d.g.pos(3, 2, 0, RES, 100, 4, 4);
    clock.ms += 600;
    d.g.pos(3, 3, 0, RES, 100, 4, 4);
    expect(steps(d.outlets)).toEqual([1, 2]);
  });

  it('a loop start off the bar line: the wrapped first tick is used as is', () => {
    const d = liveDevice(() => '2.1.4.10', { now: 4.77, start: 4.77, loop: 1, loopStart: 0.5, loopLength: 4.5 });
    d.play();
    clock.ms += 20;
    tick(d.g, 1, 240); // wrapped to the loop start, 1.1.3
    clock.ms += 105;
    tick(d.g, 1, 360);
    expect(steps(d.outlets)).toEqual([2, 3]);
  });

  it('a stale tick behind Play with the loop on but Play far from its end is caught', () => {
    const d = liveDevice(() => '2.1.1.0', { now: 4, start: 4, loop: 1, loopStart: 0, loopLength: 32 });
    d.play();
    clock.ms += 5;
    tick(d.g, 1, 1440);
    clock.ms += 120;
    tick(d.g, 2, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('count-in from a start marker mid-bar: the first real tick is kept (1 bar, Rate 1/4)', () => {
    const d = liveDevice(() => '3.3.2.0', { now: 9.25, start: 9.25 });
    d.g.rate(4);
    d.play();
    clock.ms += 2375; // the count-in bar, then to Play's first step
    d.g.pos(3, 4, 0, RES, 120, 4, 4);
    clock.ms += 500;
    d.g.pos(4, 1, 0, RES, 120, 4, 4);
    expect(steps(d.outlets)).toEqual([3, 4]);
  });

  it('a stale tick behind Play on a bar line is caught with the loop off', () => {
    const d = liveDevice(() => '3.2.1.0', { now: 9, start: 9 });
    d.play();
    clock.ms += 5;
    tick(d.g, 1, 0); // stale, on a bar line
    clock.ms += 120;
    tick(d.g, 3, 600);
    expect(steps(d.outlets)).toEqual([4, 5]);
  });

  it('an unreadable loop counts as a possible wrap: a tick behind Play is used as is', () => {
    const d = liveDevice(() => '3.2.1.0', { now: 9, start: 9, loop: Number.NaN });
    d.play();
    clock.ms += 5;
    tick(d.g, 1, 0);
    expect(steps(d.outlets)).toEqual([0]);
  });

  it('a short bar (1/4 at Rate 1/4): a stale tick behind Play is caught until clockStart reads a count-in', () => {
    const d = liveDevice(() => '3.1.1.0', { now: 2, start: 2 });
    d.g.rate(4);
    d.play();
    clock.ms += 300; // under the count-in mark (bar 500 ms, less 60 ms allowance and 30 ms slack)
    d.g.pos(1, 1, 0, RES, 120, 1, 4); // stale
    expect(steps(d.outlets)).toEqual([0]);
    clock.ms += 200;
    d.g.pos(4, 1, 0, RES, 120, 1, 4);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('count-in with Play in a short bar\'s last partial step: the first step is the bar line (3/8, 1/4)', () => {
    const d = liveDevice(() => '3.3.2.0', { now: 7.25, start: 7.25 });
    d.g.rate(4);
    d.play();
    clock.ms += 875; // the count-in bar (750 ms), then 125 ms to the bar line
    d.g.pos(4, 1, 0, RES, 120, 3, 8);
    clock.ms += 500;
    d.g.pos(4, 3, 0, RES, 120, 3, 8);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('a Rate change between Play and its first tick: the loop-end window uses the Rate now', () => {
    const d = liveDevice(() => '4.4.3.48', { now: 15.6, start: 15.6, loop: 1, loopStart: 0, loopLength: 16 });
    d.g.rate(32);
    d.play();
    d.g.rate(8);
    clock.ms += 200;
    d.g.pos(1, 1, 0, RES, 120, 4, 4); // wrapped to the loop start
    clock.ms += 250;
    d.g.pos(1, 1, 240, RES, 120, 4, 4);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('the playhead a few ticks past Play at the callback (1.1.1.008, as logged): a stale tick still plays step 1', () => {
    const d = liveDevice(() => '1.1.1.008', { now: 0.033, start: 0 });
    d.play();
    clock.ms += 4;
    tick(d.g, 1, 1440); // stale
    clock.ms += 120;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('the playhead a few ticks past Play at the callback: a real first tick plays step 1', () => {
    const d = liveDevice(() => [1, 1, 1, 8], { now: 0.033, start: 0 });
    d.play();
    clock.ms += 4;
    tick(d.g, 1, 0);
    clock.ms += 125;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('an advance larger than Play\'s ticks clamps at the bar start: a stale tick plays step 1', () => {
    const d = liveDevice(() => '1.1.1.024', { now: 0.1, start: 0 });
    d.play();
    clock.ms += 4;
    tick(d.g, 1, 1440);
    clock.ms += 120;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('a Play 5 ticks past a step (beyond the rounding slop) starts on the next step', () => {
    const d = liveDevice(() => [1, 1, 1, 2.5], { now: 0, start: 0 });
    d.play();
    clock.ms += 4;
    tick(d.g, 1, 1440); // stale
    clock.ms += 120;
    tick(d.g, 1, 240);
    expect(steps(d.outlets)).toEqual([1, 2]);
  });

  it('a Play 4 ticks past a step (within the rounding slop) counts as on it', () => {
    const d = liveDevice(() => [1, 1, 1, 2], { now: 0, start: 0 });
    d.play();
    clock.ms += 4;
    tick(d.g, 1, 1440); // stale
    clock.ms += 120;
    tick(d.g, 1, 120);
    expect(steps(d.outlets)).toEqual([0, 1]);
  });

  it('a true Play a few ticks past a step: a real first tick on the next step is not late (1/8, 100 BPM)', () => {
    const d = liveDevice(() => [1, 1, 1, 32], { now: 0.125, start: 0 }); // 4 ticks past, read 75 ms on
    d.g.rate(8);
    d.play();
    clock.ms += 220; // the step at 240 is 295 ms after Play, 220 after the callback
    d.g.pos(1, 1, 240, RES, 100, 4, 4);
    clock.ms += 300;
    d.g.pos(1, 2, 0, RES, 100, 4, 4);
    expect(steps(d.outlets)).toEqual([1, 2]);
  });

  it('Stop clears the Play position', () => {
    const d = liveDevice(() => '1.1.1.0');
    d.play();
    d.stop();
    tick(d.g, 1, 1440);
    expect(steps(d.outlets)).toEqual([12]);
  });

  it('an unreadable Play position skips the check', () => {
    const d = liveDevice(() => 'nonsense');
    d.play();
    tick(d.g, 1, 1440);
    expect(steps(d.outlets)).toEqual([12]);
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
