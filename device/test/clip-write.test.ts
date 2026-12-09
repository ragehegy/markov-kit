import { describe, expect, it } from 'vitest';
import { FakeLive, fakeTasks } from './fakeLive';
import { loadMaxJs } from './loadMaxJs';

function device(live: FakeLive) {
  const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
  d.g.loaded();
  d.g.clipmode(1);
  return d;
}

const pitches = (live: FakeLive, t = 0, s = 0) => live.slots[t][s]!.notes.map((n) => n.pitch).sort((a, b) => a - b);

describe('Write into a clip', () => {
  it('makes a new clip named after the seed in an empty selected slot', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const clip = live.slots[0][0]!;
    const out = d.api.clipNotes(d.api.getDev());
    expect(clip.name).toBe(`Runner ${d.api.getDev().activeSeed}`);
    expect(clip.length).toBe(out.length);
    expect(clip.notes).toHaveLength(out.notes.length);
    expect(d.api.clipStatus().text).toBe('New clip created');
  });

  it('replaces only the drum pitches in an existing clip, inside the pattern length', () => {
    const live = new FakeLive().clip(
      [
        { pitch: 36, start_time: 0.5, duration: 0.25, velocity: 90 }, // old kick: replaced
        { pitch: 60, start_time: 1, duration: 1, velocity: 90 }, // synth note: stays
      ],
      8,
    );
    const d = device(live);
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    const clip = live.slots[0][0]!;
    expect(clip.notes.filter((n) => n.pitch === 60)).toHaveLength(1);
    expect(clip.notes.some((n) => n.note_id === 1)).toBe(false); // the old kick note itself is gone
    expect(clip.notes).toHaveLength(out.notes.length + 1);
    expect(clip.name).toBe('mine');
    expect(d.api.clipStatus().text).toBe('Written to clip');
  });

  it('keeps notes after the pattern length in a longer clip', () => {
    const live = new FakeLive().clip([{ pitch: 36, start_time: 6, duration: 0.25, velocity: 90 }], 8);
    const d = device(live);
    d.g.write(1);
    expect(live.slots[0][0]!.notes.some((n) => n.pitch === 36 && n.start_time === 6)).toBe(true);
  });

  it('lengthens a shorter clip to fit the pattern', () => {
    const live = new FakeLive().clip([], 2);
    const d = device(live);
    d.g.write(1);
    expect(live.slots[0][0]!.length).toBe(d.api.clipNotes(d.api.getDev()).length);
    expect(d.api.clipStatus().text).toBe('Clip lengthened');
  });

  it('writes nothing to a slot on another track', () => {
    const live = new FakeLive();
    live.highlighted = [1, 0];
    const d = device(live);
    d.g.write(1);
    expect(live.slots[1][0]).toBeNull();
    expect(live.slots[0][0]).toBeNull();
    expect(d.api.clipStatus()).toEqual({ text: 'Select a clip on this track', kind: 'accent' });
  });

  it('with nothing selected, uses the first empty slot on this track', () => {
    const live = new FakeLive().clip([], 4, 0, 0);
    live.highlighted = null;
    const d = device(live);
    d.g.write(1);
    expect(live.slots[0][1]).not.toBeNull();
    expect(live.slots[0][0]!.notes).toHaveLength(0);
    expect(live.highlighted).toEqual([0, 1]); // the new clip is selected
  });

  it('selects the new clip it makes in the selected empty slot', () => {
    const live = new FakeLive();
    live.highlighted = [0, 2];
    const d = device(live);
    d.g.write(1);
    expect(live.slots[0][2]).not.toBeNull();
    expect(live.highlighted).toEqual([0, 2]);
  });

  it('reports Write failed when Live makes no clip', () => {
    const live = new FakeLive();
    live.failCreate = true;
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipStatus()).toEqual({ text: 'Write failed', kind: 'accent' });
    expect(d.api.clipWaiting()).toBe(true);
  });

  it('writes from the start marker of a clip that starts later, lengthening by its markers', () => {
    const live = new FakeLive().clip([{ pitch: 60, start_time: 2.5, duration: 0.5, velocity: 90 }], 2);
    Object.assign(live.slots[0][0]!, { start_marker: 2, loop_start: 2, loop_end: 4, end_marker: 4, length: 2 });
    const d = device(live);
    const out = d.api.clipNotes(d.api.getDev());
    expect(out.length).toBeGreaterThan(2); // the clip really is shorter than the pattern
    d.g.write(1);
    expect(d.api.clipStatus().text).toBe('Clip lengthened');
    const clip = live.slots[0][0]!;
    const drums = clip.notes.filter((n) => n.pitch !== 60);
    expect(drums).toHaveLength(out.notes.length);
    expect(Math.min(...drums.map((n) => n.start_time))).toBeGreaterThanOrEqual(2);
    expect(clip.end_marker).toBe(2 + out.length);
    expect(clip.loop_end).toBe(2 + out.length);
    expect(clip.notes.some((n) => n.pitch === 60)).toBe(true);
  });

  it("removes a drum's old notes after its note changed between Writes", () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const played = live.slots[0][0]!.notes.map((n) => n.pitch);
    const drum = d.api.getDev().states.findIndex((s: { note: number }) => played.includes(s.note));
    const old = d.api.getDev().states[drum].note;
    d.g.statenote(drum, 61);
    d.g.write(1);
    const clip = live.slots[0][0]!;
    expect(clip.notes.some((n) => n.pitch === old)).toBe(false);
    expect(clip.notes.some((n) => n.pitch === 61)).toBe(true);
    expect(clip.notes).toHaveLength(d.api.clipNotes(d.api.getDev()).notes.length);
  });

  it('a shorter pattern leaves no old tail, and a clip the device made shrinks to fit', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const long = d.api.clipNotes(d.api.getDev()).length;
    d.g.rate(32); // same steps, half the length
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    const clip = live.slots[0][0]!;
    expect(out.length).toBe(long / 2);
    expect(clip.notes.every((n) => n.start_time < out.length)).toBe(true);
    expect(clip.notes).toHaveLength(out.notes.length);
    expect([clip.loop_end, clip.end_marker]).toEqual([out.length, out.length]);
  });

  it("in someone's clip, the old pattern's tail goes but the clip and other notes stay", () => {
    const live = new FakeLive().clip([{ pitch: 60, start_time: 7, duration: 0.5, velocity: 90 }], 8);
    const d = device(live);
    d.g.write(1);
    d.g.rate(32);
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    const clip = live.slots[0][0]!;
    expect(clip.notes.filter((n) => n.pitch !== 60).every((n) => n.start_time < out.length)).toBe(true);
    expect(clip.notes.some((n) => n.pitch === 60 && n.start_time === 7)).toBe(true);
    expect(clip.loop_end).toBe(8);
  });

  it('two quick presses write once (one Task, kept by the device)', () => {
    const live = new FakeLive();
    const tasks = fakeTasks();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
    d.g.loaded();
    d.g.clipmode(1);
    d.g.write(1);
    d.g.write(1);
    tasks.flush();
    expect(live.calls.filter((c) => c === 'create_clip')).toHaveLength(1);
    expect(live.calls.filter((c) => c === 'add_new_notes')).toHaveLength(1);
  });

  it('changing Rate puts the clip behind', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipWaiting()).toBe(false);
    const before = d.outlets.length;
    d.g.rate(8);
    expect(d.api.clipWaiting()).toBe(true);
    expect(d.outlets.slice(before).some((o) => o.n === 2 && o.args[0] === 'refresh')).toBe(true); // Write's look updates
  });

  it('defers a Write in Max (a press from automation or Push is a Live notification)', () => {
    const live = new FakeLive();
    const tasks = fakeTasks();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
    d.g.loaded();
    d.g.clipmode(1);
    d.g.write(1);
    expect(live.slots[0][0]).toBeNull();
    tasks.flush();
    expect(live.slots[0][0]).not.toBeNull();
  });

  it('does nothing while Clip is off, and the device plays again', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.clipmode(0);
    d.g.write(1);
    expect(live.slots[0][0]).toBeNull();
  });

  it('is silent in Clip mode and plays in Play mode', () => {
    const live = new FakeLive();
    const d = device(live);
    const notesOut = () => d.outlets.filter((o) => o.n === 0).length;
    for (let i = 0; i < 16; i += 1) d.g.bang();
    expect(notesOut()).toBe(0);
    d.g.clipmode(0);
    for (let i = 0; i < 16; i += 1) d.g.bang();
    expect(notesOut()).toBeGreaterThan(0);
  });

  it('message: Nothing written yet, then the outcome, then empty after a change', () => {
    const live = new FakeLive();
    const d = device(live);
    expect(d.api.clipStatus()).toEqual({ text: 'Nothing written yet', kind: 'dim' });
    expect(d.api.clipWaiting()).toBe(true);
    d.g.write(1);
    expect(d.api.clipStatus().kind).toBe('normal');
    expect(d.api.clipWaiting()).toBe(false);
    d.g.velocity(64);
    expect(d.api.clipStatus().text).toBe('');
    expect(d.api.clipWaiting()).toBe(true);
  });

  it('ignores the button release (0)', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(0);
    expect(live.slots[0][0]).toBeNull();
  });
});

