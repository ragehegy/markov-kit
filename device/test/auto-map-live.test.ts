import { describe, expect, it } from 'vitest';
import { FakeLive } from './fakeLive';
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
    d.g.loaded();
    expect(d.notes()[0]).toBe(38);
  });

  it('maps every note again when a pad changes', () => {
    const live = new FakeLive().withRack(KIT_808);
    const d = device(live);
    d.g.statenote(0, 38);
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
