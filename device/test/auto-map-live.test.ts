import { describe, expect, it } from 'vitest';
import { FakeLive, fakeTasks } from './fakeLive';
import { loadMaxJs } from './loadMaxJs';

const KIT_808 = [
  { note: 36, name: 'Kick 808' },
  { note: 37, name: 'Rim 808' },
  { note: 38, name: 'Snare 808' },
  { note: 42, name: 'Hihat Closed 808' },
];
const KIT_505 = [
  { note: 48, name: 'Bassdrum' },
  { note: 49, name: 'Rimshot' },
  { note: 50, name: 'Snaredrum' },
  { note: 51, name: 'Closed Hi Hat' },
];

function device(live: FakeLive) {
  const loaded = loadMaxJs({ globals: { LiveAPI: live.LiveAPI() } });
  const notes = () => loaded.api.getDev().states.map((s: { note: number }) => s.note);
  return { ...loaded, notes };
}

/** Acts as a saved Set that was mapped before: restores the device's data with the flag set. */
function asSavedSet(d: ReturnType<typeof device>) {
  const data = d.api.serialize();
  data[data.length - 2] = 1; // the flag, before the (empty) clip memory
  d.g.inlet = 1;
  d.g.list(...data);
  d.g.inlet = 0;
}

/** Saved data with the "notes mapped" flag set to v (before the clip memory, here empty). */
const FLAG_FROM_END = 2;
function withFlag(data: unknown[], v: number) {
  const copy = [...data];
  copy[copy.length - FLAG_FROM_END] = v;
  return copy;
}

function withTasks(live: FakeLive) {
  const tasks = fakeTasks();
  const d = loadMaxJs({ globals: { LiveAPI: live.LiveAPI(), Task: tasks.Task } });
  const notes = () => d.api.getDev().states.map((s: { note: number }) => s.note);
  return { ...d, tasks, notes };
}

describe('auto-map in the device', () => {
  it('maps notes from the Drum Rack after the device when it loads', () => {
    const live = new FakeLive().withRack(KIT_505);
    const d = device(live);
    d.g.loaded();
    expect(d.notes()).toEqual([48, 50, 51, 49, -1]);
  });

  it('keeps saved notes whose pads are filled on load', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.statenote(0, 38); // a hand-set Kick on the snare pad, saved with the Set
    asSavedSet(d);
    d.g.loaded();
    expect(d.notes()).toEqual([38, 36, 42, 37, -1]); // Snare's pad is taken, so it moves to the free one
  });

  it('does nothing without a Drum Rack', () => {
    const live = new FakeLive();
    const d = device(live);
    d.g.loaded();
    expect(d.notes()).toEqual([36, 38, 42, 37, -1]);
  });

  it('does not map on the observers firing while they are set up', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.statenote(0, 38);
    asSavedSet(d);
    d.g.loaded();
    expect(d.notes()[0]).toBe(38);
  });

  it('maps every note again when a pad changes', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.statenote(0, 38);
    asSavedSet(d);
    d.g.loaded();
    live.emptyPad(37);
    expect(d.notes().slice(0, 3)).toEqual([36, 38, 42]); // the hand-set Kick is mapped by name again
  });

  it('maps again when the kit is swapped for another Drum Rack', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.loaded();
    live.swapKit(KIT_505, 3);
    expect(d.notes()).toEqual([48, 50, 51, 49, -1]);
  });

  it('ignores other device changes on the track while the Rack stays the same', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.loaded();
    d.g.statenote(0, 60); // a hand edit after load
    live.fire('devices'); // e.g. an effect added after the Rack
    expect(d.notes()[0]).toBe(60);
  });

  it('does not change the pattern', () => {
    const live = new FakeLive().withRack(KIT_505);
    const plain = loadMaxJs();
    plain.g.loaded();
    const d = device(live);
    d.g.loaded();
    expect(d.api.getDev().sequence).toEqual(plain.api.getDev().sequence);
  });
});