describe('Write: per clip, across reopen, in a rack', () => {
  it('"up to date" follows the clip Write would go to', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipWaiting()).toBe(false);
    live.select(0, 1); // an empty slot: nothing of this pattern there
    expect(d.api.clipWaiting()).toBe(true);
    expect(d.api.clipStatus()).toEqual({ text: 'Nothing written yet', kind: 'dim' });
    live.select(0, 0);
    expect(d.api.clipWaiting()).toBe(false);
  });

  it('a selection change refreshes the Write look in Clip mode', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const before = d.outlets.length;
    live.select(0, 2);
    expect(d.outlets.slice(before).some((o) => o.n === 2 && o.args[0] === 'refresh')).toBe(true);
  });

  it('keeps notes added by hand at a drum\'s old pitch when its note changes', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const played = live.slots[0][0]!.notes.map((n) => n.pitch);
    const drum = d.api.getDev().states.findIndex((s: { note: number }) => played.includes(s.note));
    const old = d.api.getDev().states[drum].note;
    const clip = live.slots[0][0]!;
    clip.notes.push({ note_id: 9999, pitch: old, start_time: 0.123, duration: 0.1, velocity: 80 }); // by hand
    d.g.statenote(drum, 61);
    d.g.write(1);
    const left = live.slots[0][0]!.notes.filter((n) => n.pitch === old);
    expect(left.map((n) => n.note_id)).toEqual([9999]);
  });

  it('remembers what it wrote when the Set is reopened', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const saved = d.api.serialize();
    const played = live.slots[0][0]!.notes.map((n) => n.pitch);
    const reopened = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    reopened.g.inlet = 1;
    reopened.g.list(...saved);
    reopened.g.inlet = 0;
    reopened.g.loaded();
    reopened.g.clipmode(1);
    expect(reopened.api.clipWaiting()).toBe(false); // same seed, same pattern: still up to date
    const drum = reopened.api.getDev().states.findIndex((s: { note: number }) => played.includes(s.note));
    const old = reopened.api.getDev().states[drum].note;
    reopened.g.statenote(drum, 61);
    reopened.g.write(1);
    expect(live.slots[0][0]!.notes.some((n) => n.pitch === old)).toBe(false);
  });

  it('writes from inside a rack (the device in a chain on this track)', () => {
    const live = new FakeLive();
    live.inRack = true;
    const d = device(live);
    d.g.write(1);
    expect(live.slots[0][0]).not.toBeNull();
    expect(d.api.clipStatus().text).toBe('New clip created');
  });

  it('with Lock off, the pattern stays put in Clip mode and changes again in Play mode', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.seeded(0);
    d.g.steps(4);
    d.g.regenerate();
    const first = d.api.getDev().activeSeed;
    for (let s = 0; s < 9; s += 1) d.g.pos(1, 1, s * 120, 480, 120, 4, 4);
    expect(d.api.getDev().activeSeed).toBe(first);
    d.g.clipmode(0);
    for (let s = 9; s < 18; s += 1) d.g.pos(1, 1, s * 120, 480, 120, 4, 4);
    expect(d.api.getDev().activeSeed).not.toBe(first);
  });
});

