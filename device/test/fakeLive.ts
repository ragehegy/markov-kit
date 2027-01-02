// A tiny stand-in for Max's LiveAPI over a fake Live Set: one track holding this device and,
// optionally, a Drum Rack. Enough for the device's auto-map code: get, getcount, id, path,
// and observers (`new LiveAPI(callback, path)` + `property`), which fire when set up, as
// Live does: right away by default, or later (`setupLater`, flushed by `flushSetup()`) to
// check the device doesn't depend on when Live calls back. Objects are reached by slot path
// or by "id N" (a pad's id is its Rack's id * 1000 + its note).

export type FakePad = { note: number; name: string; filled: boolean };
export type FakeNote = { note_id: number; pitch: number; start_time: number; duration: number; velocity: number; mute?: number; probability?: number };
export type FakeClip = { id: number; name: string; length: number; start_marker: number; loop_start: number; loop_end: number; end_marker: number; notes: FakeNote[] };
type Observer = { path: string; property: string; callback: (args: unknown[]) => void };

export class FakeLive {
  devices: { id: number; kind: 'self' | 'rack' | 'synth'; pads?: FakePad[] }[] = [{ id: 1, kind: 'self' }];
  observers: Observer[] = [];
  /** Clip slots of this track (0) and another track (1); null = empty. */
  slots: (FakeClip | null)[][] = [[null, null, null], [null, null, null]];
  highlighted: [number, number] | null = [0, 0];
  nextNoteId = 1;
  nextClipId = 300;
  /** create_clip does nothing (Live refused). */
  failCreate = false;
  calls: string[] = [];

  clip(notes: Omit<FakeNote, 'note_id'>[], length = 4, track = 0, slot = 0): this {
    this.slots[track][slot] = {
      id: this.nextClipId++, name: 'mine', length, start_marker: 0, loop_start: 0, loop_end: length, end_marker: length,
      notes: notes.map((n) => ({ ...n, note_id: this.nextNoteId++ })),
    };
    return this;
  }

  /** The clip with this id, wherever it is (null = gone). */
  clipById(id: number): FakeClip | null {
    return this.slots.flat().find((c) => c?.id === id) ?? null;
  }

  /** Adds notes as Live does: a note of the same pitch that overlaps a new one is cut short, or goes if it starts inside it. */
  addNotes(clip: FakeClip, notes: Omit<FakeNote, 'note_id'>[]) {
    for (const n of notes) {
      const end = n.start_time + n.duration;
      clip.notes = clip.notes
        .filter((o) => o.pitch !== n.pitch || o.start_time < n.start_time - 1e-6 || o.start_time >= end - 1e-6)
        .map((o) => (o.pitch === n.pitch && o.start_time < n.start_time && o.start_time + o.duration > n.start_time ? { ...o, duration: n.start_time - o.start_time } : o));
      clip.notes.push({ ...n, note_id: this.nextNoteId++ });
    }
  }

  /** A copy of every clip, for undoTo(): Live's Undo brings notes back with the ids they had. */
  snapshot(): string {
    return JSON.stringify(this.slots);
  }

  undoTo(snapshot: string) {
    this.slots = JSON.parse(snapshot);
    this.fire('has_clip');
    this.fire('notes');
  }

  /** The device sits in a rack's chain on track 0 (this_device canonical_parent is a chain). */
  inRack = false;

  /** Selects a clip slot in Live (null = none) and tells the observers, as Live does. */
  select(track: number | null, slot = 0) {
    this.highlighted = track === null ? null : [track, slot];
    this.fire('selected_scene'); // Live can't observe highlighted_clip_slot; the scene changes
  }

  /** Observers' set-up callbacks arrive later, when flushSetup() runs (Live's timing isn't known). */
  setupLater = false;
  private setupQueue: (() => void)[] = [];

  flushSetup() {
    const queue = this.setupQueue;
    this.setupQueue = [];
    for (const fn of queue) fn();
  }

