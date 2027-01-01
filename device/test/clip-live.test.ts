import { describe, expect, it } from 'vitest';
import { FakeLive, fakeTasks, type FakeNote } from './fakeLive';
import { loadMaxJs } from './loadMaxJs';

type Device = ReturnType<typeof loadMaxJs>;

/** A loaded device with Clip on. Without Max's Task everything it defers happens at once. */
function device(live: FakeLive, saved?: unknown[]): Device {
  const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
  if (saved) restore(d, saved);
  d.g.loaded();
  d.g.clipmode(1);
  return d;
}

function restore(d: Device, saved: unknown[]) {
  d.g.inlet = 1;
  d.g.list(...saved);
  d.g.inlet = 0;
}

const clipAt = (live: FakeLive, slot = 0) => live.slots[0][slot]!;
const pattern = (d: Device) => d.api.clipNotes(d.api.getDev());
const shape = (n: Omit<FakeNote, 'note_id'>) => `${n.pitch}@${n.start_time.toFixed(3)}/${n.duration.toFixed(3)}v${n.velocity}`;
const shapes = (notes: Omit<FakeNote, 'note_id'>[]) => notes.map(shape).sort();
const writes = (live: FakeLive) => live.calls.filter((c) => c === 'add_new_notes' || c === 'remove_notes_by_id').length;

/** Notes as Live holds them after the user edits one by hand. */
function edit(live: FakeLive, id: number, change: Partial<FakeNote>, slot = 0) {
  const clip = clipAt(live, slot);
  clip.notes = clip.notes.map((n) => (n.note_id === id ? { ...n, ...change } : n));
  live.fire('notes');
}

describe('live writing', () => {
  it('every change to the playing pattern goes into the clip after one Write', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const changes: [string, () => void][] = [
      ['Length', () => d.g.gate(0.8)],
      ['Velocity', () => d.g.velocity(64)],
      ['Rate', () => d.g.rate(8)],
      ['a roll', () => d.g.rollchance(0, 100)],
      ['a note', () => d.g.statenote(0, 61)],
      ['New', () => d.g.seed(777)],
    ];
    for (const [name, change] of changes) {
      const before = shapes(clipAt(live).notes);
      change();
      expect(shapes(clipAt(live).notes), name).toEqual(shapes(pattern(d).notes));
      expect(shapes(clipAt(live).notes), name).not.toEqual(before);
    }
  });

  it('edits that wait for Apply reach the clip after Apply', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const before = shapes(clipAt(live).notes);
    d.g.density(0.9);
    expect(shapes(clipAt(live).notes)).toEqual(before);
    d.g.regenerate();
    expect(shapes(clipAt(live).notes)).toEqual(shapes(pattern(d).notes));
    expect(shapes(clipAt(live).notes)).not.toEqual(before);
  });

  it('writes nothing by itself before Write, after Clip goes off and on, or after a Set loads', () => {
    const live = new FakeLive().clip([], 4);
    const d = device(live);
    d.g.velocity(50);
    expect(clipAt(live).notes).toHaveLength(0);
    d.g.write(1);
    d.g.clipmode(0);
    const kept = shapes(clipAt(live).notes);
    d.g.velocity(60);
    d.g.clipmode(1);
    d.g.velocity(70);
    expect(shapes(clipAt(live).notes)).toEqual(kept); // the notes stay as they were
    expect(d.api.clipWaiting()).toBe(true);
    clipAt(live).id += 1000; // ids are new after a load
    const r = device(live, d.api.serialize());
    r.g.velocity(33);
    expect(shapes(clipAt(live).notes)).toEqual(kept);
  });

  it('Clip sent again while on does not end live writing', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    d.g.clipmode(1);
    d.g.velocity(41);
    expect(clipAt(live).notes.every((n) => n.velocity === 41)).toBe(true);
  });

  it('stays with its clip when another is selected, until Write is pressed', () => {
    const live = new FakeLive().clip([], 4, 0, 0).clip([], 4, 0, 1);
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipWaiting()).toBe(false);
    live.select(0, 1);
    expect(d.api.clipWaiting()).toBe(true); // Write is outlined: pressing it moves the writing
    expect(d.api.clipStatus().text).toBe('Live in\nmine');
    d.g.velocity(44);
    expect(clipAt(live, 1).notes).toHaveLength(0);
    expect(clipAt(live, 0).notes.every((n) => n.velocity === 44)).toBe(true);
    d.g.write(1);
    expect(d.api.clipWaiting()).toBe(false);
    d.g.velocity(45);
    expect(clipAt(live, 1).notes.every((n) => n.velocity === 45)).toBe(true);
    expect(clipAt(live, 0).notes.every((n) => n.velocity === 44)).toBe(true);
  });

  it('follows its clip when a scene is inserted above it', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    for (const t of live.slots) t.splice(0, 0, null);
    d.g.velocity(46);
    expect(clipAt(live, 1).notes.every((n) => n.velocity === 46)).toBe(true);
    expect(live.slots[0][0]).toBeNull();
  });

  it('ends when its clip is deleted', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    live.slots[0][0] = null;
    d.g.velocity(47);
    expect(live.slots[0][0]).toBeNull();
    expect(d.api.clipStatus().text).toBe('Press Write\nto start');
    expect(d.api.clipWaiting()).toBe(true);
  });

  it('a change that leaves the pattern as it is writes nothing', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const n = writes(live);
    d.g.velocity(d.api.getDev().velocity);
    d.g.seeded(1);
    expect(writes(live)).toBe(n);
  });

  it('touches only the notes that changed', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const ids = new Set(clipAt(live).notes.map((n) => n.note_id));
    d.g.statenote(0, 61);
    const kept = clipAt(live).notes.filter((n) => n.pitch !== 61);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((n) => ids.has(n.note_id))).toBe(true);
  });

  it('groups a fast drag into few writes, and saves once it rests', () => {
    const live = new FakeLive();
    const tasks = fakeTasks();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
    d.g.loaded();
    tasks.flush();
    d.g.clipmode(1);
    d.g.write(1);
    tasks.flush();
    const n = writes(live);
    for (let v = 1; v <= 50; v += 1) d.g.velocity(v);
    expect(writes(live)).toBe(n); // none inside the callback
    tasks.flush();
    expect(writes(live)).toBe(n + 2); // the old notes out, the new in
    expect(clipAt(live).notes.every((x) => x.velocity === 50)).toBe(true);
  });

  it('a write still waiting is dropped when Clip goes off or the device is deleted', () => {
    for (const end of ['clip', 'delete']) {
      const live = new FakeLive();
      const tasks = fakeTasks();
      const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
      d.g.loaded();
      tasks.flush();
      d.g.clipmode(1);
      d.g.write(1);
      tasks.flush();
      d.g.velocity(12);
      if (end === 'clip') d.g.clipmode(0);
      else d.g.notifydeleted();
      tasks.flush();
      expect(clipAt(live).notes.some((x) => x.velocity === 12), end).toBe(false);
    }
  });
});

