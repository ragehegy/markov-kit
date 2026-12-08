// A tiny stand-in for Max's LiveAPI over a fake Live Set: one track holding this device and,
// optionally, a Drum Rack. Enough for the device's auto-map code: get, getcount, id, path,
// and observers (`new LiveAPI(callback, path)` + `property`), which fire when set up, as
// Live does: right away by default, or later (`setupLater`, flushed by `flushSetup()`) to
// check the device doesn't depend on when Live calls back. Objects are reached by slot path
// or by "id N" (a pad's id is its Rack's id * 1000 + its note).

export type FakePad = { note: number; name: string; filled: boolean };
type Observer = { path: string; property: string; callback: (args: unknown[]) => void };

export class FakeLive {
  devices: { id: number; kind: 'self' | 'rack' | 'synth'; pads?: FakePad[] }[] = [{ id: 1, kind: 'self' }];
  observers: Observer[] = [];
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

  private resolve(path: string): { kind: string; device?: number; pad?: number } {
    const p = path.replace(/^this_device canonical_parent/, 'track').replace(/^live_set tracks 0/, 'track');
    if (p === 'this_device') return { kind: 'self' };
    const byId = /^id (\d+)$/.exec(p);
    if (byId) {
      const id = Number(byId[1]);
      if (id === 1) return { kind: 'self' };
      const index = this.devices.findIndex((d) => d.id === id);
      if (index >= 0) return { kind: 'device', device: index };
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
      this.path = path;
      this.unquotedpath = path.replace(/^this_device canonical_parent/, 'live_set tracks 0');
      this.id = where.kind === 'self' ? 1 : where.kind === 'device' && device ? device.id : 0;
      this.getcount = (prop: string) => {
        if (where.kind === 'track' && prop === 'devices') return live.devices.length;
        if (where.kind === 'pad' && prop === 'chains') return device?.pads?.[where.pad!]?.filled ? 1 : 0;
        return 0;
      };
      this.get = (prop: string) => {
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