  withRack(pads: { note: number; name: string }[], id = 2): this {
    const all: FakePad[] = Array.from({ length: 128 }, (_, n) => ({ note: n, name: `n${n}`, filled: false }));
    for (const p of pads) all[p.note] = { note: p.note, name: p.name, filled: true };
    this.devices = [...this.devices.filter((d) => d.kind !== 'rack'), { id, kind: 'rack', pads: all }];
    return this;
  }

  rack() {
    return this.devices.find((d) => d.kind === 'rack');
  }

  /** Renames a filled pad (a new sample dropped on it) and fires its name observer. */
  renamePad(note: number, name: string) {
    const rack = this.rack()!;
    rack.pads![note] = { ...rack.pads![note], name };
    const padId = rack.id * 1000 + note;
    for (const o of this.observers.filter((x) => x.property === 'name' && x.path === `id ${padId}`)) o.callback(['name', name]);
  }

  /** Changes a pad and fires observers, as Live does after an edit. */
  emptyPad(note: number) {
    const rack = this.rack()!;
    rack.pads![note] = { note, name: `n${note}`, filled: false };
    this.fire('chains');
  }

  swapKit(pads: { note: number; name: string }[], id: number) {
    this.withRack(pads, id);
    this.fire('devices');
  }

  fire(property: string) {
    for (const o of this.observers.filter((x) => x.property === property)) {
      if (this.observers.includes(o)) o.callback([property]); // skip observers removed meanwhile
    }
  }

  private resolve(path: string): { kind: string; device?: number; pad?: number; track?: number; slot?: number } {
    if (path === 'live_set view') return { kind: 'view' };
    if (this.inRack) {
      const up = /^this_device((?: canonical_parent)+)(.*)$/.exec(path);
      if (up) {
        const depth = up[1].trim().split(' ').length;
        if (depth === 1 && !up[2]) return { kind: 'chain' };
        if (depth === 2 && !up[2]) return { kind: 'rackdevice' };
        if (depth === 3) path = `live_set tracks 0${up[2]}`;
      }
    }
    if (path === 'live_set view highlighted_clip_slot') {
      return this.highlighted ? { kind: 'slot', track: this.highlighted[0], slot: this.highlighted[1] } : { kind: 'none' };
    }
    let s = /^live_set tracks (\d+) clip_slots (\d+)( clip| canonical_parent)?$/.exec(path.replace(/^this_device canonical_parent/, 'live_set tracks 0'));
    if (s) {
      const kind = s[3] === ' clip' ? 'clip' : s[3] === ' canonical_parent' ? 'trackof' : 'slot';
      return { kind, track: Number(s[1]), slot: Number(s[2]) };
    }
    s = /^live_set tracks (\d+)$/.exec(path);
    if (s && s[1] !== '0') return { kind: 'othertrack', track: Number(s[1]) };
    const p = path.replace(/^this_device canonical_parent/, 'track').replace(/^live_set tracks 0/, 'track');
    if (p === 'this_device') return { kind: 'self' };
    const byId = /^id (\d+)$/.exec(p);
    if (byId) {
      const id = Number(byId[1]);
      if (id === 1) return { kind: 'self' };
      const index = this.devices.findIndex((d) => d.id === id);
      if (index >= 0) return { kind: 'device', device: index };
      for (let t = 0; t < this.slots.length; t += 1) {
        const at = this.slots[t].findIndex((c) => c?.id === id);
        if (at >= 0) return { kind: 'clip', track: t, slot: at };
      }
      const owner = this.devices.findIndex((d) => d.id === Math.floor(id / 1000));
      if (owner >= 0 && id % 1000 < 128) return { kind: 'pad', device: owner, pad: id % 1000 };
      return { kind: 'none' };
    }
    if (p === 'track') return { kind: 'track' };
    let m = /^track devices (\d+) drum_pads (\d+)$/.exec(p);
    if (m) return { kind: 'pad', device: Number(m[1]), pad: Number(m[2]) };
    m = /^track devices (\d+)$/.exec(p);
    if (m) return { kind: 'device', device: Number(m[1]) };
    return { kind: 'none' };
  }