describe("the user's notes", () => {
  it('stay, whatever their pitch, and the device skips its note where one is', () => {
    const live = new FakeLive();
    const d = device(live);
    const first = pattern(d).notes[0];
    const mine = [
      { pitch: first.pitch, start_time: first.start_time, duration: 0.1, velocity: 33 },
      { pitch: 51, start_time: 1, duration: 1, velocity: 90 },
    ];
    live.clip(mine, 4);
    live.select(0, 0);
    d.g.write(1);
    const check = () => {
      expect(shapes(clipAt(live).notes)).toEqual(expect.arrayContaining(shapes(mine)));
      const at = clipAt(live).notes.filter((n) => n.pitch === first.pitch && n.start_time === first.start_time);
      expect(at).toHaveLength(1);
    };
    check();
    d.g.velocity(70);
    d.g.seed(5);
    d.g.seed(1234);
    check();
  });

  it('a mapped note the user wrote where the pattern has none stays', () => {
    const live = new FakeLive().clip([{ pitch: 36, start_time: 3.9, duration: 0.05, velocity: 20 }], 4);
    const d = device(live);
    d.g.write(1);
    d.g.velocity(90);
    expect(clipAt(live).notes.filter((n) => n.velocity === 20)).toHaveLength(1);
  });

  it('a long one is not cut by a device note on the same pitch', () => {
    const live = new FakeLive();
    const d = device(live);
    const pitch = pattern(d).notes[0].pitch;
    live.clip([{ pitch, start_time: 0, duration: 4, velocity: 21 }], 4);
    live.select(0, 0);
    d.g.write(1);
    d.g.velocity(80);
    expect(clipAt(live).notes.filter((n) => n.pitch === pitch)).toEqual([expect.objectContaining({ duration: 4, velocity: 21 })]);
  });

  it('a device note ends where one on the same pitch begins', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.gate(1);
    const first = pattern(d).notes[0];
    live.clip([{ pitch: first.pitch, start_time: first.start_time + 0.1, duration: 0.05, velocity: 22 }], 4);
    live.select(0, 0);
    d.g.write(1);
    const at = clipAt(live).notes.filter((n) => n.pitch === first.pitch && n.start_time < first.start_time + 0.25 && n.start_time >= first.start_time);
    expect(at.map((n) => n.velocity).sort()).toEqual([first.velocity, 22].sort());
    expect(at.find((n) => n.velocity !== 22)!.duration).toBeCloseTo(0.1, 5);
    const n = writes(live);
    d.g.write(1); // the shortened note is what the pattern wants here: nothing to do
    expect(writes(live)).toBe(n);
  });

  it.each([
    ['moved', { start_time: 3.97 }],
    ['given a new velocity', { velocity: 11 }],
    ['given a new length', { duration: 0.031 }],
    ['moved to another pitch', { pitch: 90 }],
    ['switched off', { mute: 1 }],
  ])('a device note %s by hand is the user\'s from then on', (_name, change) => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const note = clipAt(live).notes[0];
    edit(live, note.note_id, change);
    d.g.velocity(77);
    d.g.seed(99);
    expect(clipAt(live).notes.find((n) => n.note_id === note.note_id)).toEqual({ ...note, ...change });
  });

  it('one drawn exactly where the device once had the same note stays', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const old = { ...clipAt(live).notes[0] };
    d.g.velocity(50);
    clipAt(live).notes = clipAt(live).notes.filter((n) => n.start_time !== old.start_time);
    live.addNotes(clipAt(live), [{ ...old }]); // drawn by hand: a new id
    live.fire('notes');
    d.g.velocity(60);
    expect(clipAt(live).notes.some((n) => shape(n) === shape(old))).toBe(true);
  });
});