describe('auto-map: fresh device, timing, edits', () => {
  const FULL_KIT = [
    { note: 36, name: 'Kick' }, { note: 37, name: 'Snare' }, { note: 38, name: 'Clap' },
    { note: 39, name: 'Hihat Closed' }, { note: 40, name: 'Rim' },
  ];

  it('a fresh device maps by name even when its default notes all land on filled pads', () => {
    const live = new FakeLive().withRack(FULL_KIT);
    const d = device(live);
    d.g.loaded();
    expect(d.notes()).toEqual([36, 37, 39, 40, -1]); // Snare on the Snare pad, not on Clap (38)
  });

  it('a saved Set that was mapped keeps its notes on load', () => {
    const live = new FakeLive().withRack(FULL_KIT);
    const first = device(live);
    first.g.loaded();
    first.g.statenote(1, 38); // the user moved Snare to the Clap pad by hand
    const saved = first.api.serialize();
    const again = device(new FakeLive().withRack(FULL_KIT));
    again.g.inlet = 1;
    again.g.list(...saved);
    again.g.inlet = 0;
    again.g.loaded();
    expect(again.notes()[1]).toBe(38);
  });

  it('saved data from before this flag is treated as already mapped', () => {
    const d0 = device(new FakeLive());
    const saved = d0.api.serialize().slice(0, -2); // the old format had no flag (nor clip memory)
    const d = device(new FakeLive().withRack(FULL_KIT));
    d.g.inlet = 1;
    d.g.list(...saved);
    d.g.inlet = 0;
    d.g.loaded();
    expect(d.notes()).toEqual([36, 38, 42, 37, -1].map((n) => (n === 42 ? 39 : n))); // only the empty-pad note (42) moves
  });

  it('does not map from observers firing while they are set up (nothing is scheduled)', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = withTasks(live);
    d.g.loaded();
    expect(d.tasks.pending()).toBe(0); // the first mapping closed the load window
    d.g.statenote(0, 60);
    expect(d.tasks.pending()).toBe(1); // only the note waiting to be saved
    d.tasks.flush();
    expect(d.notes()[0]).toBe(60);
  });

  it('waits for changes to settle, then maps once', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = withTasks(live);
    d.g.loaded();
    live.swapKit(KIT_505, 3);
    expect(d.notes()[0]).toBe(36); // not yet
    d.tasks.flush();
    expect(d.notes()).toEqual([48, 50, 51, 49, -1]);
  });

  it('a pad change right after a kit swap does not cancel finding the new Rack', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = withTasks(live);
    d.g.loaded();
    live.swapKit(KIT_505, 3); // devices changed
    live.fire('chains'); // and a pad change arrives before the wait ends
    d.tasks.flush();
    expect(d.notes()).toEqual([48, 50, 51, 49, -1]);
  });

  it('a new sample on a filled pad (its name changes) maps again', () => {
    const live = new FakeLive().withRack([{ note: 36, name: 'Kick' }, { note: 38, name: 'Thing' }]);
    const d = withTasks(live);
    d.g.loaded();
    expect(d.notes()[1]).toBe(38); // Snare: no match, keeps 38
    live.renamePad(38, 'Snare 909');
    live.renamePad(36, 'Snare Tight');
    d.tasks.flush();
    expect(d.notes()[1]).toBe(36); // lower of two snare pads
  });

  it('Reset maps the factory notes from the Rack again', () => {
    const live = new FakeLive().withRack(KIT_505);
    const d = device(live);
    d.g.loaded();
    d.g.statenote(0, 60);
    d.g.init();
    expect(d.notes()).toEqual([48, 50, 51, 49, -1]);
  });
});

