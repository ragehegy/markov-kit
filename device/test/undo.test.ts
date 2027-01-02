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
    d.g.loaded(); // Live 11 sends [live.thisdevice]'s bang again after every Undo and Redo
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

  it('does not read the whole kit again: that alone blocks Live for a sixth of a second', () => {
    const d = setup(new FakeLive().withRack(KIT));
    d.g.statenote(0, 45);
    d.tasks.flush();
    const old = d.stored().pop()!;
    d.g.statenote(0, 46);
    d.tasks.flush();
    const read = d.g.readPads;
    let reads = 0;
    d.g.readPads = (id: number) => {
      reads += 1;
      return read(id);
    };
    d.restore(old);
    expect(d.kick()).toBe(45);
    expect(reads).toBe(0);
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

describe('a removed note with rolls and a start', () => {
  const rows = (d: ReturnType<typeof setup>) => d.api.mapModel().rows.map((r: { name: string; roll: number; start: boolean }) => `${r.name} ${r.roll}${r.start ? ' start' : ''}`);
  const ready = () => {
    const d = setup();
    for (const [i, v] of [[1, 20], [2, 30], [3, 40]]) d.g.rollchance(i, v);
    d.g.start(3);
    const sent: string[] = [];
    for (const o of d.objects.filter((x) => /^(Roll \d|Start|States)$/.test(x.longname ?? ''))) o.message = (cmd) => sent.push(`${o.longname} ${cmd}`);
    return { ...d, sent };
  };

  it('the others keep their roll and start without writing to a parameter: one Undo brings all back', () => {
    const d = ready();
    const before = d.api.serialize();
    const saves = d.stored().length;
    d.g.removenote(0);
    expect(rows(d)).toEqual(['Snare 20', 'Hats 30 start', 'Perc 40', 'Rest 0']);
    expect(d.sent).toEqual([]);
    expect(d.stored().length).toBe(saves + 1);
    const after = d.stored().pop()!;
    d.restore(before);
    expect(rows(d)).toEqual(['Kick 0', 'Snare 20', 'Hats 30 start', 'Perc 40', 'Rest 0']);
    d.restore(after);
    expect(rows(d)).toEqual(['Snare 20', 'Hats 30 start', 'Perc 40', 'Rest 0']);
    expect(d.sent).toEqual([]);
  });

  it('afterwards a knob and the type switch still belong to their own row', () => {
    const d = ready();
    d.g.removenote(0);
    d.g.pattern(1);
    d.g.edit(1);
    d.g.page(2);
    const knob = (n: number) => d.objects.find((o) => o.longname === `Roll ${n}`)!;
    expect(knob(2).rect[1]).toBe(d.find('note_0').rect[1]);
    expect([1, 2, 3, 4, 5].map((n) => knob(n).hidden)).toEqual([true, false, false, false, true]); // Kick's and the rest's
    d.g.rollchance(1, 77); // Roll 2: Snare's
    expect(rows(d)[0]).toBe('Snare 77');
    d.g.nexttype(0);
    d.g.nexttype(0);
    expect(rows(d)).toEqual(['Snare 77 start', 'Hats 30', 'Perc 40', 'Rest 0']);
    expect(d.sent).toEqual(['Start set', 'Start set'].slice(0, d.sent.length));
    expect(d.sent.length).toBeGreaterThan(0);
  });

  it('removing the Start note is one Undo step too: Start goes to the first note and back', () => {
    const d = ready();
    const before = d.api.serialize();
    d.g.removenote(2); // Hats, the Start note
    expect(rows(d)).toEqual(['Kick 0 start', 'Snare 20', 'Perc 40', 'Rest 0']);
    expect(d.sent).toEqual([]);
    d.restore(before);
    expect(rows(d)).toEqual(['Kick 0', 'Snare 20', 'Hats 30 start', 'Perc 40', 'Rest 0']);
  });

  it('Start automated to a removed note plays the first note, not the last', () => {
    const d = ready();
    d.g.removenote(0);
    d.g.start(1); // Kick's
    expect(d.api.getDev().startIndex).toBe(0);
  });

  it('a note added in place of the removed Start note doesn\'t take the start', () => {
    const d = ready();
    d.g.removenote(2);
    d.g.numstates(5);
    expect(d.api.mapModel().rows.map((r: { start: boolean }) => r.start)).toEqual([true, false, false, false, false]);
  });

  it('removing the last note while it is Start moves Start to the first note', () => {
    const d = ready();
    d.g.numstates(6);
    d.g.start(6);
    d.g.removenote(5);
    expect(d.api.getDev().startIndex).toBe(0);
  });

  it('Start stays on the first note when more notes go after the Start note', () => {
    const byRemoving = ready();
    for (const row of [2, 2, 1]) {
      byRemoving.g.removedAt = 0; // not a double-click
      byRemoving.g.removenote(row);
    }
    expect(rows(byRemoving)).toEqual(['Kick 0 start', 'Rest 0']);
    const byCount = ready();
    byCount.g.removenote(2);
    byCount.g.numstates(2);
    expect(rows(byCount)).toEqual(['Kick 0 start', 'Snare 20']);
  });

  it('in any order of removing, adding, turning knobs and undoing, every note keeps its roll and start', () => {
    let seed = 7;
    const int = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 15; run += 1) {
      const d = setup();
      const knobs = d.objects.filter((o) => /^Roll \d$/.test(o.longname ?? ''));
      for (const k of knobs) k.message = (cmd, v) => { if (cmd === 'float') d.g.rollchance(Number(k.longname!.slice(5)) - 1, v); };
      const read = () => d.api.mapModel().rows.map((r: { name: string; roll: number; start: boolean }) => ({ name: r.name, roll: r.roll, start: r.start }));
      let want = read();
      for (let i = 0; i < 40; i += 1) {
        const row = int(want.length);
        const act = int(4);
        if (act === 0 && want.length > 2 && want[row].name !== 'Rest') {
          const saved = d.api.serialize();
          const startSlot = d.api.getDev().startSlot;
          d.g.removedAt = 0;
          d.g.removenote(row);
          if (int(3) === 0) {
            d.restore(saved);
            d.g.start(startSlot + 1); // Live puts the parameter back as well, if it was written
          } else {
            const left = want.filter((_: unknown, j: number) => j !== row);
            want = left.map((r: { start: boolean }, j: number) => (want[row].start ? { ...r, start: j === 0 } : r));
          }
        } else if (act === 1 && want.length < 8) {
          d.g.numstates(want.length + 1);
          const added = read().pop();
          want = [...want, { name: added.name, roll: added.roll, start: false }];
        } else if (act === 2) {
          const value = int(100);
          d.g.rollchance(d.api.getDev().slots[row], value);
          want = want.map((r: object, j: number) => (j === row ? { ...r, roll: value } : r));
        } else if (act === 3) {
          d.g.start(d.api.getDev().slots[row] + 1);
          want = want.map((r: object, j: number) => ({ ...r, start: j === row }));
        }
        expect(read(), `run ${run}, action ${i} (${act}, row ${row})`).toEqual(want);
        expect(d.api.getDev().slots.slice(0, 8).every((slot: number) => slot < 8)).toBe(true);
      }
    }
  });

  it('a type click writes the Start parameter only when Start moves', () => {
    const d = ready(); // Hats is Start
    d.g.nexttype(0); // Kick becomes the rest
    expect(d.sent).toEqual([]);
    d.g.nexttype(0); // and then the Start
    expect(d.sent).toEqual(['Start set']);
  });

  it('a preset\'s rolls stay when its note count arrives after them', () => {
    const d = ready();
    d.g.statesparam(5);
    d.g.removenote(0);
    d.g.statesparam(4);
    d.g.rollchance(0, 60); // Roll 1, whose note was removed
    d.g.statesparam(5);
    expect(d.sent).toEqual([]);
    expect(rows(d)[4]).toMatch(/ 60$/);
  });

  it('a note added after the Set is opened again has no roll left over from a removed one', () => {
    const d = ready();
    d.g.removenote(1);
    const again = setup();
    again.restore(d.stored().pop()!);
    for (const [i, v] of [[1, 20], [2, 30], [3, 40]]) again.g.rollchance(i, v);
    again.g.numstates(5);
    expect(rows(again)[4]).toMatch(/ 0$/);
  });

  it('a note added later starts without the removed note\'s roll', () => {
    const d = ready();
    d.g.removenote(1);
    d.g.numstates(5);
    expect(rows(d)[4]).toMatch(/ 0$/);
  });

  it('a Set saved after a removal opens the same; damaged slots fall back to the plain order', () => {
    const d = ready();
    d.g.removenote(0);
    const data = d.stored().pop()!;
    const again = setup();
    again.restore(data);
    for (const [i, v] of [[1, 20], [2, 30], [3, 40]]) again.g.rollchance(i, v);
    again.g.start(3);
    expect(rows(again)).toEqual(rows(d));
    for (const bad of [data.slice(0, -1), [...data.slice(0, -1), 0], [...data, 9]]) expect(d.api.deserialize(bad).slots).toEqual(Array.from({ length: 16 }, (_, i) => i));
    for (let k = 0; k < 3; k += 1) d.g.removenote(0);
    d.g.numstates(8);
    expect(d.api.getDev().slots.slice(0, 8).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); // every row has a knob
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

describe('a note moved to another pad takes the name of that pad', () => {
  const PADS = [[36, 'Kick'], [37, 'Rim'], [38, 'Snare'], [39, 'Clap'], [40, 'Snare Room'], [42, 'Hats'], [46, 'Open Hat']].map(([note, name]) => ({ note: note as number, name: name as string }));
  const names = (d: ReturnType<typeof setup>) => d.api.getDev().states.map((s: { name: string }) => s.name);
  const move = (d: ReturnType<typeof setup>, row: number, ...notes: number[]) => {
    for (const n of notes) d.g.statenote(row, n);
    d.tasks.flush();
  };

  it('a pad of the same kind, as in v0.2.1, and of another kind', () => {
    const d = setup(new FakeLive().withRack(PADS));
    expect(names(d)).toEqual(['Kick', 'Snare', 'Hats', 'Rim', 'Rest']);
    move(d, 1, 39, 40);
    expect(names(d)[1]).toBe('SnareRoom');
    move(d, 1, 39);
    expect(names(d)[1]).toBe('Clap');
  });

  it('once the mouse rests, in the same save: one Undo step that brings back note and name', () => {
    const d = setup(new FakeLive().withRack(PADS));
    d.g.rule('Snare', 'every', 4, 'x', 2);
    const before = d.api.serialize();
    const saves = d.stored().length;
    const calls = d.live.calls.length;
    for (const n of [39, 40, 41, 42, 43, 44, 45, 46]) d.g.statenote(1, n);
    expect(names(d)[1]).toBe('Snare'); // not every pad on the way
    d.tasks.flush();
    expect(names(d)[1]).toBe('OpenHat');
    expect(d.stored().length).toBe(saves + 1);
    expect(d.live.calls.length).toBe(calls); // the pads are known: nothing is read from Live
    const after = d.stored().pop()!;
    d.restore(before);
    expect([names(d)[1], d.api.getDev().states[1].note]).toEqual(['Snare', 38]);
    d.restore(after);
    expect([names(d)[1], d.api.getDev().states[1].note]).toEqual(['OpenHat', 46]);
    expect(d.stored().length).toBe(saves + 1);
  });

  it('an empty pad, no Rack or Follow Rack off: the name stays', () => {
    const d = setup(new FakeLive().withRack(PADS));
    move(d, 1, 39, 41); // over Clap to an empty pad
    expect(names(d)[1]).toBe('Snare');
    d.g.followrack(0);
    move(d, 1, 39);
    expect(names(d)[1]).toBe('Snare');
    const bare = setup();
    move(bare, 1, 39);
    expect(names(bare)[1]).toBe('Snare');
  });

  it('a name typed by hand stays, unless the pad is of its kind (as in v0.2.1)', () => {
    const d = setup(new FakeLive().withRack(PADS));
    d.g.statename(1, 'Boom');
    move(d, 1, 39);
    expect(names(d)[1]).toBe('Boom');
    d.g.statenote(0, 39);
    d.g.statename(0, 'Thud'); // typed before the drag was saved
    d.tasks.flush();
    expect(names(d)[0]).toBe('Thud');
  });

  it('two notes on one pad get different names, and rules follow', () => {
    const d = setup(new FakeLive().withRack(PADS));
    move(d, 0, 39);
    move(d, 1, 39);
    expect(names(d).slice(0, 2)).toEqual(['Clap', 'Clap2']);
    move(d, 1, 46);
    expect(names(d)[1]).toBe('OpenHat');
  });

  it('Rest keeps its name, and a row removed meanwhile is not named', () => {
    const d = setup(new FakeLive().withRack(PADS));
    move(d, 4, 39);
    expect(names(d)[4]).toBe('Rest');
    d.g.statenote(1, 39);
    d.g.removenote(0);
    d.tasks.flush();
    expect(names(d)).toEqual(['Clap', 'Hats', 'Rim', 'Rest']);
  });
});