describe("Live's Undo", () => {
  it('a write taken back is not written again until the next change', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const before = live.snapshot();
    const beforeShapes = shapes(clipAt(live).notes);
    d.g.velocity(64);
    const n = writes(live);
    live.undoTo(before);
    expect(writes(live)).toBe(n);
    d.g.velocity(100); // Undo puts the knob back too: the clip already holds this pattern
    expect(writes(live)).toBe(n); // so Redo stays available
    expect(shapes(clipAt(live).notes)).toEqual(beforeShapes);
    d.g.velocity(30);
    expect(shapes(clipAt(live).notes)).toEqual(shapes(pattern(d).notes)); // no old notes left over
  });

  it('pressing Write after an Undo writes the pattern again', () => {
    const live = new FakeLive().clip([], 4);
    const empty = live.snapshot();
    const d = device(live);
    d.g.write(1);
    live.undoTo(empty);
    expect(clipAt(live).notes).toHaveLength(0);
    d.g.write(1);
    expect(shapes(clipAt(live).notes)).toEqual(shapes(pattern(d).notes));
  });

  it('a clip the device made still shrinks to a shorter pattern after an Undo', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const long = live.snapshot();
    d.g.rate(32);
    expect(clipAt(live).loop_end).toBe(2);
    live.undoTo(long);
    d.g.rate(16);
    d.g.rate(32);
    expect(clipAt(live).loop_end).toBe(2);
  });
});

