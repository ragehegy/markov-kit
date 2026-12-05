import { describe, expect, it } from 'vitest';
import { compareNotes, dropLeadIn, expectedNotes, SCENARIOS, toleranceAt } from '../../scripts/live-test-lib.mjs';

type Note = { pitch: number; start: number; duration: number; velocity: number };

describe('expected notes from the real engine', () => {
  it('factory state at 120 BPM: one note per non-rest step, velocity 100, half-step length', () => {
    const { notes, cycleBeats, steps } = expectedNotes(SCENARIOS.factory, 120);
    expect(steps).toBe(16);
    expect(cycleBeats).toBe(4); // 16 steps of 1/16
    expect(notes.length).toBeGreaterThan(4);
    for (const n of notes) {
      expect(n.velocity).toBe(100);
      expect(n.duration).toBeCloseTo(0.125, 2); // Length 0.5 of a 1/16 step = 1/8 beat (engine rounds to whole ms)
      expect(n.start * 4).toBeCloseTo(Math.round(n.start * 4), 6); // on a 1/16 grid
    }
    expect(notes[0].start).toBe(0); // step 1 is the start drum (Kick, note 36)
    expect(notes[0].pitch).toBe(36);
  });

  it('the rolls scenario adds grace notes after Snare hits', () => {
    const plain = expectedNotes(SCENARIOS.factory, 120).notes;
    const rolled = expectedNotes(SCENARIOS.rolls, 120).notes;
    expect(rolled.length).toBeGreaterThan(plain.length);
    const graces = rolled.filter((n: Note) => n.velocity < 100);
    expect(graces.every((n: Note) => n.pitch === 38)).toBe(true);
  });

  it('timing scales with tempo', () => {
    const fast = expectedNotes(SCENARIOS.factory, 120).notes;
    const slow = expectedNotes(SCENARIOS.factory, 60).notes;
    expect(slow.map((n: Note) => n.start)).toEqual(fast.map((n: Note) => n.start)); // beats don't change
    expect(slow[0].duration).toBeCloseTo(fast[0].duration, 2);
  });
});

describe('comparing recorded notes with expected', () => {
  const exp = expectedNotes(SCENARIOS.factory, 120);
  const twoBars = [...exp.notes, ...exp.notes.map((n: Note) => ({ ...n, start: n.start + exp.cycleBeats }))];

  it('passes when every cycle matches, within the timing tolerance', () => {
    const jittered = twoBars.map((n: Note, i: number) => ({ ...n, start: n.start + (i % 2 ? 0.01 : -0.01), duration: n.duration + 0.01 }));
    const r = compareNotes(exp, jittered);
    expect(r.ok).toBe(true);
    expect(r.cycles).toBe(2);
    expect(r.offsetSteps).toBe(0);
  });

  it('fails on a missing note, a wrong pitch or a wrong velocity, and says where', () => {
    const missing = compareNotes(exp, twoBars.slice(1));
    expect(missing.ok).toBe(false);
    expect(missing.problems[0]).toMatch(/cycle 1/);
    const wrongPitch = compareNotes(exp, twoBars.map((n: Note, i: number) => (i === 3 ? { ...n, pitch: n.pitch + 1 } : n)));
    expect(wrongPitch.ok).toBe(false);
    const wrongVel = compareNotes(exp, twoBars.map((n: Note, i: number) => (i === 3 ? { ...n, velocity: 90 } : n)));
    expect(wrongVel.ok).toBe(false);
  });

  it('fails when timing is off by more than the tolerance', () => {
    const late = twoBars.map((n: Note) => ({ ...n, start: n.start + 0.1 }));
    expect(compareNotes(exp, late).ok).toBe(false);
  });

  it('finds a whole-step offset (recording started mid-pattern) and reports it', () => {
    const shifted = twoBars.map((n: Note) => ({ ...n, start: (n.start + 0.75) % (2 * exp.cycleBeats) }));
    const r = compareNotes(exp, shifted);
    expect(r.ok).toBe(true);
    expect(r.offsetSteps).toBe(3);
  });

  it('reports the largest and average timing deviation of a passing comparison', () => {
    const jittered = twoBars.map((n: Note, i: number) => ({ ...n, start: n.start + (i === 2 ? 0.02 : 0) }));
    const r = compareNotes(exp, jittered);
    expect(r.ok).toBe(true);
    expect(r.maxStartDeviation).toBeCloseTo(0.02, 6);
    expect(r.meanStartDeviation).toBeCloseTo(0.02 / twoBars.length, 6);
  });

  it('tolerance can be given in milliseconds at a tempo', () => {
    const tol = toleranceAt(120, { startMs: 25, durationMs: 30 });
    expect(tol.start).toBeCloseTo(0.05, 6); // 25 ms at 120 BPM (500 ms per beat)
    expect(tol.duration).toBeCloseTo(0.06, 6);
  });

  it('dropLeadIn keeps the notes after the first bar, shifted to start at 0', () => {
    const notes = [
      { pitch: 38, start: 0, duration: 0.003, velocity: 55 }, // clipped hit from before the recording
      { pitch: 36, start: 4.01, duration: 0.12, velocity: 100 },
      { pitch: 36, start: 3.99, duration: 0.12, velocity: 100 }, // early hit of bar 2
    ];
    expect(dropLeadIn(notes, 4, 0.05).map((n: Note) => +n.start.toFixed(2))).toEqual([0.01, -0.01]);
  });

  it('a late hit just before a barline stays in its own bar (only a small early margin crosses it)', () => {
    const rolls = expectedNotes(SCENARIOS.rolls, 120);
    const last = rolls.notes[rolls.notes.length - 1]; // a roll hit 1/16 before the barline
    const bars = [...rolls.notes, ...rolls.notes.map((n: Note) => ({ ...n, start: n.start + rolls.cycleBeats }))];
    const late = bars.map((n: Note) => (n === last ? { ...n, start: n.start + 0.03 } : n)); // 15 ms late at 120 BPM
    const tol = toleranceAt(120, { startMs: 25, durationMs: 30 });
    expect(compareNotes(rolls, late, tol).ok).toBe(true);
    expect(dropLeadIn([{ ...last, start: last.start + 0.03 }], 4, tol.early)).toEqual([]);
  });

  it('fails on an empty recording', () => {
    const r = compareNotes(exp, []);
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatch(/no notes/i);
  });
});
