// Live's Undo of a Map change: quick, one step per change, and the device never saves a new
// state by itself afterwards (that would be another Undo step, and Undo would go in circles).
import { describe, expect, it } from 'vitest';
import { FakeLive, fakeTasks } from './fakeLive';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

const KIT = [[36, 'Kick'], [37, 'Rim'], [38, 'Snare'], [39, 'Clap'], [42, 'Hats']].map(([note, name]) => ({ note: note as number, name: name as string }));
const OTHER_KIT = [[48, 'Kick'], [50, 'Snare'], [54, 'Hats'], [56, 'Perc']].map(([note, name]) => ({ note: note as number, name: name as string }));
const OUT_STORE = 4;

/** A device with a stand-in for [pattr] and Live's Undo history of it. */
function setup(live = new FakeLive()) {
  const tasks = fakeTasks();
  const objects = deviceObjects();
  const d = loadMaxJs({ patcher: fakePatcher(objects), globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
  const stored = () => d.outlets.filter((o) => o.n === OUT_STORE).map((o) => o.args);
  const restore = (data: unknown[]) => {
    d.g.inlet = 1;
    d.g.list(...data);
    d.g.inlet = 0;
    tasks.flush();
  };
  d.g.loaded();
  tasks.flush();
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const kick = () => d.api.getDev().states[0].note as number;
  return { ...d, tasks, live, objects, stored, restore, find, kick };
}

describe('a Map change is one Undo step', () => {
  it('a drag over 12 notes saves once, when it rests; the row follows every step', () => {
    const d = setup();
    const before = d.stored().length;
    const seen = new Set<string>();
    for (let n = 37; n <= 48; n += 1) {
      d.g.statenote(0, n);
      seen.add(d.api.mapModel().rows[0].noteName);
    }
    expect(seen.size).toBe(12);
    expect(d.stored().length).toBe(before);
    d.tasks.flush();
    expect(d.stored().length).toBe(before + 1);
    expect(d.api.deserialize(d.stored().pop()!).states[0].note).toBe(48);
  });

  it('another change saves the waiting note with it, once', () => {
    const d = setup();
    const before = d.stored().length;
    d.g.statenote(0, 50);
    d.g.statename(1, 'Clap');
    d.tasks.flush();
    expect(d.stored().length).toBe(before + 1);
    expect(d.api.deserialize(d.stored().pop()!).states[0].note).toBe(50);
  });

  it('an Undo while a note waits to be saved wins', () => {
    const d = setup();
    const first = d.api.serialize();
    d.g.statenote(0, 50);
    d.tasks.flush();
    d.g.statenote(0, 51);
    const before = d.stored().length;
    d.restore(first);
    expect(d.kick()).toBe(36);
    expect(d.stored().length).toBe(before);
  });
});

describe('Undo with a Drum Rack', () => {
  it('goes back and forth through notes on empty pads without saving anything', () => {
    const d = setup(new FakeLive().withRack(KIT));
    for (const n of [45, 46, 47]) {
      d.g.statenote(0, n);
      d.tasks.flush();
    }
    const history = d.stored();
    for (const [step, note] of [[-2, 46], [-3, 45], [-2, 46], [-1, 47]]) {
      d.restore(history[history.length + step]);
      expect(d.kick()).toBe(note);
    }
    expect(d.stored().length).toBe(history.length);
  });

  it('back to the data from before the device mapped itself: maps again, saves nothing', () => {
    const d = setup(new FakeLive().withRack(OTHER_KIT));
    const factory = setup().api.serialize();
    d.restore(factory); // a preset for any kit: mapped and saved
    expect(d.kick()).toBe(48);
    const before = d.stored().length;
    d.restore(factory); // Undo of that save
    expect(d.kick()).toBe(48);
    expect(d.stored().length).toBe(before);
  });

  it('data saved with another kit still maps to the kit that is there now', () => {
    const live = new FakeLive().withRack(KIT);
    const d = setup(live);
    d.g.statenote(0, 45);
    d.tasks.flush();
    const old = d.stored().pop()!;
    live.swapKit(OTHER_KIT, 9);
    d.tasks.flush();
    d.restore(old);
    expect(d.kick()).toBe(48);
  });
});

describe('Undo of a kit swap', () => {
  it('leaves the notes set by hand for the kit that comes back, whatever comes first', () => {
    for (const dataFirst of [true, false]) {
      const live = new FakeLive().withRack(KIT);
      const d = setup(live);
      d.g.statenote(0, 45); // an empty pad, by hand
      d.tasks.flush();
      const before = d.stored().pop()!;
      live.swapKit(OTHER_KIT, 9);
      d.tasks.flush();
      expect(d.kick()).toBe(48);
      const saves = d.stored().length;
      const data = () => { d.g.inlet = 1; d.g.list(...before); d.g.inlet = 0; };
      if (dataFirst) data();
      live.swapKit(KIT, 12); // Live may give the kit another id
      if (!dataFirst) data();
      d.tasks.flush();
      expect(d.kick(), String(dataFirst)).toBe(45);
      expect(d.stored().length, String(dataFirst)).toBe(saves);
    }
  });

  it('turning Follow Rack on again still maps notes set by hand', () => {
    const d = setup(new FakeLive().withRack(KIT));
    d.g.followrack(0);
    d.g.statenote(0, 45);
    d.tasks.flush();
    d.g.followrack(1);
    d.tasks.flush();
    expect(d.kick()).toBe(36);
  });
});

describe('a long session', () => {
  it('saving the same notes many times does not forget what Undo needs', () => {
    const d = setup(new FakeLive().withRack(KIT));
    d.g.statenote(0, 45);
    d.tasks.flush();
    const old = d.stored().pop()!;
    d.g.statenote(0, 46);
    for (let i = 0; i < 1200; i += 1) {
      d.g.setrow(0, 1 + (i % 7), 1, 1, 1, 1); // a chance edit: the notes stay
      d.tasks.flush();
    }
    d.restore(old);
    expect(d.kick()).toBe(45);
  });
});

describe('Undo of a removed note', () => {
  it('brings it back and saves nothing, also when Live sends the Notes count first', () => {
    for (const countFirst of [true, false]) {
      const d = setup();
      const before = d.api.serialize();
      d.g.removenote(1);
      d.tasks.flush();
      const saves = d.stored().length;
      if (countFirst) d.g.numstates(5);
      d.restore(before);
      if (!countFirst) d.g.numstates(5);
      d.tasks.flush();
      expect(d.api.getDev().states.map((s: { name: string }) => s.name)).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
      expect(d.stored().length, String(countFirst)).toBe(saves);
    }
  });
});

describe('what the device remembers about a kit', () => {
  it('a Reset with Follow Rack off does not stop a preset from being mapped later', () => {
    const d = setup(new FakeLive().withRack(OTHER_KIT));
    const factory = setup().api.serialize();
    d.g.followrack(0);
    d.g.init();
    d.tasks.flush();
    d.g.followrack(1);
    d.g.statenote(0, 60);
    d.tasks.flush();
    d.restore(factory);
    expect(d.kick()).toBe(48);
  });

  it('data that cannot be read leaves a waiting edit to be saved', () => {
    const d = setup();
    const saves = d.stored().length;
    d.g.statenote(0, 50);
    d.restore([99, 'nonsense']);
    expect(d.stored().length).toBe(saves + 1);
  });
});

describe('Undo while writing to a clip', () => {
  it('takes the note back in the clip and the Map, and starts nothing new', () => {
    const live = new FakeLive().clip([], 4);
    const d = setup(live);
    d.g.clipmode(1);
    d.tasks.flush();
    d.g.write(1);
    d.tasks.flush();
    const clip = live.snapshot();
    const data = d.stored().pop()!;
    d.g.statenote(0, 61);
    d.tasks.flush();
    const pitches = () => live.slots[0][0]!.notes.map((n) => n.pitch);
    expect(pitches()).toContain(61);
    const saves = d.stored().length;
    const calls = live.calls.length;
    live.undoTo(clip);
    d.restore(data);
    expect(pitches()).not.toContain(61);
    expect(d.stored().length).toBe(saves);
    expect(live.calls.slice(calls).filter((c) => /add_new_notes|remove_notes/.test(c))).toEqual([]);
  });
});

describe('Live sends every control again on Undo', () => {
  it('controls that did not change move no box on the page', () => {
    const d = setup();
    d.g.pattern(1);
    d.g.edit(1);
    d.g.page(2);
    d.tasks.flush();
    let moves = 0;
    for (const o of d.objects) {
      const set = o.setboxattr.bind(o);
      o.setboxattr = (name, value) => {
        moves += 1;
        set(name, value);
      };
    }
    d.g.pattern(1);
    d.g.edit(1);
    d.g.page(2);
    d.restore(d.api.serialize());
    expect(moves).toBe(0);
    d.g.numstates(6); // a real change still does
    expect(moves).toBeGreaterThan(0);
  });
});
