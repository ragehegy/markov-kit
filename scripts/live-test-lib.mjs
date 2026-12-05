// Golden-pattern test, the pure part: what the device should play (from the real engine,
// device/src/markov.js run in Node) and how to compare it with what Live recorded.
// The Live side is tests/live-harness/; the runner is scripts/live-test.mjs.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const MARKOV_JS = new URL('../device/src/markov.js', import.meta.url);
const OUT_NOTE = 0;
const OUT_GRACE = 1;

/**
 * Test scenarios. `live` is what the harness sets on the device in Live (parameter names as
 * Live shows them); `engine` is the same change as markov.js messages, for the expected side.
 * Both start from the factory state (seed 1234, 16 steps at 1/16, Lock on).
 */
export const SCENARIOS = {
  factory: { live: {}, engine: [] },
  rolls: {
    live: { 'Roll 2': 0.6, Hits: 2 },
    engine: [
      ['rollchance', 1, 0.6],
      ['rollcount', 2],
    ],
  },
};

/** markov.js in a sandbox with Max's globals stubbed; outlet calls are recorded. */
function loadEngine() {
  const calls = [];
  const sandbox = {
    module: { exports: {} },
    post: () => {},
    outlet: (n, ...args) => calls.push({ n, args: args.flat() }),
    arrayfromargs: (a) => Array.prototype.slice.call(a),
    inlet: 0,
    messagename: '',
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(MARKOV_JS, 'utf8'), sandbox, { filename: 'markov.js' });
  return { g: sandbox, api: sandbox.module.exports, calls };
}

/**
 * One cycle of notes the device plays for a scenario at a tempo, in beats from the cycle
 * start: [{ pitch, start, duration, velocity }], sorted. Uses the engine's own emitStep.
 */
export function expectedNotes(scenario, bpm) {
  const { g, api, calls } = loadEngine();
  g.loaded();
  for (const [msg, ...args] of scenario.engine) g[msg](...args);
  g.tempo(bpm);
  const dev = api.getDev();
  const beatMs = 60000 / bpm;
  const stepBeats = 4 / dev.division;
  const steps = dev.sequence.length;
  const notes = [];
  for (let idx = 0; idx < steps; idx += 1) {
    calls.length = 0;
    g.emitStep(idx);
    const at = idx * stepBeats;
    for (const c of calls) {
      if (c.n === OUT_NOTE) {
        const [pitch, velocity, durMs] = c.args;
        notes.push({ pitch, start: at, duration: durMs / beatMs, velocity });
      } else if (c.n === OUT_GRACE) {
        const [pitch, velocity, durMs, delayMs] = c.args;
        notes.push({ pitch, start: at + delayMs / beatMs, duration: durMs / beatMs, velocity });
      }
    }
  }
  return { notes: sortNotes(notes), steps, stepBeats, cycleBeats: steps * stepBeats };
}

function sortNotes(notes) {
  return [...notes].sort((a, b) => Math.round(a.start * 64) - Math.round(b.start * 64) || a.pitch - b.pitch);
}

// Beats (~15 ms / 30 ms / 5 ms at 120 BPM). `early` is how far a note may arrive before its
// time and still count for its bar: notes from Live are late, not early, so it's small.
const DEFAULT_TOLERANCE = { start: 0.03, duration: 0.06, early: 0.01 };

/** Tolerances given in milliseconds, as beats at a tempo. */
export function toleranceAt(bpm, { startMs, durationMs, earlyMs = 5 }) {
  const beatMs = 60000 / bpm;
  return { start: startMs / beatMs, duration: durationMs / beatMs, early: earlyMs / beatMs };
}

/**
 * Drop the lead-in bar of a recording: notes from before the first full bar (including hits
 * clipped at the very start) are discarded; the rest are shifted to start at 0.
 */
export function dropLeadIn(notes, barBeats, early) {
  return notes.filter((n) => n.start >= barBeats - early).map((n) => ({ ...n, start: n.start - barBeats }));
}

function foldIntoCycles(recorded, cycleBeats, early) {
  const cycles = new Map();
  for (const n of recorded) {
    const c = Math.max(0, Math.floor((n.start + early) / cycleBeats));
    if (!cycles.has(c)) cycles.set(c, []);
    cycles.get(c).push({ ...n, start: n.start - c * cycleBeats });
  }
  return cycles;
}

function rotate(exp, k) {
  return sortNotes(exp.notes.map((n) => ({ ...n, start: (n.start + k * exp.stepBeats) % exp.cycleBeats })));
}

function cycleProblems(want, got, label, tol) {
  const sorted = sortNotes(got);
  if (sorted.length !== want.length) return { problems: [`${label}: expected ${want.length} notes, got ${sorted.length}`], deviations: [] };
  const problems = [];
  const deviations = [];
  want.forEach((w, i) => {
    const r = sorted[i];
    deviations.push(Math.abs(r.start - w.start));
    const at = `${label}, note ${i + 1} (beat ${w.start.toFixed(3)})`;
    if (r.pitch !== w.pitch) problems.push(`${at}: pitch ${r.pitch}, expected ${w.pitch}`);
    if (r.velocity !== w.velocity) problems.push(`${at}: velocity ${r.velocity}, expected ${w.velocity}`);
    if (Math.abs(r.start - w.start) > tol.start) problems.push(`${at}: starts at ${r.start.toFixed(3)}`);
    if (Math.abs(r.duration - w.duration) > tol.duration) {
      problems.push(`${at}: lasts ${r.duration.toFixed(3)}, expected ${w.duration.toFixed(3)}`);
    }
  });
  return { problems, deviations };
}

/**
 * Compare recorded notes (beats from the recording start) with one expected cycle. Every
 * recorded cycle must match. A whole-step offset (recording that started mid-pattern) is
 * found and reported, not counted as a failure.
 */
export function compareNotes(exp, recorded, tolerance = DEFAULT_TOLERANCE) {
  if (!recorded.length) return { ok: false, cycles: 0, offsetSteps: 0, problems: ['No notes were recorded.'] };
  const cycles = foldIntoCycles(recorded, exp.cycleBeats, tolerance.early ?? DEFAULT_TOLERANCE.early);
  const order = [...cycles.keys()].sort((a, b) => a - b);
  let best = null;
  for (let k = 0; k < exp.steps; k += 1) {
    const want = rotate(exp, k);
    const checks = order.map((c) => cycleProblems(want, cycles.get(c), `cycle ${c + 1}`, tolerance));
    const problems = checks.flatMap((x) => x.problems);
    const deviations = checks.flatMap((x) => x.deviations);
    if (!best || problems.length < best.problems.length) best = { offsetSteps: k, problems, deviations };
    if (!problems.length) break;
  }
  const devs = best.deviations;
  return {
    ok: best.problems.length === 0,
    cycles: order.length,
    offsetSteps: best.offsetSteps,
    problems: best.problems,
    maxStartDeviation: devs.length ? Math.max(...devs) : 0,
    meanStartDeviation: devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : 0,
  };
}