describe('auto-map when Live calls back late', () => {
  function lateLive(pads = KIT_808) {
    const live = new FakeLive().withRack(pads);
    live.setupLater = true;
    return live;
  }

  it('set-up callbacks arriving after load do not overwrite a note set by hand', () => {
    const live = lateLive();
    const d = withTasks(live);
    d.g.loaded();
    d.g.statenote(0, 60);
    live.flushSetup();
    d.tasks.flush();
    expect(d.notes()[0]).toBe(60);
  });

  it('a saved Set keeps its notes when set-up callbacks arrive late', () => {
    const live = lateLive();
    const d = withTasks(live);
    d.g.statenote(1, 37); // Snare saved on the Rim pad (filled)
    asSavedSet(d);
    d.g.loaded();
    live.flushSetup();
    d.tasks.flush();
    expect(d.notes()[1]).toBe(37);
  });

  it('does not keep remapping: once callbacks settle nothing more is scheduled', () => {
    const live = lateLive();
    const d = withTasks(live);
    d.g.loaded();
    for (let i = 0; i < 3; i++) {
      live.flushSetup();
      d.tasks.flush();
    }
    expect(d.tasks.pending()).toBe(0);
  });

  it('still maps when a pad really changes', () => {
    const live = lateLive();
    const d = withTasks(live);
    d.g.loaded();
    live.flushSetup();
    d.tasks.flush();
    live.renamePad(36, 'Clap 808');
    live.renamePad(38, 'Kick Big');
    d.tasks.flush();
    expect(d.notes()[0]).toBe(38);
  });
});

describe('auto-map and the Rack moving on the track', () => {
  it('a device inserted before the Rack does not change the mapping', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = withTasks(live);
    d.g.loaded();
    d.g.statenote(0, 60);
    live.devices = [live.devices[0], { id: 7, kind: 'synth' }, ...live.devices.slice(1)];
    live.fire('devices');
    d.tasks.flush();
    expect(d.notes()[0]).toBe(60); // same Rack: nothing to map
    live.renamePad(36, 'Clap 808');
    live.renamePad(38, 'Kick Big');
    d.tasks.flush();
    expect(d.notes()[0]).toBe(38); // its pads are still read through the Rack's id
  });

  it('deleting the device stops every observer and wait', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = withTasks(live);
    d.g.loaded();
    live.swapKit(KIT_505, 3);
    d.g.notifydeleted();
    expect(live.observers).toHaveLength(0);
    d.tasks.flush();
    expect(d.notes()[0]).toBe(36);
  });
});

describe('auto-map: a saved Set keeps its notes when things arrive after load', () => {
  const SAVED_SNARE = 37; // Snare saved on the Rim pad (filled in KIT_808)

  function savedDevice(live: FakeLive) {
    const d = withTasks(live);
    d.g.statenote(1, SAVED_SNARE);
    asSavedSet(d);
    return d;
  }

  it('the Drum Rack shows up after load', () => {
    const live = new FakeLive();
    const d = savedDevice(live);
    d.g.loaded();
    live.swapKit(KIT_808, 2);
    d.tasks.flush();
    expect(d.notes()[1]).toBe(SAVED_SNARE);
  });

  it("the Rack's pads are filled after load", () => {
    const live = new FakeLive().withRack([]);
    const d = savedDevice(live);
    d.g.loaded();
    live.withRack(KIT_808, 2); // same Rack, pads filled now
    live.fire('chains');
    d.tasks.flush();
    expect(d.notes()[1]).toBe(SAVED_SNARE);
  });

  it('the saved data arrives after load, then the Rack', () => {
    const live = new FakeLive();
    const d = withTasks(live);
    d.g.loaded();
    d.g.statenote(1, SAVED_SNARE);
    asSavedSet(d);
    live.swapKit(KIT_808, 2);
    d.tasks.flush();
    expect(d.notes()[1]).toBe(SAVED_SNARE);
  });

  it('after that first mapping, a real pad change maps every note again', () => {
    const live = new FakeLive();
    const d = savedDevice(live);
    d.g.loaded();
    live.swapKit(KIT_808, 2);
    d.tasks.flush();
    live.renamePad(37, 'Clap 808');
    d.tasks.flush();
    expect(d.notes()[1]).toBe(38); // mapped by name now: Snare finds "Snare 808"
  });
});


