import { describe, expect, it } from 'vitest';
import { FakeLive } from './fakeLive';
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
    expect(clip.notes.filter((n) => n.pitch === 36 && n.start_time === 0.5)).toHaveLength(out.notes.some((n: { pitch: number; start_time: number }) => n.pitch === 36 && n.start_time === 0.5) ? 1 : 0);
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