  LiveAPI() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const live = this;
    return function LiveAPI(this: Record<string, unknown>, a: unknown, b?: string) {
      const callback = typeof a === 'function' ? (a as (args: unknown[]) => void) : null;
      const path = (callback ? b : (a as string)) || '';
      const where = live.resolve(path);
      const device = where.device !== undefined ? live.devices[where.device] : undefined;
      const byId = where.kind === 'clip' && /^id /.test(path) ? Number(path.slice(3)) : 0; // follows its clip to another slot
      const slotClip = () => (byId ? live.clipById(byId) : where.track !== undefined ? live.slots[where.track][where.slot!] : null);
      this.path = path;
      this.unquotedpath =
        where.kind === 'slot' && path === 'live_set view highlighted_clip_slot'
          ? `live_set tracks ${where.track} clip_slots ${where.slot}`
          : where.kind === 'track' ? 'live_set tracks 0'
            : where.kind === 'chain' ? 'live_set tracks 0 devices 1 chains 0'
              : where.kind === 'rackdevice' ? 'live_set tracks 0 devices 1'
            : where.kind === 'clip' ? `live_set tracks ${where.track} clip_slots ${where.slot} clip`
            : path.replace(/^this_device canonical_parent/, 'live_set tracks 0');
      const trackId = (t: number) => 100 + t;
      this.type =
        where.kind === 'track' || where.kind === 'trackof' || where.kind === 'othertrack' ? 'Track'
          : where.kind === 'chain' ? 'Chain'
            : where.kind === 'rackdevice' ? 'RackDevice'
              : where.kind === 'clip' ? 'Clip'
                : where.kind === 'slot' ? 'ClipSlot'
                  : where.kind === 'device' || where.kind === 'self' ? 'Device'
                    : 'none';
      this.id =
        where.kind === 'self' ? 1
          : where.kind === 'chain' ? 50
            : where.kind === 'rackdevice' ? 60
          : where.kind === 'device' && device ? device.id
            : where.kind === 'track' ? trackId(0)
              : where.kind === 'trackof' ? trackId(where.track!)
                : where.kind === 'slot' ? 200 + where.track! * 10 + where.slot!
                  : where.kind === 'clip' ? (slotClip()?.id ?? 0)
                    : 0;
      this.call = (fn: string, ...args: unknown[]) => {
        live.calls.push(fn);
        const clip = slotClip();
        if (where.kind === 'slot' && fn === 'create_clip') {
          if (live.failCreate) return undefined;
          const length = Number(args[0]);
          live.slots[where.track!][where.slot!] = { id: live.nextClipId++, name: '', length, start_marker: 0, loop_start: 0, loop_end: length, end_marker: length, notes: [] };
          live.fire('has_clip');
          return undefined;
        }
        if (where.kind === 'clip' && clip) {
          if (fn === 'get_notes_extended') {
            const [p0, span, t0, tspan] = args.map(Number);
            const notes = clip.notes.filter((n) => n.pitch >= p0 && n.pitch < p0 + span && n.start_time >= t0 && n.start_time < t0 + tspan);
            return JSON.stringify({ notes });
          }
          if (fn === 'remove_notes_by_id') {
            const ids = args.map(Number);
            clip.notes = clip.notes.filter((n) => !ids.includes(n.note_id));
            live.fire('notes'); // Live calls back inside the device's own write
            return undefined;
          }
          if (fn === 'add_new_notes') {
            const dict = args[0] as { notes: Omit<FakeNote, 'note_id'>[] };
            live.addNotes(clip, dict.notes);
            live.fire('notes');
            return undefined;
          }
        }
        throw new Error(`fake Live: no ${fn} on ${path}`);
      };
      this.set = (prop: string, ...values: unknown[]) => {
        const value = values[values.length - 1];
        if (where.kind === 'view' && prop === 'highlighted_clip_slot') {
          const id = Number(value) - 200;
          live.select(Math.floor(id / 10), id % 10);
          return;
        }
        const clip = slotClip();
        if (where.kind !== 'clip' || !clip) throw new Error(`fake Live: can't set ${prop} on ${path}`);
        (clip as Record<string, unknown>)[prop] = prop === 'name' ? String(value) : Number(value);
        if (prop === 'end_marker' || prop === 'loop_end') clip.length = Math.max(clip.loop_end, clip.end_marker) - clip.start_marker;
      };
      this.getcount = (prop: string) => {
        if (where.kind === 'track' && prop === 'clip_slots') return live.slots[0].length;
        if (where.kind === 'track' && prop === 'devices') return live.devices.length;
        if (where.kind === 'pad' && prop === 'chains') return device?.pads?.[where.pad!]?.filled ? 1 : 0;
        return 0;
      };
      this.get = (prop: string) => {
        if (where.kind === 'slot' && prop === 'has_clip') return [slotClip() ? 1 : 0];
        if (where.kind === 'clip' && slotClip()) return [(slotClip() as Record<string, unknown>)[prop]];
        if (where.kind === 'device' && prop === 'can_have_drum_pads') return [device?.kind === 'rack' ? 1 : 0];
        if (where.kind === 'device' && prop === 'drum_pads') return device?.pads ? device.pads.flatMap((p) => ['id', device.id * 1000 + p.note]) : [];
        if (where.kind === 'pad' && device?.pads) {
          const pad = device.pads[where.pad!];
          if (prop === 'note') return [pad.note];
          if (prop === 'name') return [pad.name];
        }
        return [0];
      };
      Object.defineProperty(this, 'property', {
        set(prop: string) {
          if (!callback) return;
          live.observers = live.observers.filter((o) => o.callback !== callback);
          if (!prop) return; // "" stops observing
          live.observers.push({ path, property: prop, callback });
          const setup = () => {
            if (!live.observers.some((o) => o.callback === callback)) return; // stopped meanwhile
            callback(['id', 9]);
            callback([prop]);
          };
          if (live.setupLater) live.setupQueue.push(setup);
          else setup(); // Live calls back right away when an observer is set up
        },
      });
    };
  }
}