describe('the saved record of written notes', () => {
  const reload = (live: FakeLive, saved: unknown[]) => {
    for (const c of live.slots.flat()) if (c) { c.id += 1000; c.notes = c.notes.map((n) => ({ ...n, note_id: n.note_id + 5000 })); }
    return device(live, saved);
  };

  it('after a load, Write replaces the device\'s notes and keeps the user\'s', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const touched = clipAt(live).notes[0];
    edit(live, touched.note_id, { velocity: 9 });
    live.addNotes(clipAt(live), [{ pitch: 36, start_time: 3.93, duration: 0.02, velocity: 8 }]);
    const r = reload(live, d.api.serialize());
    r.g.velocity(55);
    r.g.write(1);
    const mine = clipAt(live).notes.filter((n) => n.velocity === 8 || n.velocity === 9);
    expect(mine).toHaveLength(2);
    expect(clipAt(live).notes.filter((n) => n.velocity === 100)).toHaveLength(0);
  });

  it('follows an Undo, so what is saved is what the clip holds', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const before = live.snapshot();
    d.g.velocity(64);
    live.undoTo(before);
    const r = reload(live, d.api.serialize());
    r.g.velocity(55);
    r.g.write(1);
    expect(clipAt(live).notes.every((n) => n.velocity === 55)).toBe(true);
  });

  it('missing, or not fitting the clip: nothing is removed', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const saved = d.api.serialize();
    const other = [{ pitch: 36, start_time: 0.9, duration: 0.05, velocity: 7 }, { pitch: 38, start_time: 1.9, duration: 0.05, velocity: 7 }];
    for (const data of [saved, loadMaxJs().api.serialize()]) {
      live.slots[0][0] = null;
      live.clip(other, 4);
      const r = device(live, data);
      r.g.write(1);
      expect(shapes(clipAt(live).notes)).toEqual(expect.arrayContaining(shapes(other)));
    }
  });

  it('v0.2.1 data (pitch and time only) is used when the pattern is still the one written', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const e = Object.values(d.api.clipMemory())[0] as { hash: number; length: number; start: number; deviceSpan: number; notes: number[][] };
    const head = loadMaxJs().api.serialize().slice(0, -1); // without its empty record
    const old = [...head, 1, 0, e.hash, e.length, e.start, e.deviceSpan, 1, e.notes.length, ...e.notes.flatMap((n) => [n[0], n[1]])];
    const r = reload(live, old);
    r.g.velocity(55);
    r.g.write(1);
    expect(clipAt(live).notes.every((n) => n.velocity === 55)).toBe(true);
  });

  it('a clip with more than 1024 written notes is remembered this session only', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.steps(512);
    for (let i = 0; i < 5; i += 1) d.g.rollchance(i, 100);
    d.g.rollcount(4);
    d.g.regenerate();
    d.g.write(1);
    expect(clipAt(live).notes.length).toBeGreaterThan(1024);
    d.g.velocity(55);
    expect(clipAt(live).notes.length).toBe(pattern(d).notes.length); // this session it is exact
    expect(d.api.serialize().length).toBeLessThan(200);
  });
});

describe('the message line', () => {
  it('says how to start, then where it writes', () => {
    const live = new FakeLive().clip([], 4);
    const d = device(live);
    expect(d.api.clipStatus()).toEqual({ text: 'Press Write\nto start', kind: 'normal' });
    d.g.write(1);
    expect(d.api.clipStatus()).toEqual({ text: 'Live in\nmine', kind: 'normal' });
    clipAt(live).name = 'Verse';
    live.fire('name');
    expect(d.api.clipStatus().text).toBe('Live in\nVerse');
    clipAt(live).name = '';
    live.fire('name');
    expect(d.api.clipStatus().text).toBe('Live in\nslot 1');
    d.g.clipmode(0);
    d.g.clipmode(1);
    expect(d.api.clipStatus().text).toBe('Press Write\nto start');
  });

  it('a long clip name is cut to fit', () => {
    const live = new FakeLive().clip([], 4);
    clipAt(live).name = 'Breakdown with every drum and a long tail';
    const d = device(live);
    d.g.write(1);
    const name = d.api.clipStatus().text.split('\n')[1];
    expect(name.length).toBeLessThanOrEqual(16);
    expect(name.endsWith('…')).toBe(true);
  });
});

describe('found in the PR 21 review', () => {
  it('a note that stays through a very long session is still the device\'s', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.steps(512);
    d.g.regenerate();
    d.g.write(1);
    const perChange = pattern(d).notes.filter((n) => n.pitch === 36).length;
    for (let i = 0; i * perChange < 21000; i++) d.g.statenote(0, i % 2 ? 36 : 61); // the other notes stay put
    d.g.seed(777);
    d.g.regenerate();
    expect(shapes(clipAt(live).notes)).toEqual(shapes(pattern(d).notes));
  });

  it('a record without notes fits no clip: a user\'s clip there is never shortened', () => {
    const live = new FakeLive();
    const d = device(live);
    for (let i = 0; i < 5; i++) d.g.statenote(i, -1);
    d.g.write(1); // the device makes an empty clip
    const saved = d.api.serialize();
    live.slots[0][0] = null;
    live.clip([], 4);
    const r = device(live, saved);
    r.g.steps(8);
    r.g.regenerate();
    r.g.write(1);
    expect(clipAt(live).loop_end).toBe(4);
  });

  it('a loop shortened by hand stays while the pattern changes, until its length does', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    clipAt(live).loop_end = 1;
    d.g.velocity(44);
    expect(clipAt(live).loop_end).toBe(1);
    d.g.write(1); // Write makes room for the whole pattern
    expect(clipAt(live).loop_end).toBe(4);
    clipAt(live).loop_end = 1;
    d.g.steps(32);
    d.g.regenerate();
    expect(clipAt(live).loop_end).toBe(8);
  });

  it("a device note Live cut short, because the user drew one over its end, is still the device's", () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const note = clipAt(live).notes[0];
    live.addNotes(clipAt(live), [{ pitch: note.pitch, start_time: note.start_time + 0.05, duration: 0.1, velocity: 77 }]);
    live.fire('notes');
    d.g.velocity(50);
    d.g.statenote(0, 61);
    const left = clipAt(live).notes.filter((n) => n.pitch === note.pitch);
    expect(left.map((n) => n.velocity)).toEqual([77]); // only the user's own
  });
});

