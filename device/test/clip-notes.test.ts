import { describe, expect, it } from 'vitest';
import { loadMaxJs } from './loadMaxJs';

type Note = { pitch: number; start_time: number; duration: number; velocity: number };

function fresh() {
  const d = loadMaxJs();
  d.g.loaded();
  return d;
}

describe('clipNotes: the pattern as clip notes', () => {
  it('one note per step that plays, on the step grid, at the device velocity', () => {
    const d = fresh();
    const dev = d.api.getDev();
    const out = d.api.clipNotes(dev);
    const stepBeats = 4 / dev.division;
    expect(out.length).toBe(dev.steps * stepBeats);
    const playing = dev.sequence
      .map((s: number, i: number) => ({ st: dev.states[s], i }))
      .filter(({ st }: { st: { isRest: boolean; note: number } }) => !st.isRest && st.note >= 0);
    expect(out.notes).toHaveLength(playing.length);
    out.notes.forEach((n: Note, k: number) => {
      expect(n.pitch).toBe(playing[k].st.note);
      expect(n.start_time).toBeCloseTo(playing[k].i * stepBeats);
      expect(n.velocity).toBe(dev.velocity);
      expect(n.duration).toBeCloseTo(stepBeats * dev.gate);
    });
  });

  it('lists the pitches it owns: every note that is not Rest or off', () => {
    const d = fresh();
    d.g.statenote(3, -1); // Perc off
    expect(d.api.clipNotes(d.api.getDev()).pitches).toEqual([36, 38, 42]);
  });

  it('rolls: grace notes at the roll offset with scaled velocity, never overlapping', () => {
    const d = fresh();
    const base = d.api.getDev();
    const dev = {
      ...base,
      states: [{ name: 'Snare', note: 38, isRest: false }],
      sequence: [0, 0],
      rolls: [[{ delayFrac: 0.5, velScale: 0.5 }, { delayFrac: 0.75, velScale: 0.5 }], []],
      steps: 2,
      division: 16,
      gate: 1,
      velocity: 100,
    };
    const out = d.api.clipNotes(dev);
    expect(out.length).toBe(0.5);
    expect(out.notes.map((n: Note) => [n.start_time, n.duration, n.velocity])).toEqual([
      [0, 0.125, 100],
      [0.125, 0.0625, 50],
      [0.1875, 0.0625, 50],
      [0.25, 0.25, 100],
    ]);
  });
});