/** Max's Task, run by hand: tests call flush() to let scheduled tasks run. */
export function fakeTasks() {
  const queue: { fn: () => void; ms: number; live: boolean }[] = [];
  function Task(this: { entry: { fn: () => void; ms: number; live: boolean } }, fn: () => void) {
    this.entry = { fn, ms: 0, live: false };
  }
  Task.prototype.schedule = function schedule(this: { entry: { fn: () => void; ms: number; live: boolean } }, ms: number) {
    this.entry.ms = ms;
    this.entry.live = true;
    if (!queue.includes(this.entry)) queue.push(this.entry);
  };
  Task.prototype.cancel = function cancel(this: { entry: { live: boolean } }) {
    this.entry.live = false;
  };
  return {
    Task,
    pending: () => queue.filter((e) => e.live).length,
    /** Runs every scheduled task, the shortest wait first (a 150 ms settle before a 2 s window). */
    flush() {
      for (;;) {
        const live = queue.filter((e) => e.live);
        if (!live.length) break;
        const e = live.reduce((a, b) => (b.ms < a.ms ? b : a));
        e.live = false;
        e.fn();
      }
      queue.splice(0, queue.length, ...queue.filter((e) => e.live));
    },
    /** Runs only tasks waiting less than ms (time passes up to just before ms). */
    flushBelow(ms: number) {
      for (;;) {
        const live = queue.filter((e) => e.live && e.ms < ms);
        if (!live.length) break;
        const e = live.reduce((a, b) => (b.ms < a.ms ? b : a));
        e.live = false;
        e.fn();
      }
    },
  };
}