describe('auto-map: the saved-notes guard only covers loading', () => {
  const SAVED_SNARE = 37;

  it('a Set opened with no Rack maps by name when a kit is dropped in later', () => {
    const live = new FakeLive();
    const d = withTasks(live);
    d.g.statenote(1, SAVED_SNARE);
    asSavedSet(d);
    d.g.loaded();
    d.tasks.flush(); // the load window closes
    live.swapKit(KIT_808, 2);
    d.tasks.flush();
    expect(d.notes()[1]).toBe(38); // Snare follows "Snare 808"
  });

  it('saved data restored later (undo, a preset) does not turn the guard back on', () => {
    const live = new FakeLive().withRack(KIT_808, 2);
    const d = withTasks(live);
    d.g.loaded();
    d.tasks.flush();
    d.g.statenote(1, SAVED_SNARE);
    asSavedSet(d); // like undo restoring the data mid-session
    expect(d.notes()[1]).toBe(SAVED_SNARE); // the restored notes stand...
    live.swapKit(KIT_505, 3);
    d.tasks.flush();
    expect(d.notes()[1]).toBe(50); // ...until the kit really changes: Snare -> "Snaredrum"
  });

  it('the Rack is there at load and the data arrives late: the saved notes stay', () => {
    const live = new FakeLive().withRack(KIT_808, 2);
    const d = withTasks(live);
    d.g.loaded(); // a fresh device maps by name first
    d.g.statenote(1, SAVED_SNARE);
    asSavedSet(d); // data arrives inside the load window
    live.fire('chains'); // Live calls back late
    d.tasks.flushBelow(2000);
    expect(d.notes()[1]).toBe(SAVED_SNARE);
  });
});

describe('auto-map: load window ends on an event; restores on a running device map', () => {
  const KIT_TOMS = [
    { note: 36, name: 'Kick 808' },
    { note: 38, name: 'Tom Low' },
    { note: 42, name: 'Crash' },
    { note: 45, name: 'Snare 808' },
    { note: 46, name: 'Closed Hat' },
  ];

  it('a heavy Set: pads filled long after load still keep the saved notes', () => {
    const live = new FakeLive().withRack([]);
    const d = withTasks(live);
    d.g.statenote(1, 37);
    asSavedSet(d);
    d.g.loaded();
    d.tasks.flushBelow(5000); // 5 s pass, the pads are still empty
    live.withRack(KIT_808, 2);
    live.fire('chains');
    d.tasks.flushBelow(5000);
    expect(d.notes()[1]).toBe(37);
  });

  it('after the first mapping, a kit swap maps by name at once', () => {
    const live = new FakeLive().withRack(KIT_808, 2);
    const d = withTasks(live);
    d.g.statenote(1, 37);
    asSavedSet(d);
    d.g.loaded(); // maps (keeps 37), and loading is over
    live.swapKit(KIT_505, 3);
    d.tasks.flushBelow(1000);
    expect(d.notes()[1]).toBe(50);
  });

  it('data never mapped, restored on a running device next to a kit, maps by name', () => {
    const live = new FakeLive().withRack(KIT_TOMS, 2);
    const d = withTasks(live);
    d.g.loaded();
    d.tasks.flush();
    const preset = withFlag(loadMaxJs().api.serialize(), 0); // a preset never mapped (DnB groove)
    d.g.inlet = 1;
    d.g.list(...preset);
    d.g.inlet = 0;
    d.tasks.flush();
    expect(d.notes()[0]).toBe(36);
    expect(d.notes()[1]).toBe(45); // Snare follows "Snare 808", not the Tom on 38
  });

  it('mapped data restored on a running device (Undo) keeps notes on filled pads, and stores nothing new', () => {
    const live = new FakeLive().withRack(KIT_808, 2);
    const d = withTasks(live);
    d.g.loaded();
    d.tasks.flush();
    d.g.statenote(3, -1); // Perc off, so Snare alone is on the Rim pad
    d.g.statenote(1, 37);
    const data = withFlag(d.api.serialize(), 1); // saved as mapped
    d.g.statenote(1, 38);
    const undo = () => {
      d.g.inlet = 1;
      d.g.list(...data);
      d.g.inlet = 0;
      d.tasks.flush();
    };
    undo();
    expect(d.notes()[1]).toBe(37);
    const settled = withFlag(d.api.serialize(), 1);
    const stores = d.outlets.filter((o) => o.n === 4).length;
    d.g.inlet = 1;
    d.g.list(...settled); // the same data again: nothing to map, nothing stored
    d.g.inlet = 0;
    d.tasks.flush();
    expect(d.outlets.filter((o) => o.n === 4).length).toBe(stores);
  });
});