describe('Write memory only acts on the clip it wrote', () => {
  function reopen(live: FakeLive, saved: unknown[]) {
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.inlet = 1;
    d.g.list(...saved);
    d.g.inlet = 0;
    d.g.loaded();
    d.g.clipmode(1);
    return d;
  }

  it('a different clip in the slot (scene inserted, clip replaced) gets no memory', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const written = live.slots[0][0]!.notes.map((n) => ({ ...n }));
    // another clip now sits in that slot, holding the same notes by coincidence
    live.slots[0][0] = { ...live.slots[0][0]!, id: 999, name: 'Verse', notes: written.map((n, k) => ({ ...n, note_id: 5000 + k })) };
    live.select(0, 0);
    expect(d.api.clipWaiting()).toBe(true);
    expect(d.api.clipStatus().text).toBe('Nothing written yet');
    d.g.rate(32); // a shorter pattern: with memory the old tail would go
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    const keptTail = live.slots[0][0]!.notes.filter((n) => n.note_id >= 5000 && n.start_time >= out.length);
    expect(keptTail.length).toBe(written.filter((n) => n.start_time >= out.length).length);
  });

  it('a deleted clip no longer looks written', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipWaiting()).toBe(false);
    live.slots[0][0] = null;
    live.fire('has_clip');
    expect(d.api.clipWaiting()).toBe(true);
  });

  it('a clip lengthened by hand keeps its length on the next Write', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const clip = live.slots[0][0]!;
    const long = clip.loop_end;
    clip.loop_end = long * 2;
    clip.end_marker = long * 2;
    d.g.rate(32);
    d.g.write(1);
    expect([clip.loop_end, clip.end_marker]).toEqual([long * 2, long * 2]);
  });

  it('after reopening, the newest Writes are the ones kept', () => {
    const live = new FakeLive();
    const d = device(live);
    for (let s = 0; s < 8; s += 1) {
      live.select(0, s);
      d.g.write(1);
    }
    const r = reopen(live, d.api.serialize());
    live.select(0, 0);
    expect(r.api.clipWaiting()).toBe(false);
    r.g.seed(4321); // two new Writes after reopening, into slots 0 and 1...
    live.select(0, 0);
    r.g.write(1);
    live.select(0, 1);
    r.g.write(1);
    const keys = Object.keys(r.api.clipMemory()).sort();
    expect(keys).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']); // ...drop no recent one
  });

  it('bad clip memory in saved data still restores the drums, chances and rules', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.statenote(1, 40);
    const saved = d.api.serialize();
    const broken = [...saved.slice(0, -1), 1, 'two;words', 'x']; // a clip memory that can't be read
    const r = reopen(live, broken);
    expect(r.api.getDev().states[1].note).toBe(40);
    expect(r.api.clipMemory()).toEqual({});
  });

  it('only numbers are saved for the clip memory', () => {
    const live = new FakeLive().clip([], 4);
    live.slots[0][0]!.name = 'my, odd; name 808';
    const d = device(live);
    d.g.write(1);
    const tail = d.api.serialize().slice(-20);
    expect(tail.every((x: unknown) => typeof x === 'number')).toBe(true);
    const r = reopen(live, d.api.serialize());
    expect(r.api.clipWaiting()).toBe(false);
  });
});

