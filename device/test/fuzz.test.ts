/* eslint-disable @typescript-eslint/no-explicit-any */
// Seeded property/fuzz test for markov.js inside the fake Live: random but realistic event
// orders (Set loads, preset recalls, Roll sliders, auto-map, Clip/Write, user clip edits,
// scene inserts, notifydeleted) checked against invariants after every event.
//
// Deterministic: FUZZ_SEED (default 1) and FUZZ_RUNS (default 800). Each failure class is
// shrunk (delta debugging over the event list) and its minimal event list is printed with
// FUZZ_VERBOSE=1.
import { describe, expect, it } from 'vitest';
import { FakeLive } from './fakeLive';
import { deviceObjects, fakePatcher, obj, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

// ---------------------------------------------------------------- PRNG -----------------
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;
const ri = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const shuffle = <T,>(r: Rng, xs: T[]) => {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------------------------------------------------------------- clock + Max Task -------
type TaskEntry = { fn: () => void; due: number; live: boolean; seq: number; owner: Inst; ran: number };
class Clock {
  now = 0;
  seq = 0;
  entries: TaskEntry[] = [];
  harness: { due: number; seq: number; fn: () => void }[] = [];
  /** Runs device Tasks and harness callbacks (slider echoes) in time order up to now + ms. */
  advance(ms: number, onTask: (e: TaskEntry) => void) {
    const end = this.now + ms;
    for (;;) {
      const t = this.entries.filter((e) => e.live && e.due <= end).sort((a, b) => a.due - b.due || a.seq - b.seq)[0];
      const h = this.harness.filter((e) => e.due <= end).sort((a, b) => a.due - b.due || a.seq - b.seq)[0];
      if (!t && !h) break;
      if (h && (!t || h.due < t.due || (h.due === t.due && h.seq < t.seq))) {
        this.harness.splice(this.harness.indexOf(h), 1);
        this.now = Math.max(this.now, h.due);
        h.fn();
      } else {
        this.now = Math.max(this.now, t.due);
        t.live = false;
        t.ran++;
        onTask(t);
      }
    }
    this.now = end;
  }
  later(ms: number, fn: () => void) {
    this.harness.push({ due: this.now + ms, seq: this.seq++, fn });
  }
}

// ---------------------------------------------------------------- kits -------------------
const KITS: { note: number; name: string }[][] = [
  [{ note: 36, name: 'Kick 808' }, { note: 37, name: 'Rim 808' }, { note: 38, name: 'Snare 808' }, { note: 42, name: 'Hihat Closed 808' }],
  [{ note: 48, name: 'Bassdrum' }, { note: 49, name: 'Rimshot' }, { note: 50, name: 'Snaredrum' }, { note: 51, name: 'Closed Hi Hat' }],
  [{ note: 36, name: 'Kick' }, { note: 37, name: 'Snare' }, { note: 38, name: 'Clap' }, { note: 39, name: 'Hihat Closed' }, { note: 40, name: 'Rim' }],
  [{ note: 36, name: 'BD' }, { note: 38, name: 'SD' }],
];
const PAD_NAMES = ['Kick Hard', 'Snare Tight', 'Clap', 'Open Hat', 'Closed Hat', 'Tom Low', 'Perc 1', 'Ride', 'Shaker', 'Kick'];
const WEIRD_NAMES = ['Kick', 'Sn are', 'a,b;c', '36', '1.50', '007', 'Ünï', '-', 'x'.repeat(12), 'Hats', 'Perc'];
const CLIP_NAMES = ['Verse', 'my, odd; name 808', '', 'Runner 1234', '{"x":1}', 'id 5', 'a b c'];

// ---------------------------------------------------------------- events -----------------
type Recall = {
  old: boolean;
  /** "current": the device's own data (undo); "none": no data (a fresh device); else saved data. */
  data: unknown[] | 'current' | 'none';
  raw: number[]; // slider values Live restores (old: 0..1, new: 0..100)
  order: string[]; // 'L' list, 'S<i>' slider, 'D' loaded (Set load), 'R' late Rack (Set load)
  gaps: number[];
  skipEqual: boolean;
  late: { i: number; at: number }[]; // old values Live puts back late (ms after loaded)
  settle: boolean;
  kit?: number;
};
type Ev =
  | { t: 'adv'; ms: number }
  | { t: 'slider'; i: number; v: number }
  | { t: 'recall'; r: Recall }
  | { t: 'reopen'; r: Recall }
  | { t: 'loaded' } | { t: 'init' } | { t: 'regen' } | { t: 'rt' } | { t: 'del' } | { t: 'norack' }
  | { t: 'clip'; on: number } | { t: 'write' } | { t: 'play'; n: number }
  | { t: 'select'; track: number | null; slot: number }
  | { t: 'scene'; at: number }
  | { t: 'delclip'; slot: number }
  | { t: 'replclip'; slot: number; notify: boolean; name: string }
  | { t: 'rename'; slot: number; name: string }
  | { t: 'uadd'; slot: number; pitch: number; time: number }
  | { t: 'udel'; slot: number; k: number }
  | { t: 'umove'; slot: number; k: number; dt: number }
  | { t: 'ulen'; slot: number; mult: number }
  | { t: 'uvel'; slot: number; k: number; v: number }
  | { t: 'undo'; n: number }
  | { t: 'knob'; name: 'gate' | 'velocity' | 'rollcount'; v: number }
  | { t: 'ustart'; slot: number; frac: number }
  | { t: 'steps'; v: number } | { t: 'rate'; v: number } | { t: 'seed'; v: number } | { t: 'lock'; v: number }
  | { t: 'note'; i: number; v: number } | { t: 'nstates'; v: number } | { t: 'sname'; i: number; name: string }
  | { t: 'rack'; kit: number; id: number }
  | { t: 'renamepad'; k: number; name: string } | { t: 'emptypad'; k: number } | { t: 'fillpad'; note: number; name: string };

/** Saved data of a random device (new format, empty clip memory). */
function randomData(r: Rng): unknown[] {
  const d = loadMaxJs();
  d.g.loaded();
  const n = ri(r, 3, 7);
  d.g.numstates(n);
  for (let i = 0; i < n; i++) if (r() < 0.5) d.g.statenote(i, pick(r, [36, 37, 38, 39, 40, 42, 48, 50, 60, -1]));
  for (let k = 0; k < 4; k++) d.g.cell(ri(r, 0, n - 1), ri(r, 0, n - 1), r());
  if (r() < 0.3) d.g.rule('Kick step % 4 == 0 x 2');
  if (r() < 0.5) d.g.statename(ri(r, 0, n - 1), pick(r, WEIRD_NAMES));
  const data = d.api.serialize();
  if (r() < 0.3) data[data.length - 2] = 0; // saved before any Drum Rack mapping
  return data;
}

/** A preset saved from a device that wrote clips in another Set ("Runner 1234" in slots 0-1). */
function foreignData(r: Rng): unknown[] {
  const live = new FakeLive();
  live.slots = [[null, null, null, null, null], [null, null, null, null, null]];
  const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
  d.g.loaded();
  d.g.clipmode(1);
  d.g.steps(pick(r, [8, 24, 32]));
  for (const s of [0, 1]) {
    live.select(0, s);
    d.g.write(1);
  }
  return d.api.serialize();
}

function genRecall(r: Rng, setLoad: boolean, kind: 'old' | 'new' | 'current' | 'none'): Recall {
  const old = kind === 'old';
  const raw = Array.from({ length: 8 }, () =>
    old ? pick(r, [0, 0, 0.4, 0.2, 1, 0.01, 0.5, r()]) : pick(r, [0, 0, 1, 0.5, 40, 100, 70, Math.round(r() * 1000) / 10]));
  const items = Array.from({ length: 8 }, (_, i) => `S${i}`);
  if (kind !== 'none') items.push('L');
  if (setLoad) items.push('D');
  const rackLate = setLoad && r() < 0.3;
  if (rackLate) items.push('R');
  const order = shuffle(r, items);
  return {
    old,
    data: kind === 'old' || kind === 'new' ? (old ? randomData(r).slice(0, -2) : r() < 0.3 ? foreignData(r) : randomData(r)) : kind,
    raw,
    order,
    gaps: order.map(() => pick(r, [0, 0, 5, 40, 120])),
    skipEqual: r() < 0.5,
    late: old && r() < 0.4 ? [{ i: ri(r, 0, 7), at: pick(r, [0, 100, 350, 600]) }] : [],
    settle: r() < 0.6,
    kit: rackLate || r() < 0.5 ? ri(r, 0, KITS.length - 1) : undefined,
  };
}

function genEvent(r: Rng): Ev {
  const slot = ri(r, 0, 4);
  const w = r();
  const choices: (() => Ev)[] = [
    () => ({ t: 'adv', ms: pick(r, [0, 1, 10, 100, 160, 400, 1000, 2500]) }),
    () => ({ t: 'adv', ms: pick(r, [0, 160, 2500]) }),
    () => ({ t: 'slider', i: ri(r, 0, 7), v: pick(r, [0, 0.4, 1, 5, 40, 100, Math.round(r() * 100)]) }),
    () => ({ t: 'recall', r: genRecall(r, false, pick(r, ['old', 'new', 'current'] as const)) }),
    () => ({ t: 'reopen', r: genRecall(r, true, pick(r, ['old', 'new', 'current', 'current'] as const)) }),
    () => ({ t: 'clip', on: r() < 0.8 ? 1 : 0 }),
    () => ({ t: 'write' }), () => ({ t: 'write' }), () => ({ t: 'write' }),
    () => ({ t: 'select', track: pick(r, [0, 0, 0, 0, 1, null]), slot }),
    () => ({ t: 'select', track: 0, slot }),
    () => ({ t: 'scene', at: ri(r, 0, 2) }),
    () => ({ t: 'delclip', slot }),
    () => ({ t: 'replclip', slot, notify: r() < 0.5, name: pick(r, CLIP_NAMES) }),
    () => ({ t: 'rename', slot, name: pick(r, CLIP_NAMES) }),
    () => ({ t: 'uadd', slot, pitch: pick(r, [36, 38, 42, 37, 48, 60, 61]), time: pick(r, [0, 0.25, 1, 2.5, 3.75, 5, 7.5]) }),
    () => ({ t: 'udel', slot, k: ri(r, 0, 40) }),
    () => ({ t: 'umove', slot, k: ri(r, 0, 40), dt: pick(r, [0.125, 1, -0.25]) }),
    () => ({ t: 'uvel', slot, k: ri(r, 0, 40), v: ri(r, 1, 127) }),
    () => ({ t: 'undo', n: ri(r, 1, 3) }), () => ({ t: 'undo', n: 1 }),
    () => ({ t: 'knob', name: 'gate', v: pick(r, [0.05, 0.5, 1, r()]) }),
    () => ({ t: 'knob', name: 'velocity', v: ri(r, 1, 127) }),
    () => ({ t: 'knob', name: 'rollcount', v: ri(r, 1, 4) }),
    () => ({ t: 'ulen', slot, mult: pick(r, [1.5, 2, 4]) }),
    () => ({ t: 'ustart', slot, frac: pick(r, [0, 0.25, 0.5]) }),
    () => ({ t: 'steps', v: pick(r, [4, 8, 16, 24, 32]) }),
    () => ({ t: 'rate', v: pick(r, [4, 8, 16, 32]) }),
    () => ({ t: 'seed', v: pick(r, [1234, 1, 99, ri(r, 0, 9999)]) }),
    () => ({ t: 'lock', v: r() < 0.6 ? 1 : 0 }),
    () => ({ t: 'regen' }), () => ({ t: 'play', n: ri(r, 1, 20) }),
    () => ({ t: 'note', i: ri(r, 0, 6), v: pick(r, [36, 38, 42, 48, 50, 61, -1]) }),
    () => ({ t: 'nstates', v: ri(r, 2, 8) }),
    () => ({ t: 'sname', i: ri(r, 0, 6), name: pick(r, WEIRD_NAMES) }),
    () => ({ t: 'init' }), () => ({ t: 'loaded' }), () => ({ t: 'rt' }),
    () => ({ t: 'rack', kit: ri(r, 0, KITS.length - 1), id: ri(r, 2, 9) }),
    () => ({ t: 'norack' }),
    () => ({ t: 'renamepad', k: ri(r, 0, 5), name: pick(r, PAD_NAMES) }),
    () => ({ t: 'emptypad', k: ri(r, 0, 5) }),
    () => ({ t: 'fillpad', note: pick(r, [36, 38, 41, 42, 44, 46, 49]), name: pick(r, PAD_NAMES) }),
  ];
  void w;
  return pick(r, choices)();
}

export function genRun(seed: number): Ev[] {
  const r = mulberry32(seed);
  const evs: Ev[] = [{ t: 'reopen', r: genRecall(r, true, pick(r, ['old', 'new', 'none'] as const)) }];
  const n = ri(r, 15, 70);
  for (let k = 0; k < n; k++) evs.push(genEvent(r));
  if (r() < 0.4) evs.push({ t: 'del' });
  return evs;
}

// ---------------------------------------------------------------- one device instance ----
type Inst = {
  d: ReturnType<typeof loadMaxJs>;
  objects: FakeObj[];
  deleted: boolean;
  afterDelete: string[];
  tasks: TaskEntry[];
  loadedAt: number;
};

type Violation = { cls: string; detail: string; step: number };

// ---------------------------------------------------------------- the world --------------
export const noteShape = (n: any) => `${n.pitch}@${n.start_time.toFixed(4)}/${n.duration.toFixed(4)}v${n.velocity}`;

class World {
  clock = new Clock();
  live = new FakeLive();
  inst!: Inst;
  v: Violation[] = [];
  step = 0;
  raw: number[] = Array(8).fill(0); // what each Roll slider (Live parameter) holds
  expectedRoll: (number | number[])[] = Array(8).fill(0); // percent; array = any of these
  lastRecallEnd = -1e9;
  lastOldList = -1e9;
  // per clip id: every note the device ever added there, by id, as it was added
  deviceNotes = new Map<number, Map<number, string>>();
  forgot = new Set<number>(); // clips from before a reopen: the record may not know every note
  history: { clips: string; lengthened: number[] }[] = []; // before each change, for Undo
  idsBefore = new Map<number, Map<number, string>>(); // the device's notes as the last reopen found them
  userLengthened = new Set<number>();
  silent = false; // a clip was put over another and Live told nobody
  handNote = false; // a note set by hand since the last mapping
  rollOverlap = false; // the latest recall came while an old preset's roll conversion was open
  dead = false;
  rackIds = 0;

  constructor() {
    this.live.slots = [[null, null, null, null, null], [null, null, null, null, null]];
  }

  fail(cls: string, detail: string) {
    this.v.push({ cls, detail, step: this.step });
  }

  get g() { return this.inst.d.g; }
  get api() { return this.inst.d.api; }
  get dev() { return this.api.getDev(); }

  /** The device's notes in `c` (`ids`) that a clip record in saved `data` covers. */
  savedShapes(data: unknown[] | null, c: FakeClip, ids: Map<number, string>): Map<number, string> {
    const memory = data ? Object.values((this.api.deserialize(data).clipMemory ?? {}) as Record<string, { notes: number[][] }>) : [];
    const same = (v: number[], n: FakeClip['notes'][number]) => v[0] === n.pitch && [n.start_time, n.duration, n.velocity].every((x, k) => Math.abs(v[k + 1] - x) < 1e-3);
    const fits = memory.filter((m) => m.notes.filter((v) => c.notes.some((n) => same(v, n))).length * 2 >= m.notes.length); // as the device: half of them
    return new Map([...ids].filter(([id]) => c.notes.some((n) => n.note_id === id && fits.some((m) => m.notes.some((v) => same(v, n))))));
  }

  safe(label: string, fn: () => void) {
    try {
      fn();
    } catch (e: any) {
      this.fail(`exception`, `${label}: ${e && e.message}`);
    }
  }

  newInstance(): Inst {
    const clock = this.clock;
    const world = this;
    const inst: Inst = { d: null as any, objects: [], deleted: false, afterDelete: [], tasks: [], loadedAt: -1e9 };
    function Task(this: any, fn: () => void) {
      if (inst.deleted) inst.afterDelete.push('new Task');
      this.entry = { fn, due: 0, live: false, seq: 0, owner: inst, ran: 0 } as TaskEntry;
      inst.tasks.push(this.entry);
      clock.entries.push(this.entry);
    }
    Task.prototype.schedule = function (this: any, ms: number) {
      this.entry.due = clock.now + (Number(ms) || 0);
      this.entry.live = true;
      this.entry.seq = clock.seq++;
    };
    Task.prototype.cancel = function (this: any) { this.entry.live = false; };
    const Base = this.live.LiveAPI();
    function LiveAPI(this: any, a: unknown, b?: string) {
      if (inst.deleted) inst.afterDelete.push(`new LiveAPI ${typeof a === 'function' ? b : a}`);
      if (typeof a === 'function') {
        const orig = a as (x: unknown[]) => void;
        const wrapped = (args: unknown[]) => {
          if (inst.deleted) inst.afterDelete.push(`observer ${b}`);
          return orig(args);
        };
        (wrapped as any).__inst = inst;
        return (Base as any).call(this, wrapped, b);
      }
      return (Base as any).call(this, a, b);
    }
    const objects = deviceObjects();
    objects.push(obj('live.text', 'live.text[2]', 'Write'), obj('comment', 'ui_lbl_clipmsg'), obj('live.toggle', 'live.toggle[0]', 'Clip'));
    for (let i = 0; i < 8; i++) {
      const o = objects.find((x) => x.longname === `Roll ${i + 1}`)!;
      const base = o.message;
      o.message = (cmd: unknown, ...args: unknown[]) => {
        base(cmd, ...args);
        if (cmd === 'float' || cmd === 'set') {
          const val = Math.max(0, Math.min(100, Number(args[0])));
          if (inst === world.inst) world.raw[i] = val;
          if (cmd === 'float') {
            // a live.dial outputs what it is sent, right away (Max: synchronous), back into
            // rollchance. HARNESS: this used to come 1 ms later, which let a Reset slip in between.
            if (!inst.deleted) world.safe('slider echo', () => inst.d.g.rollchance(i, val));
          }
        }
      };
    }
    inst.objects = objects;
    inst.d = loadMaxJs({ patcher: fakePatcher(objects), globals: { LiveAPI, Task } });
    return inst;
  }

  runTask(e: TaskEntry) {
    if (e.owner.deleted) e.owner.afterDelete.push('Task ran');
    if (e.owner !== this.inst) return; // an old instance (a reopened Set): checked via afterDelete
    this.guarded('task', () => e.fn());
  }

  adv(ms: number) {
    this.clock.advance(ms, (e) => this.runTask(e));
  }

  deviceTasksPending() {
    return this.inst.tasks.some((t) => t.live) || this.clock.harness.length > 0;
  }

  // ------------------------------------------------------------ clips ------------------
  clipAt(track: number, slot: number) {
    return this.live.slots[track]?.[slot] ?? null;
  }

  firstEmpty(): number {
    return this.live.slots[0].findIndex((c) => !c);
  }

  /** Where Write goes now, as Live has it: {slot} or null (error). */
  expectedTarget(): number | null {
    const h = this.live.highlighted;
    if (h) return h[0] === 0 ? h[1] : null;
    const e = this.firstEmpty();
    return e < 0 ? null : e;
  }

  private own(clipId: number, n: any): boolean {
    return this.deviceNotes.get(clipId)?.get(n.note_id) === noteShape(n);
  }

  /** Runs device code and checks it changed nothing it may not: whatever it does, whenever. */
  guarded(label: string, run: () => void) {
    const before = new Map(this.live.slots.flat().filter((c) => c).map((c) => [c!.id, JSON.parse(JSON.stringify(c))]));
    const order = JSON.stringify(this.live.slots.map((t) => t.map((c) => c?.id ?? 0)));
    const clipMode = this.dev.clipMode;
    const liveBefore = this.api.liveClip();
    this.safe(label, run);
    const liveId = this.api.liveClip();
    let changed = false;
    for (const now of this.live.slots.flat()) {
      if (!now) continue;
      const was = before.get(now.id);
      if (was && JSON.stringify(was) === JSON.stringify(now)) continue;
      changed = true;
      if (now.id !== liveId && now.id !== liveBefore) this.fail('write.otherClip', `${label} changed clip "${now.name}", not the one being written`);
      if (was) this.checkForeign(was, now);
      const known = this.deviceNotes.get(now.id) ?? new Map<number, string>();
      this.deviceNotes.set(now.id, known);
      const mapped = this.api.clipNotes(this.dev).pitches;
      for (const n of now.notes) {
        const old = was?.notes.find((m: any) => m.note_id === n.note_id);
        if (old && this.own(now.id, old)) known.set(n.note_id, noteShape(n)); // Live trimmed the device's own note
        if (old) continue;
        known.set(n.note_id, noteShape(n));
        if (!mapped.includes(n.pitch)) this.fail('write.unmapped', `wrote pitch ${n.pitch}, not in the Map`);
      }
    }
    if (changed && !clipMode) this.fail('write.clipOff', `${label} changed a clip with Clip off`);
    if (changed) this.checkHolds(label, liveId);
    else if (order !== JSON.stringify(this.live.slots.map((t) => t.map((c) => c?.id ?? 0)))) this.fail('write.otherClip', `${label} removed a clip`);
  }

  /** Every note of the user's is as it was, and a clip lengthened by hand keeps its length. */
  checkForeign(was: any, now: any) {
    for (const n of was.notes) {
      if (this.own(was.id, n)) continue;
      const left = now.notes.find((m: any) => m.note_id === n.note_id);
      if (!left || JSON.stringify(left) !== JSON.stringify(n)) this.fail('write.touchedForeign', `${noteShape(n)} in "${was.name}" ${left ? `became ${noteShape(left)}` : 'is gone'}`);
    }
    if (!this.userLengthened.has(now.id)) return;
    if (now.loop_end < was.loop_end - 1e-9 || now.end_marker < was.end_marker - 1e-9) this.fail('write.shrankUserClip', `lengthened clip ${was.loop_end} -> ${now.loop_end}`);
  }

  /** After a write the clip holds the pattern, around the user's notes, and nothing older of the device's. */
  checkHolds(label: string, liveId: number) {
    const clip = this.live.clipById(liveId);
    if (!clip) return;
    const out = this.api.clipNotes(this.dev);
    const at = (n: any) => n.start_time + clip.start_marker;
    const own = clip.notes.filter((n) => this.own(clip.id, n));
    const theirs = clip.notes.filter((n) => !this.own(clip.id, n));
    for (const n of out.notes) {
      if (own.some((m) => m.pitch === n.pitch && Math.abs(m.start_time - at(n)) < 1e-3 && m.velocity === n.velocity)) continue;
      if (theirs.some((m) => m.pitch === n.pitch && m.start_time < at(n) + 2e-3 && m.start_time + m.duration > at(n) - 2e-3)) continue;
      this.fail('write.missingNote', `${label}: pattern note ${noteShape(n)} missing`);
      break;
    }
    if (this.forgot.has(clip.id)) return; // a reopened Set whose record didn't fit: old notes are the user's
    for (const m of own) {
      if (out.notes.some((n: any) => m.pitch === n.pitch && Math.abs(m.start_time - at(n)) < 1e-3 && m.velocity === n.velocity && m.duration < n.duration + 1e-3)) continue;
      this.fail('write.staleDeviceNote', `${label}: ${noteShape(m)} left in "${clip.name}"`);
      break;
    }
  }

  // ------------------------------------------------------------ invariants -------------
  checkAlways() {
    if (this.dead) return;
    const dev = this.dev;
    for (let i = 0; i < 8; i++) {
      const c = dev.rollChance[i];
      if (!(c >= 0 && c <= 1)) this.fail('roll.range', `Roll ${i + 1} chance ${c}`);
    }
    // No outline on Write only while the selected clip is the one being written
    if (!dev.clipMode || this.deviceTasksPending()) return;
    let waiting = true;
    this.safe('clipWaiting', () => { waiting = this.api.clipWaiting(); });
    const h = this.live.highlighted;
    if (waiting || !h || h[0] !== 0) return;
    const clip = this.clipAt(0, h[1]);
    if (clip?.id === this.api.liveClip()) return;
    this.fail(this.silent ? 'info.silentReplace' : 'look.notOutlined', `slot ${h[1]} holds ${clip?.id}, writing ${this.api.liveClip()}`);
  }

  checkQuiet() {
    if (this.dead || this.deviceTasksPending()) return;
    if (this.clock.now - this.lastRecallEnd < 1500) return;
    const dev = this.dev;
    for (let i = 0; i < 8; i++) {
      const got = dev.rollChance[i] * 100;
      const exp = this.expectedRoll[i];
      const opts = Array.isArray(exp) ? exp : [exp];
      if (!opts.some((e) => Math.abs(e - got) < 1e-6)) {
        this.fail(this.rollOverlap ? 'roll.valueOverlap' : 'roll.value', `Roll ${i + 1} is ${+got.toFixed(6)} %, expected ${opts.map((x) => +x.toFixed(6)).join(' or ')}`);
      }
    }
  }

  // ------------------------------------------------------------ auto-map ---------------
  pads(): { note: number; name: string }[] {
    const rack = this.live.rack();
    return rack ? rack.pads!.filter((p) => p.filled).map((p) => ({ note: p.note, name: p.name })) : [];
  }
  padKey() {
    const rack = this.live.rack();
    return rack ? `${rack.id}|${this.pads().map((p) => `${p.note}:${p.name}`).join('|')}` : '';
  }

  kitChange(label: string, mutate: () => void) {
    // the load window ends on the first mapping that finds filled pads, or after 10 s
    // (a restore settling in the same moment maps saved data its own way: see list())
    // (a note moved by hand takes its pad's name when it is saved, 250 ms later: the names below
    // are only known once that is done)
    const windowClosed = this.dev.ready && !this.api.inLoadWindow() && !this.deviceTasksPendingOfKind() && this.clock.now - this.lastRecallEnd >= 200 && this.clock.now - this.lastHandNote > 250;
    const keyBefore = this.padKey();
    const states = this.dev.states.map((s: any) => ({ ...s }));
    this.heldWith.add(this.heldKey(keyBefore, states));
    this.safe(label, mutate);
    this.adv(200); // settle Task (150 ms)
    if (!windowClosed || this.dead) return;
    const keyAfter = this.padKey();
    const pads = this.pads();
    const got = this.dev.states.map((s: any) => s.note);
    let exp = states.map((s: any) => s.note);
    // Notes the device already held with these very pads stay (Undo of a kit swap).
    const heldBefore = this.heldWith.has(this.heldKey(keyAfter, states)) && JSON.stringify(got) === JSON.stringify(exp);
    this.heldWith.add(this.heldKey(keyAfter, this.dev.states));
    if (!heldBefore && keyAfter !== keyBefore && pads.length && this.live.rack()) {
      exp = this.api.mapNotesToPads(states, pads.map((p) => ({ ...p, id: 0 })), 'change').map((s: any) => s.note);
    }
    if (JSON.stringify(got) !== JSON.stringify(exp)) {
      this.fail('automap.afterWindow', `${label}: notes ${got} expected ${exp}`);
    }
    if (keyAfter !== keyBefore) this.handNote = false;
  }
  lastHandNote = -1e9;
  heldWith = new Set<string>();
  heldKey(pads: string, states: any[]) {
    return `${pads.split('|').slice(1).join('|')}|${states.map((x) => `${x.name}:${x.note}:${x.isRest}`).join('|')}`;
  }
  deviceTasksPendingOfKind() {
    return false;
  }

  // ------------------------------------------------------------ recall / reopen --------
  conv(r: Recall, v: number) {
    return r.old && v > 0 && v <= 1 ? v * 100 : v;
  }

  applyRecall(r: Recall, setLoad: boolean) {
    if (setLoad && this.inst) this.adv(1000); // saving and reopening a Set takes longer than the device's 50 ms settle
    let data: unknown[] | null = null;
    if (r.data === 'current') data = this.api.serialize();
    else if (r.data !== 'none') data = r.data.slice();
    const oldInst = this.inst;
    // a restore while an old preset's roll conversion is still open (within ~800 ms of it)
    this.rollOverlap = !!oldInst && !setLoad && !!this.g.legacyRolls;
    if (setLoad) {
      if (oldInst) {
        this.safe('notifydeleted (reopen)', () => oldInst.d.g.notifydeleted());
        oldInst.deleted = true;
        this.checkDeleted(oldInst, 'reopen');
        this.history = []; // opening a Set empties Live's Undo
        this.idsBefore = new Map();
        // Live gives every clip a new id in a reopened Set
        for (const t of this.live.slots) for (const c of t) if (c) {
          const oldId = c.id;
          c.id = this.live.nextClipId++;
          // The reopened Set knows the device's notes only if its saved data does (data saved
          // now). Otherwise they are the user's, unless the data's record fits them exactly.
          const ids = this.deviceNotes.get(oldId);
          if (ids) this.deviceNotes.set(c.id, r.data === 'current' ? ids : this.savedShapes(data, c, ids));
          if (ids) this.idsBefore.set(c.id, ids);
          this.forgot.add(c.id);
          if (this.userLengthened.has(oldId)) this.userLengthened.add(c.id);
        }
      }
      if (r.kit !== undefined && !r.order.includes('R')) this.live.withRack(KITS[r.kit], 10 + this.rackIds++);
      else if (r.order.includes('R')) this.live.devices = this.live.devices.filter((x) => x.kind !== 'rack');
      this.inst = this.newInstance();
      this.raw = Array(8).fill(0);
    }
    // Data that comes while the Set still loads is the Set's own, its clip record included.
    if (!setLoad && data && this.g.loading()) {
      for (const c of this.live.slots.flat()) {
        const ids = c && this.idsBefore.get(c.id);
        if (c && ids) this.deviceNotes.set(c.id, new Map([...this.savedShapes(data, c, ids), ...(this.deviceNotes.get(c.id) ?? [])]));
      }
    }
    const savedStates = data ? (this.api.deserialize(data).states as any[] | undefined) : undefined;
    const savedMapped = data ? this.api.deserialize(data).notesMapped : false;
    let kitEventInWindow = false;
    let loadedDone = !setLoad;
    let listAfterLoaded = false;
    const ambiguous: boolean[] = [];
    for (let k = 0; k < r.order.length; k++) {
      const item = r.order[k];
      if (item === 'L' && data) {
        if (loadedDone && setLoad) listAfterLoaded = true;
        if (r.old) this.lastOldList = this.clock.now;
        this.safe('list', () => { this.g.inlet = 1; this.g.list(...data!); this.g.inlet = 0; });
      } else if (item === 'D') {
        this.inst.loadedAt = this.clock.now;
        this.safe('loaded', () => this.g.loaded());
        loadedDone = true;
      } else if (item === 'R') {
        kitEventInWindow = true;
        this.safe('late rack', () => { this.live.withRack(KITS[r.kit ?? 0], 10 + this.rackIds++); this.live.fire('devices'); });
      } else if (item[0] === 'S') {
        const i = Number(item.slice(1));
        const v = r.raw[i];
        if (!setLoad && r.skipEqual && v === this.raw[i]) {
          // Live sends no unchanged value. BY DESIGN: on a running device only values that come
          // with the data convert, so a value already there may stay as it is (Undo safety).
          if (r.old && v > 0 && v <= 1) ambiguous[i] = true;
          continue;
        }
        // BY DESIGN: a value of 1 or less that reaches the device before a newer preset's data,
        // while an old preset's conversion is still open, can't be told from an old value.
        if (!r.old && this.g.legacyRolls && v > 0 && v <= 1) ambiguous[i] = true;
        this.raw[i] = v;
        this.safe('slider restore', () => this.g.rollchance(i, v));
      }
      this.adv(r.gaps[k]);
    }
    for (const l of r.late) {
      // Live puts an old value back after the load
      this.adv(l.at);
      this.raw[l.i] = r.raw[l.i];
      this.safe('late slider', () => this.g.rollchance(l.i, r.raw[l.i]));
    }
    this.expectedRoll = r.raw.map((v, i) => (ambiguous[i] ? [v, v * 100] : this.conv(r, v)));
    this.lastRecallEnd = this.clock.now;
    if (!setLoad && data && r.settle && this.live.rack() && this.dev.ready) {
      this.adv(2500);
      const filled = new Set(this.pads().map((p) => p.note));
      const nonRest = this.dev.states.filter((s: any) => !s.isRest && s.note >= 0);
      const off = nonRest.filter((s: any) => !filled.has(s.note));
      if (off.length && nonRest.length <= filled.size) {
        this.fail('automap.recallOnEmptyPads', `recalled data leaves ${off.map((s: any) => `${s.name}=${s.note}`)} on empty pads (pads ${[...filled]})`);
      }
    }
    if (setLoad && r.settle) {
      this.adv(2500);
      // during load, saved notes on filled pads are kept
      const rack = this.live.rack();
      if (savedStates && savedMapped && rack && !kitEventInWindow) {
        const pads = this.pads();
        const filled = new Set(pads.map((p) => p.note));
        const seen = new Set<number>();
        savedStates.forEach((s: any, k: number) => {
          if (s.isRest || !filled.has(s.note) || seen.has(s.note)) return;
          seen.add(s.note);
          const now = this.dev.states[k]?.note;
          if (now !== s.note) this.fail('automap.loadKeeps', `saved note ${s.note} (${s.name}) on a filled pad became ${now}`);
        });
      }
      if (savedStates && rack && listAfterLoaded && !kitEventInWindow) {
        // Spec (V0_2_0_PLAN "Auto-map", When): on load a drum keeps its saved note if its pad is
        // filled, the others map by name; "No match" keeps the note (also on an empty pad).
        const pads = this.pads();
        const exp = pads.length
          ? this.api.mapNotesToPads(this.api.deserialize(data!).states, pads.map((p) => ({ ...p, id: 0 })), savedMapped ? 'load' : 'change').map((s: any) => s.note)
          : savedStates.map((s: any) => s.note);
        const got = this.dev.states.map((s: any) => s.note);
        if (JSON.stringify(got) !== JSON.stringify(exp)) {
          this.fail('automap.lateDataUnmapped', `data after loaded(): notes ${got} expected ${exp} (pads ${pads.map((p) => p.note)})`);
        }
      }
    }
  }

  // ------------------------------------------------------------ delete -----------------
  checkDeleted(inst: Inst, when: string) {
    const liveTasks = inst.tasks.filter((t) => t.live);
    if (liveTasks.length) {
      const names = liveTasks.map((t) => (t.fn === inst.d.g.showRollsNow ? 'showRollsNow' : t.fn === inst.d.g.finishLegacyRolls ? 'finishLegacyRolls' : 'other'));
      this.fail('delete.taskLive', `${when}: ${names.join(',')} still scheduled after notifydeleted`);
    }
    const obs = this.live.observers.filter((o) => (o.callback as any).__inst === inst);
    if (obs.length) this.fail('delete.observer', `${when}: ${obs.length} observers left (${obs.map((o) => o.property).join(',')})`);
  }

  // ------------------------------------------------------------ apply ------------------
  apply(e: Ev) {
    const L = this.live;
    const clips = L.snapshot();
    if (e.t !== 'undo' && clips !== this.history[this.history.length - 1]?.clips) this.history.push({ clips, lengthened: [...this.userLengthened] });
    const clip0 = (s: number) => this.clipAt(0, s);
    switch (e.t) {
      case 'adv': this.adv(e.ms); break;
      case 'slider': {
        const legacyOpen = this.clock.now - this.lastOldList < 3500;
        this.raw[e.i] = e.v;
        this.safe('rollchance', () => this.g.rollchance(e.i, e.v));
        // a user move of 1 % or less while an old preset converts is ambiguous by design
        this.expectedRoll[e.i] = legacyOpen && e.v > 0 && e.v <= 1 ? [e.v, e.v * 100] : e.v;
        break;
      }
      case 'recall': this.applyRecall(e.r, false); break;
      case 'reopen': this.applyRecall(e.r, true); break;
      case 'loaded': this.inst.loadedAt = this.clock.now; this.safe('loaded', () => this.g.loaded()); break;
      case 'init':
        this.safe('init', () => this.g.init());
        this.rollOverlap = false;
        this.expectedRoll = Array(8).fill(0);
        break;
      case 'regen': this.safe('regenerate', () => this.g.regenerate()); break;
      case 'clip': this.safe('clipmode', () => this.g.clipmode(e.on)); break;
      case 'write':
        this.safe('write', () => this.g.write(1));
        // HARNESS: Write is a Task.schedule(0); it runs on the next scheduler tick, before the
        // user can do anything else (delete the device, reopen the Set, edit a clip).
        this.adv(0);
        break;
      case 'play':
        for (let s = 0; s < e.n; s++) this.safe('pos', () => this.g.pos(1, 1, s * 120, 480, 120, 4, 4));
        break;
      case 'select': this.safe('select', () => L.select(e.track, e.slot)); break;
      case 'scene': {
        // a scene inserted: clips at and below move down one slot; Live selects the new scene
        for (const t of L.slots) t.splice(e.at, 0, null);
        for (const t of L.slots) if (t.length > 8) t.length = 8;
        this.safe('scene insert', () => { if (L.highlighted) L.select(L.highlighted[0], e.at); else L.fire('selected_scene'); });
        break;
      }
      case 'delclip':
        if (clip0(e.slot)) { L.slots[0][e.slot] = null; this.safe('delete clip', () => L.fire('has_clip')); }
        break;
      case 'replclip': {
        const len = pick(mulberry32(e.slot + 7), [2, 4, 8]);
        L.slots[0][e.slot] = {
          id: L.nextClipId++, name: e.name, length: len, start_marker: 0, loop_start: 0, loop_end: len, end_marker: len,
          notes: [36, 38, 60].map((p, k) => ({ pitch: p, start_time: k * 0.5, duration: 0.25, velocity: 90, note_id: L.nextNoteId++ })),
        };
        if (e.notify) this.safe('replace clip', () => L.fire('has_clip'));
        else this.silent = true;
        break;
      }
      case 'rename': { const c = clip0(e.slot); if (c) c.name = e.name; break; }
      case 'uadd': {
        const c = clip0(e.slot);
        if (!c) break;
        const owned = new Set(c.notes.filter((n) => this.own(c.id, n)).map((n) => n.note_id));
        L.addNotes(c, [{ pitch: e.pitch, start_time: e.time + c.start_marker, duration: 0.2, velocity: 77 }]);
        for (const n of c.notes) if (owned.has(n.note_id)) this.deviceNotes.get(c.id)!.set(n.note_id, noteShape(n)); // one it cut short is still the device's
        break;
      }
      case 'udel': {
        const c = clip0(e.slot);
        if (c && c.notes.length) c.notes.splice(e.k % c.notes.length, 1);
        break;
      }
      case 'umove': {
        const c = clip0(e.slot);
        if (c && c.notes.length) {
          const n = c.notes[e.k % c.notes.length];
          n.start_time = Math.max(0, n.start_time + e.dt); // Live keeps the note id
        }
        break;
      }
      case 'uvel': {
        const c = clip0(e.slot);
        if (c && c.notes.length) c.notes[e.k % c.notes.length].velocity = e.v;
        break;
      }
      case 'undo': {
        const back = this.history[this.history.length - e.n];
        const sameScenes = back && JSON.parse(back.clips)[0].length === L.slots[0].length;
        if (!sameScenes) break;
        this.history = this.history.slice(0, -e.n);
        this.userLengthened = new Set(back.lengthened);
        this.safe('undo', () => L.undoTo(back.clips));
        return;
      }
      case 'knob': this.safe(e.name, () => this.g[e.name](e.v)); break;
      case 'ulen': {
        const c = clip0(e.slot);
        if (c) {
          c.loop_end = c.loop_start + (c.loop_end - c.loop_start) * e.mult;
          c.end_marker = c.start_marker + (c.end_marker - c.start_marker) * e.mult;
          c.length = Math.max(c.loop_end, c.end_marker) - c.start_marker;
          this.userLengthened.add(c.id);
        }
        break;
      }
      case 'ustart': {
        const c = clip0(e.slot);
        if (c) {
          const s = Math.round(((c.end_marker - c.start_marker) * e.frac) * 4) / 4;
          if (c.start_marker + s < c.end_marker) {
            c.start_marker += s;
            c.length = Math.max(c.loop_end, c.end_marker) - c.start_marker;
          }
        }
        break;
      }
      case 'steps': this.safe('steps', () => this.g.steps(e.v)); break;
      case 'rate': this.safe('rate', () => this.g.rate(e.v)); break;
      case 'seed': this.safe('seed', () => this.g.seed(e.v)); break;
      case 'lock': this.safe('seeded', () => this.g.seeded(e.v)); break;
      case 'note': this.safe('statenote', () => this.g.statenote(e.i, e.v)); this.handNote = true; this.lastHandNote = this.clock.now; break;
      case 'nstates': this.safe('numstates', () => this.g.numstates(e.v)); break;
      case 'sname': this.safe('statename', () => this.g.statename(e.i, ...String(e.name).split(' '))); break;
      case 'rack': this.kitChange('swap kit', () => { L.swapKit(KITS[e.kit], 10 + this.rackIds++); }); break;
      case 'norack': if (L.rack()) this.kitChange('remove rack', () => { L.devices = L.devices.filter((x) => x.kind !== 'rack'); L.fire('devices'); }); break;
      case 'renamepad': {
        const pads = this.pads();
        if (pads.length) this.kitChange('rename pad', () => L.renamePad(pads[e.k % pads.length].note, e.name));
        break;
      }
      case 'emptypad': {
        const pads = this.pads();
        if (pads.length > 1) this.kitChange('empty pad', () => L.emptyPad(pads[e.k % pads.length].note));
        break;
      }
      case 'fillpad': {
        const rack = L.rack();
        if (rack && !rack.pads![e.note].filled) {
          this.kitChange('fill pad', () => { rack.pads![e.note] = { note: e.note, name: e.name, filled: true }; L.fire('chains'); });
        }
        break;
      }
      case 'rt': this.roundTrip(); break;
      case 'del': {
        const inst = this.inst;
        this.safe('notifydeleted', () => this.g.notifydeleted());
        inst.deleted = true;
        this.checkDeleted(inst, 'delete');
        // Live keeps going: observers fire, time passes
        L.fire('devices'); L.fire('chains'); L.fire('has_clip'); L.fire('selected_scene');
        this.adv(5000);
        if (inst.afterDelete.length) this.fail('delete.ranAfter', [...new Set(inst.afterDelete)].join('; '));
        this.dead = true;
        break;
      }
    }
  }

  /** serialize -> (Max atoms) -> list() on a fresh device gives the same data back. */
  roundTrip() {
    const data = this.api.serialize();
    // pattr hands symbols that look like numbers back as numbers
    const atoms = data.map((x: unknown) => (typeof x === 'string' && x.trim() !== '' && !isNaN(Number(x)) ? Number(x) : x));
    for (const [label, list] of [['exact', data], ['atoms', atoms]] as const) {
      const f = loadMaxJs();
      f.g.inlet = 1;
      try { f.g.list(...list); } catch (e: any) { this.fail('serialize.exception', `${label}: ${e.message}`); continue; }
      const a = f.api.getDev();
      const b = this.dev;
      // pre-v0.2 behaviour, not this stack: a drum named like a number ("1.50", "007") may come
      // back as "1.5" / "7" if pattr really retypes it (unverified in Max). Info only.
      const numName = (st: any[]) => st.map((s: any) => ({ ...s, name: label === 'atoms' && s.name.trim() !== '' && !isNaN(Number(s.name)) ? String(Number(s.name)) : s.name }));
      const numRule = (rs: any[]) => rs.map((x: any) => ({ ...x, state: label === 'atoms' && !isNaN(Number(x.state)) ? String(Number(x.state)) : x.state }));
      const same = JSON.stringify([numName(a.states), a.matrix, numRule(a.rules), a.notesMapped]) === JSON.stringify([numName(b.states), b.matrix, numRule(b.rules), b.notesMapped]);
      if (label === 'atoms' && JSON.stringify(a.states) !== JSON.stringify(b.states)) this.fail('info.numberLikeName', 'a drum named like a number changes after a pattr round trip');
      const strip = (m: any) => JSON.stringify(Object.keys(m).sort().map((k) => [k, m[k].hash, m[k].length, m[k].created, m[k].nameHash, m[k].notes]));
      const memSame = strip(f.api.clipMemory()) === strip(this.api.clipMemory());
      if (!same || !memSame) {
        const diff = a.states.map((s: any, k: number) => (b.states[k] && s.name !== b.states[k].name ? `${b.states[k].name}->${s.name}` : '')).filter(Boolean);
        this.fail(label === 'exact' ? 'serialize.roundTrip' : 'serialize.atomNames', `${!same ? 'data' : 'clip memory'} differs ${diff.join(',')}`);
      }
    }
    // a damaged clip memory never loses the drums (they come before it)
    const memoryStart = data.length - serializeMemoryLength(this.api.clipMemory());
    const cutAt = memoryStart + (this.step % Math.max(1, data.length - memoryStart));
    const damaged = [data.slice(0, cutAt), [...data.slice(0, memoryStart), 2, 'x;y', 3], [...data.slice(0, memoryStart), 1, 0, 5, 4, 1, 7, 99999]];
    for (const list of damaged) {
      const f = loadMaxJs();
      f.g.inlet = 1;
      try { f.g.list(...list); } catch (e: any) { this.fail('serialize.exception', `damaged: ${e.message}`); continue; }
      if (JSON.stringify(f.api.getDev().states) !== JSON.stringify(this.dev.states)) {
        this.fail('serialize.damagedMemory', `damaged clip memory (${list.slice(memoryStart).join(' ')}) lost the drums`);
      }
    }
  }
}

function serializeMemoryLength(slots: Record<string, any>) {
  let n = 1;
  for (const k of Object.keys(slots)) n += 7 + slots[k].notes.length * 4;
  return n;
}

// ---------------------------------------------------------------- run + shrink -----------
export function runEvents(evs: Ev[]): Violation[] {
  const w = new World();
  for (let k = 0; k < evs.length; k++) {
    if (w.dead) break;
    w.step = k;
    w.apply(evs[k]);
    if (w.dead) break;
    w.checkAlways();
    w.checkQuiet();
  }
  if (!w.dead) {
    w.step = evs.length;
    w.adv(5000);
    w.checkAlways();
    w.checkQuiet();
  }
  return w.v;
}

export function shrink(evs: Ev[], cls: string): Ev[] {
  const fails = (xs: Ev[]) => xs.length > 0 && xs[0].t === 'reopen' && runEvents(xs).some((v) => v.cls === cls);
  let cur = evs.slice();
  let n = 2;
  while (cur.length >= 2) {
    const chunk = Math.ceil(cur.length / n);
    let reduced = false;
    for (let i = 1; i < cur.length; i += chunk) {
      const cand = [...cur.slice(0, i), ...cur.slice(i + chunk)];
      if (fails(cand)) { cur = cand; n = Math.max(n - 1, 2); reduced = true; break; }
    }
    if (!reduced) {
      if (chunk <= 1) break;
      n = Math.min(cur.length, n * 2);
    }
  }
  return cur;
}

const RUNS = Number(process.env.FUZZ_RUNS ?? 800);
const SEED = Number(process.env.FUZZ_SEED ?? 1);
const VERBOSE = !!process.env.FUZZ_VERBOSE;

function fuzz() {
  const classes = new Map<string, { count: number; seed: number; detail: string; evs: Ev[] }>();
  for (let k = 0; k < RUNS; k++) {
    const seed = SEED * 100003 + k;
    const evs = genRun(seed);
    let v: Violation[];
    try {
      v = runEvents(evs);
    } catch (e: any) {
      v = [{ cls: 'harness', detail: e.stack, step: -1 }];
    }
    for (const x of v) {
      const c = classes.get(x.cls);
      if (!c) classes.set(x.cls, { count: 1, seed, detail: x.detail, evs });
      else {
        c.count++;
        if (evs.length < c.evs.length) Object.assign(c, { seed, detail: x.detail, evs });
      }
    }
  }
  const report: Record<string, { count: number; seed: number; detail: string; repro?: Ev[] }> = {};
  for (const [cls, c] of classes) {
    report[cls] = { count: c.count, seed: c.seed, detail: c.detail };
    if (VERBOSE && cls !== 'harness') {
      const min = shrink(c.evs, cls);
      report[cls].repro = min;
      const v = runEvents(min).find((x) => x.cls === cls);
      report[cls].detail = v ? v.detail : c.detail;
    }
  }
  return report;
}

describe.skipIf(!!process.env.FUZZ_NO_SUITE)('Seed Runner fuzz (seeded, deterministic)', () => {
  const report = process.env.FUZZ_NO_SUITE ? {} as ReturnType<typeof fuzz> : fuzz();
  if (VERBOSE) {
    const brief = (k: string, v: unknown) => (k === 'data' && Array.isArray(v) ? `[${v.length} items${v.length < 60 ? ': ' + v.join(' ') : ''}]` : v);
    for (const [cls, r] of Object.entries(report)) {
      console.log(`\n### ${cls} (${r.count}x, seed ${r.seed}): ${r.detail}`);
      for (const e of r.repro ?? []) console.log('  ' + JSON.stringify(e, brief));
    }
  }
  // Invariants: these must stay green. The review of PRs #6-#9 found the bugs in the last five
  // groups (it.fails at efd8088); each fix turned its group green.
  const groups: Record<string, string[]> = {
    'no exception escapes a handler': ['exception', 'serialize.exception', 'harness'],
    'roll values stay in range': ['roll.range'],
    'auto-map keeps saved notes during load and maps by name after': ['automap.loadKeeps'],
    'Write touches only its own notes and the target clip': ['write.clipOff', 'write.otherClip', 'write.noClip', 'write.missingNote', 'write.touchedForeign', 'write.unmapped', 'write.shrankUserClip'],
    'serialize round-trips; damaged clip memory keeps the drums': ['serialize.roundTrip', 'serialize.atomNames', 'serialize.damagedMemory'],
    'nothing is left observing after notifydeleted': ['delete.observer'],
    'a slider value that arrives after old data wins over a queued conversion': ['roll.value'],
    'a restore while an old preset still converts gives the right roll': ['roll.valueOverlap'],
    'data restored after loaded() is mapped like a load': ['automap.lateDataUnmapped', 'automap.afterWindow'],
    'the device takes out its own older notes, also after Undo, a preset recall, a rename or a moved scene': ['write.staleDeviceNote'],
    'Write is outlined unless the selected clip is the one being written': ['look.notOutlined'],
    'no roll or Write Task runs after notifydeleted': ['delete.taskLive', 'delete.ranAfter'],
  };
  // Not asserted (by design), printed with FUZZ_VERBOSE=1: info.silentReplace (a clip put over
  // another with no callback from Live: seen at the next change), info.numberLikeName (pre-v0.2: pattr may
  // retype a drum named "1.50"), automap.recallOnEmptyPads (a recall maps by name; a drum whose
  // name matches no pad keeps its note).
  const hits = (cls: string[]) => Object.fromEntries(Object.entries(report).filter(([c]) => cls.includes(c)).map(([c, r]) => [c, `${r.count}x, e.g. seed ${r.seed}: ${r.detail}`]));
  for (const [name, cls] of Object.entries(groups)) {
    it(name, () => {
      expect(hits(cls)).toEqual({});
    });
  }
});