describe('found in the PR 21 review, round 3', () => {
  it('a clip lengthened by hand to a length the device once gave it is not shortened', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1); // 4 beats
    d.g.steps(8);
    d.g.regenerate(); // the clip shrinks to 2
    expect(clipAt(live).loop_end).toBe(2);
    Object.assign(clipAt(live), { loop_end: 4, end_marker: 4, length: 4 });
    d.g.write(1);
    expect(clipAt(live).loop_end).toBe(4);
    d.g.steps(4);
    d.g.regenerate();
    expect(clipAt(live).loop_end).toBe(4);
  });

  it("a preset recalled on a running device doesn't make the user's matching notes the device's", () => {
    const other = new FakeLive();
    const source = device(other);
    source.g.write(1);
    const drawn = clipAt(other).notes.map(({ note_id: _id, ...n }) => n);
    const live = new FakeLive().clip(drawn, 4);
    const d = device(live, loadMaxJs().api.serialize());
    restore(d, source.api.serialize()); // the preset was saved after that Write
    d.g.numstates(2);
    d.g.velocity(33);
    d.g.write(1);
    const left = clipAt(live).notes.filter((n) => n.velocity === 100);
    expect(shapes(left)).toEqual(shapes(drawn));
  });

  it("a loop set by hand isn't the device's because the device moved only the end to match it", () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.autoregen(1);
    d.g.write(1); // 4 beats
    Object.assign(clipAt(live), { loop_end: 8, end_marker: 6, length: 8 });
    d.g.steps(32); // 8 beats: only the end has to move
    expect(clipAt(live)).toMatchObject({ loop_end: 8, end_marker: 8 });
    d.g.steps(16);
    expect(clipAt(live)).toMatchObject({ loop_end: 8, end_marker: 8 });
  });

  it('a clip lengthened by hand is not shortened after the pattern outgrew it', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.autoregen(1);
    d.g.write(1); // 4 beats
    Object.assign(clipAt(live), { loop_end: 6, end_marker: 6, length: 6 });
    d.g.steps(32);
    expect(clipAt(live)).toMatchObject({ loop_end: 8, end_marker: 8 });
    d.g.steps(16);
    expect(clipAt(live)).toMatchObject({ loop_end: 8, end_marker: 8 });
  });

  it.each([['on', 1], ['off', 0]])('a scene inserted above the clip, then saved and reopened with Clip %s: the clip is still known', (_name, clip) => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    d.g.clipmode(clip);
    live.slots[0].unshift(null);
    live.select(0, 0); // Live selects the new scene
    const saved = d.api.serialize();
    const moved = clipAt(live, 1);
    Object.assign(moved, { id: moved.id + 1000, notes: moved.notes.map((n) => ({ ...n, note_id: n.note_id + 5000 })) }); // Live's ids are new in a reopened Set
    const r = device(live, saved);
    live.select(0, 1);
    r.g.velocity(50);
    r.g.write(1);
    expect(shapes(clipAt(live, 1).notes)).toEqual(shapes(pattern(r).notes)); // no old notes left
  });

  it("a clip dragged to another track doesn't take the record of this track's clip in that slot", () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    live.select(0, 1);
    d.g.write(1);
    const stays = clipAt(live, 0).id;
    live.slots[1][0] = live.slots[0][1];
    live.slots[0][1] = null;
    live.select(0, 2);
    expect(d.api.clipMemory()['0'].clipId).toBe(stays);
  });
});