describe('Write knows its clip by id this session, by its notes after a load', () => {
  function restore(d: ReturnType<typeof loadMaxJs>, data: unknown[]) {
    d.g.inlet = 1;
    d.g.list(...data);
    d.g.inlet = 0;
  }
  function reopen(live: FakeLive, saved: unknown[]) {
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    restore(d, saved);
    d.g.loaded();
    d.g.clipmode(1);
    return d;
  }

  it('renaming the clip keeps the memory: the old notes still go', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    live.slots[0][0]!.name = 'Verse';
    d.g.statenote(0, 61);
    d.g.write(1);
    expect(live.slots[0][0]!.notes.filter((n) => n.pitch === 36).length).toBe(0);
  });

  it('recalling a preset on a running device keeps what Write put in the clip', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const other = loadMaxJs().api.serialize(); // a preset with no clip memory
    restore(d, other);
    d.g.rate(32);
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    expect(live.slots[0][0]!.notes.filter((n) => n.start_time >= out.length).length).toBe(0);
  });

  it('memory from another Set does not make a clip it never wrote look up to date', () => {
    const a = new FakeLive();
    const da = device(a);
    da.g.steps(32);
    da.g.regenerate();
    da.g.write(1);
    const preset = da.api.serialize();
    const b = new FakeLive();
    const db = device(b);
    db.g.write(1); // 16 steps
    restore(db, preset);
    db.g.steps(32);
    db.g.regenerate();
    expect(db.api.clipWaiting()).toBe(true);
    db.g.write(1);
    expect(b.slots[0][0]!.length).toBe(8); // lengthened as for any clip; not shrunk later
  });

  it('after reopening, a clip moved to another slot is not taken for the one written there', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1); // slot 0: 16 steps
    d.g.steps(32);
    d.g.regenerate();
    live.select(0, 1);
    d.g.write(1); // slot 1: 32 steps
    const saved = d.api.serialize();
    d.g.notifydeleted();
    for (const c of live.slots[0]) if (c) c.id += 1000;
    const r = reopen(live, saved);
    for (const t of live.slots) t.splice(0, 0, null); // scene inserted at the top
    live.select(0, 1);
    expect(r.api.clipWaiting()).toBe(true);
  });

  it('after reopening, the clip written is still known by its notes', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const saved = d.api.serialize();
    d.g.notifydeleted();
    live.slots[0][0]!.id += 1000;
    const r = reopen(live, saved);
    expect(r.api.clipWaiting()).toBe(false);
    expect(r.api.clipMemory()['0'].clipId).toBe(live.slots[0][0]!.id);
  });

  it('an Undo that takes the notes out makes the clip look unwritten', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    live.slots[0][0]!.notes = [];
    expect(d.api.clipWaiting()).toBe(true);
  });

  it('a clip lengthened by hand to a later pattern length is not shrunk', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1); // 4 beats
    const c = live.slots[0][0]!;
    c.loop_end = 8;
    c.end_marker = 8;
    d.g.steps(32);
    d.g.regenerate();
    d.g.write(1); // fits: nothing lengthened
    d.g.steps(16);
    d.g.regenerate();
    d.g.write(1);
    expect([c.loop_end, c.end_marker]).toEqual([8, 8]);
  });

  it('a clip the device made and left as it was shrinks to a shorter pattern', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.steps(32);
    d.g.regenerate();
    d.g.write(1);
    const c = live.slots[0][0]!;
    d.g.steps(16);
    d.g.regenerate();
    d.g.write(1);
    expect([c.loop_end, c.end_marker]).toEqual([4, 4]);
  });

  it('start marker moved after a Write: the old notes go, hand notes on drum pitches outside the pattern stay', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const c = live.slots[0][0]!;
    const kicks = c.notes.filter((n) => n.pitch === 36).map((n) => n.start_time);
    c.start_marker = 1;
    c.length = c.end_marker - 1;
    c.notes.push({ note_id: 9999, pitch: 36, start_time: 1 + kicks[1], duration: 0.1, velocity: 50 });
    d.g.statenote(0, 61);
    d.g.write(1);
    const left36 = c.notes.filter((n) => n.pitch === 36);
    expect({ hand: left36.some((n) => n.note_id === 9999), oldDevice: left36.filter((n) => n.note_id !== 9999).length }).toEqual({ hand: true, oldDevice: 0 });
  });

  it('a clip moved down by a new scene keeps its memory', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    for (const t of live.slots) t.splice(0, 0, null); // scene inserted above
    live.select(0, 1);
    expect(d.api.clipWaiting()).toBe(false);
    d.g.statenote(0, 61);
    d.g.write(1);
    expect(live.slots[0][1]!.notes.filter((n) => n.pitch === 36).length).toBe(0);
    expect(Object.keys(d.api.clipMemory())).toEqual(['1']);
  });

  it('a clip moved down while its old slot is selected keeps its memory', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    for (const t of live.slots) t.splice(0, 0, null); // scene inserted above; slot 0 selected
    live.fire('has_clip');
    live.select(0, 1);
    expect(d.api.clipWaiting()).toBe(false);
  });

  it('a new Write into the slot a clip moved out of keeps that clip\'s memory', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1); // clip A in slot 0
    for (const t of live.slots) t.splice(0, 0, null); // A moves to slot 1; slot 0 stays selected
    d.g.write(1); // a new clip in slot 0
    live.select(0, 1);
    expect(d.api.clipWaiting()).toBe(false);
    expect(Object.keys(d.api.clipMemory()).sort()).toEqual(['0', '1']);
  });

  it('data restored while the device is (re)loading keeps this session\'s Writes', () => {
    const live = new FakeLive();
    const tasks = fakeTasks();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
    d.g.loaded();
    tasks.flush();
    d.g.clipmode(1);
    d.g.write(1);
    tasks.flush();
    d.g.loaded(); // Live sends loaded again (the load window opens)
    restore(d, loadMaxJs().api.serialize()); // data with no clip memory
    expect(d.api.clipWaiting()).toBe(false);
  });

  it('data that comes after the load settled still brings the Set\'s clip memory', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const saved = d.api.serialize();
    d.g.notifydeleted();
    live.slots[0][0]!.id += 1000;
    const r = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    r.g.loaded(); // no load window here: the data counts as arriving on a running device
    restore(r, saved);
    r.g.clipmode(1);
    expect(r.api.clipWaiting()).toBe(false);
  });

  it('a clip with many notes is checked in one pass', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.steps(512);
    d.g.regenerate();
    d.g.write(1);
    const c = live.slots[0][0]!;
    for (let k = 0; k < 4000; k += 1) c.notes.push({ note_id: 90000 + k, pitch: 100, start_time: k / 32, duration: 0.01, velocity: 1 });
    const t0 = performance.now();
    for (let k = 0; k < 20; k += 1) expect(d.api.clipWaiting()).toBe(false);
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('saved hashes fit a 32-bit float', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipMemory()['0'].hash).toBeLessThan(2 ** 24);
  });
});


describe('Write and a deleted device', () => {
  it('a Write still waiting is dropped when the device is deleted', () => {
    const live = new FakeLive();
    const tasks = fakeTasks();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
    d.g.loaded();
    tasks.flush();
    d.g.clipmode(1);
    d.g.write(1);
    d.g.notifydeleted();
    expect(tasks.pending()).toBe(0);
    expect(live.slots[0][0]).toBeFalsy();
  });
});

describe('the Write look follows the clip', () => {
  it('an Undo that takes the notes out updates the look without a new selection', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    expect(d.api.clipStatus().text).not.toBe('Nothing written yet');
    live.slots[0][0]!.notes = [];
    live.fire('notes');
    expect(d.api.clipStatus().text).toBe('Nothing written yet');
  });

  it('watches the clip in the target slot for edits and renames', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.write(1);
    const id = live.slots[0][0]!.id;
    const props = live.observers.filter((o) => o.path === `id ${id}`).map((o) => o.property).sort();
    expect(props).toEqual(['name', 'notes']);
    d.g.notifydeleted();
    expect(live.observers.length).toBe(0);
  });
});
