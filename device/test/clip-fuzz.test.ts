// Random device changes mixed with random edits by the user, in one clip. After every step the
// user's notes are exactly as they left them, and the rest of the clip is the pattern, fitted
// around those notes. FUZZ_CLIP_RUNS (default 150) sessions, each from its own seed.
import { describe, expect, it } from 'vitest';
import { FakeLive, type FakeNote } from './fakeLive';
import { loadMaxJs } from './loadMaxJs';

const RUNS = Number(process.env.FUZZ_CLIP_RUNS ?? 150);
const STEPS = 40;

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Values = Omit<FakeNote, 'note_id'>;
const shape = (n: Values) => `${n.pitch}@${n.start_time.toFixed(3)}/${n.duration.toFixed(3)}v${n.velocity}`;

/** The pattern's notes that fit around the user's: none starts on or in one, or runs into one. */
function fitted(pattern: Values[], users: Values[]) {
  return pattern.flatMap((n) => {
    const same = users.filter((u) => u.pitch === n.pitch);
    const inside = same.some((u) => Math.abs(u.start_time - n.start_time) < 1e-3 || (u.start_time < n.start_time && u.start_time + u.duration > n.start_time + 1e-3));
    if (inside) return [];
    const next = Math.min(...same.map((u) => u.start_time).filter((t) => t > n.start_time), n.start_time + n.duration);
    return [{ ...n, duration: next - n.start_time }];
  });
}

function session(seed: number) {
  const r = random(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const live = new FakeLive().clip([], 8);
  const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
  d.g.loaded();
  d.g.autoregen(1);
  d.g.clipmode(1);
  d.g.write(1);
  const clip = () => live.slots[0][0]!;
  const users = new Map<number, string>(); // note id -> its values
  const log: string[] = [];
  const deviceNotes = () => clip().notes.filter((n) => !users.has(n.note_id));
  const own = (n: FakeNote) => users.set(n.note_id, shape(n));
  const pitches = () => d.api.getDev().states.map((s: { note: number }) => s.note).filter((n: number) => n >= 0);

  const changes: [string, () => void][] = [
    ['velocity', () => d.g.velocity(int(1, 127))],
    ['gate', () => d.g.gate(int(1, 10) / 10)],
    ['rate', () => d.g.rate([8, 16, 32][int(0, 2)])],
    ['steps', () => d.g.steps(int(1, 64))],
    ['seed', () => d.g.seed(int(0, 9999))],
    ['density', () => d.g.density(int(-10, 10) / 10)],
    ['roll', () => d.g.rollchance(int(0, 4), int(0, 100))],
    ['hits', () => d.g.rollcount(int(1, 4))],
    ['note', () => d.g.statenote(int(0, 3), int(36, 40))],
    ['count', () => d.g.numstates(int(2, 8))],
    ['remove', () => d.g.removenote(int(0, 4))],
    ['type', () => d.g.nexttype(int(0, 4))],
  ];
  const edits: [string, () => void][] = [
    ['draws a note', () => {
      const pitch = r() < 0.7 ? pitches()[int(0, pitches().length - 1)] ?? 36 : int(20, 90);
      const at = int(0, 31) / 4;
      if (clip().notes.some((n) => n.pitch === pitch && n.start_time < at + 0.25 && n.start_time + n.duration > at)) return; // room for it
      clip().notes.push({ note_id: live.nextNoteId++, pitch, start_time: at, duration: int(1, 4) / 16, velocity: int(1, 127) });
      own(clip().notes[clip().notes.length - 1]);
    }],
    ['edits a device note', () => {
      const n = deviceNotes()[int(0, deviceNotes().length - 1)];
      if (!n) return;
      n.velocity = n.velocity === 1 ? 2 : n.velocity - 1;
      own(n);
    }],
    ['deletes a note', () => {
      const n = clip().notes[int(0, clip().notes.length - 1)];
      if (!n) return;
      users.delete(n.note_id);
      clip().notes = clip().notes.filter((x) => x !== n);
    }],
  ];

  const check = (synced: boolean) => {
    const now = new Map(clip().notes.map((n) => [n.note_id, shape(n)]));
    for (const [id, was] of users) expect(now.get(id), `seed ${seed}, a user's note after: ${log.slice(-6).join(', ')}`).toBe(was);
    if (!synced) return;
    const mine = clip().notes.filter((n) => users.has(n.note_id));
    const want = fitted(d.api.clipNotes(d.api.getDev()).notes, mine);
    expect(deviceNotes().map(shape).sort(), `seed ${seed}, device notes after: ${log.slice(-6).join(', ')}`).toEqual(want.map(shape).sort());
  };

  for (let i = 0; i < STEPS; i += 1) {
    const isEdit = r() < 0.4;
    const [name, run] = isEdit ? edits[int(0, edits.length - 1)] : changes[int(0, changes.length - 1)];
    const print = JSON.stringify(d.api.clipNotes(d.api.getDev()));
    log.push(name);
    run();
    if (isEdit) live.fire('notes');
    check(!isEdit && JSON.stringify(d.api.clipNotes(d.api.getDev())) !== print); // a change that leaves the pattern alone writes nothing
  }
}

describe('live writing with the user editing the same clip', () => {
  it(`${RUNS} random sessions: their notes never change, and no device note is left behind`, () => {
    for (let seed = 1; seed <= RUNS; seed += 1) session(seed);
  }, 60000);
});
