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

