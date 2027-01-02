import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FakeLive, fakeTasks } from './fakeLive';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

const KIT_505 = [{ note: 48, name: 'Bassdrum' }, { note: 49, name: 'Rimshot' }, { note: 50, name: 'Snaredrum' }, { note: 51, name: 'Closed Hi Hat' }];
const restore = (g: any, data: unknown[]) => { g.inlet = 1; g.list(...data); g.inlet = 0; };
const DNB = JSON.parse(readFileSync(new URL('../presets/DnB groove.json', import.meta.url), 'utf8')).markovdata;

function withLive(live: FakeLive) {
  const tasks = fakeTasks();
  const objects = deviceObjects();
  const d = loadMaxJs({ patcher: fakePatcher(objects), globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
  const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
  return { ...d, tasks, long };
}

describe('repros', () => {
  it('R1 stale converted roll overrides a newer slider value (old preset recalled on a running device)', () => {
    const t = withLive(new FakeLive());
    t.g.loaded(); t.tasks.flush();
    t.g.rollchance(0, 1); // the user set Roll 1 to 1 %
    restore(t.g, loadMaxJs().api.serialize().slice(0, -2)); // old preset: its data first...
    t.g.rollchance(0, 0); // ...then its Roll 1 = 0
    t.tasks.flushBelow(400);
    const sent = t.long('Roll 1').attrs.float?.[0];
    if (sent !== undefined) t.g.rollchance(0, sent); // the slider echoes what it was sent
    t.tasks.flush();
    expect({ sent, chance: t.api.getDev().rollChance[0] }).toEqual({ sent: undefined, chance: 0 });
  });

  it('R2 renaming the clip Write made makes the next Write leave the old notes', () => {
    const live = new FakeLive();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.loaded(); d.g.clipmode(1);
    d.g.write(1);
    live.slots[0][0]!.name = 'Verse'; // the user names the clip
    d.g.statenote(0, 61); // Kick moves to 61
    d.g.write(1);
    expect(live.slots[0][0]!.notes.filter((n) => n.pitch === 36).length).toBe(0);
  });

  it('R3 recalling a preset (DnB groove) forgets what Write put in the clip', () => {
    const live = new FakeLive();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.loaded(); d.g.clipmode(1);
    d.g.write(1);
    restore(d.g, DNB);
    d.g.rate(32); // a shorter pattern
    d.g.write(1);
    const out = d.api.clipNotes(d.api.getDev());
    expect(live.slots[0][0]!.notes.filter((n) => n.start_time >= out.length).length).toBe(0);
  });

  it('R4 a preset saved in another Set brings that Set\'s record: the clip written here is still known', () => {
    const a = new FakeLive();
    const da = loadMaxJs({ globals: { LiveAPI: a.LiveAPI() } });
    da.g.loaded(); da.g.clipmode(1); da.g.steps(32); da.g.regenerate(); da.g.write(1);
    const preset = da.api.serialize(); // user saves a preset (memory of Set A's slot 0)
    const b = new FakeLive();
    const db = loadMaxJs({ globals: { LiveAPI: b.LiveAPI() } });
    db.g.loaded(); db.g.clipmode(1); db.g.write(1); // Set B: 16 steps written, "Runner 1234"
    restore(db.g, preset);
    db.g.steps(32); db.g.regenerate();
    const clip = b.slots[0][0]!;
    expect({ notes: clip.notes.length, clipLength: clip.length }).toEqual({ notes: db.api.clipNotes(db.api.getDev()).notes.length, clipLength: 8 });
  });

  it('R5 after reopening, a scene inserted above does not mix up the records of same-named clips', () => {
    const live = new FakeLive();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.loaded(); d.g.clipmode(1);
    d.g.write(1); // slot 0: 16 steps
    d.g.clipmode(0); d.g.clipmode(1);
    d.g.steps(32); d.g.regenerate(); live.select(0, 1); d.g.write(1); // slot 1: 32 steps, same name
    const saved = d.api.serialize();
    d.g.notifydeleted();
    for (const c of live.slots[0]) if (c) c.id += 1000; // new session, new ids
    const r = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    restore(r.g, saved); r.g.loaded(); r.g.clipmode(1);
    for (const t of live.slots) t.splice(0, 0, null); // scene inserted at the top
    live.select(0, 1); // the 16-step clip now sits in slot 1
    expect(live.slots[0][1]!.length).toBe(4);
    expect(r.api.clipMemory()['1'].length).toBe(4); // not the 32-step pattern's record
  });

  it('R6 DnB groove recalled on a running device next to a 505 kit stays on empty pads', () => {
    const live = new FakeLive().withRack(KIT_505);
    const t = withLive(live);
    t.g.loaded(); t.tasks.flush(); // 2 s later
    restore(t.g, DNB);
    t.tasks.flush();
    expect(t.api.getDev().states.map((s: any) => s.note)).toEqual([48, 50, 51, 49, -1]);
  });

  it('R7 data arriving after loaded() keeps notes on empty pads', () => {
    const live = new FakeLive().withRack(KIT_505);
    const t = withLive(live);
    t.g.loaded();
    restore(t.g, DNB);
    t.tasks.flush();
    expect(t.api.getDev().states.map((s: any) => s.note)).toEqual([48, 50, 51, 49, -1]);
  });

  it('R8 notifydeleted leaves Write and roll Tasks scheduled', () => {
    const live = new FakeLive();
    const t = withLive(live);
    t.g.loaded(); t.tasks.flush(); t.g.clipmode(1);
    t.g.write(1);
    restore(t.g, loadMaxJs().api.serialize().slice(0, -2));
    t.g.rollchance(1, 0.4);
    t.g.notifydeleted();
    expect(t.tasks.pending()).toBe(0);
  });

  it('R9 a clip lengthened by hand to the next pattern length is shrunk later', () => {
    const live = new FakeLive();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.loaded(); d.g.clipmode(1);
    d.g.write(1); // 4 beats
    const c = live.slots[0][0]!;
    c.loop_end = 8; c.end_marker = 8; // the user lengthens it to 8
    d.g.steps(32); d.g.regenerate(); d.g.write(1); // 8 beats: fits, nothing to lengthen
    d.g.steps(16); d.g.regenerate(); d.g.write(1);
    expect([c.loop_end, c.end_marker]).toEqual([8, 8]);
  });

  it('R10 start marker moved after a Write: the old notes stay, hand notes go', () => {
    const live = new FakeLive();
    const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
    d.g.loaded(); d.g.clipmode(1);
    d.g.write(1);
    const c = live.slots[0][0]!;
    const kicks = c.notes.filter((n) => n.pitch === 36).map((n) => n.start_time);
    c.start_marker = 1; c.length = c.end_marker - 1; // the user moves the start marker one beat
    c.notes.push({ note_id: 9999, pitch: 36, start_time: 1 + kicks[1], duration: 0.1, velocity: 50 }); // hand note
    d.g.statenote(0, 61);
    d.g.write(1);
    const left36 = c.notes.filter((n) => n.pitch === 36);
    expect({ hand: left36.some((n) => n.note_id === 9999), oldDevice: left36.filter((n) => n.note_id !== 9999).length }).toEqual({ hand: true, oldDevice: 0 });
  });

  it('R11 a pattr list whose data equals what was stored does not cancel an old-roll conversion', () => {
    const t = withLive(new FakeLive());
    t.g.loaded(); t.tasks.flush();
    restore(t.g, loadMaxJs().api.serialize().slice(0, -2)); // old preset
    t.g.rollchance(1, 0.4);
    t.g.statenote(0, 40); // store(): lastStored is now the new-format data
    restore(t.g, t.api.serialize()); // [pattr] passes what it stores back (the patch wires it to inlet 1)
    restore(t.g, t.api.serialize()); // a new preset with the same data (or undo)
    t.g.rollchance(1, 1); // its Roll 2 = 1 %
    t.tasks.flush();
    expect(t.api.getDev().rollChance[1]).toBeCloseTo(0.01);
  });
});
