import { describe, expect, it } from 'vitest';
import { loadMaxJs } from './loadMaxJs';

type State = { name: string; note: number; isRest: boolean };
type Pad = { note: number; name: string };

const { api } = loadMaxJs();
const map = (states: State[], pads: Pad[], mode: 'load' | 'change'): State[] => api.mapNotesToPads(states, pads, mode);

const DEFAULTS: State[] = [
  { name: 'Kick', note: 36, isRest: false },
  { name: 'Snare', note: 38, isRest: false },
  { name: 'Hats', note: 42, isRest: false },
  { name: 'Perc', note: 37, isRest: false },
  { name: 'Rest', note: -1, isRest: true },
];

// Pad names as Ableton's factory kits write them (from a Drum Rack's drum_pads).
const FACTORY_KIT: Pad[] = [
  { note: 36, name: 'Kick 808' },
  { note: 37, name: 'Rim 808' },
  { note: 38, name: 'Snare 808' },
  { note: 39, name: 'Clap 808' },
  { note: 42, name: 'Hihat Closed 808' },
  { note: 46, name: 'Hihat Open 808' },
  { note: 47, name: 'Tom Low 808' },
  { note: 49, name: 'Cymbal 808' },
];

const notes = (states: State[]) => states.map((s) => s.note);

describe('mapNotesToPads', () => {
  it('maps factory kit names on a kit change; equal fits go to the lower pad', () => {
    const kit: Pad[] = [
      { note: 48, name: 'BD Deep' },
      { note: 50, name: 'SD Tight' },
      { note: 52, name: 'Hi-Hat Closed' },
      { note: 54, name: 'Perc Shaker' },
      { note: 56, name: 'Kick Two' },
    ];
    expect(notes(map(DEFAULTS, kit, 'change'))).toEqual([48, 50, 52, 54, -1]);
  });

  it('knows the aliases: BD, Bass Drum, SD, HH, Hihat, CP', () => {
    const states: State[] = [
      { name: 'Kick', note: 0, isRest: false },
      { name: 'Snare', note: 0, isRest: false },
      { name: 'Hats', note: 0, isRest: false },
      { name: 'Clap', note: 0, isRest: false },
    ];
    expect(notes(map(states, [{ note: 40, name: 'Bass Drum 1' }, { note: 41, name: 'sd' }, { note: 42, name: 'HH closed' }, { note: 43, name: 'CP' }], 'change'))).toEqual([40, 41, 42, 43]);
    expect(notes(map(states, FACTORY_KIT, 'change'))).toEqual([36, 38, 42, 39]);
  });

  it('maps the pad names of the 505 Core Kit (read from Live 11.0.12)', () => {
    const kit505: Pad[] = [
      [36, 'Bassdrum'], [37, 'Rimshot'], [38, 'Snaredrum'], [39, 'Handclap'], [40, 'Conga Lo'],
      [41, 'Timbale'], [42, 'Closed Hi Hat'], [43, 'Conga Hi'], [44, 'Tom Lo'], [45, 'Tom Mid'],
      [46, 'Open Hi Hat'], [47, 'Tom Hi'], [48, 'Cowbell Lo'], [49, 'Crash'], [50, 'Hi Cowbell'], [51, 'Ride'],
    ].map(([note, name]) => ({ note: note as number, name: name as string }));
    const all: State[] = ['Kick', 'Snare', 'Hats', 'Perc', 'Rest', 'Tom', 'Ride', 'Clap'].map((name, i) => ({ name, note: 100 + i, isRest: name === 'Rest' }));
    expect(notes(map(all, kit505, 'change'))).toEqual([36, 38, 42, 37, 104, 44, 51, 39]);
  });

  it('never puts two notes on one pad: an unmatched note moves off a taken pitch', () => {
    const states: State[] = [...DEFAULTS, { name: 'Ride', note: 51, isRest: false }];
    // Perc matches the Shaker on 51; Ride has no pad, so it moves to a free filled pad
    const kit: Pad[] = [{ note: 36, name: 'Kick' }, { note: 38, name: 'Snare' }, { note: 42, name: 'Closed Hat' }, { note: 45, name: 'Fx' }, { note: 51, name: 'Shaker' }];
    const out = notes(map(states, kit, 'change'));
    expect(out).toEqual([36, 38, 42, 51, -1, 45]);
  });

  it('an unmatched note keeps a pitch nobody else took', () => {
    const states: State[] = [{ name: 'Kick', note: 0, isRest: false }, { name: 'Zap', note: 60, isRest: false }];
    expect(notes(map(states, [{ note: 36, name: 'Kick' }, { note: 60, name: 'Lead' }], 'change'))).toEqual([36, 60]);
  });

  it('matches whole words only: Tom is not in Custom or Bottom, Hat not in Chat, Ride not in Override', () => {
    const states: State[] = [
      { name: 'Tom', note: 1, isRest: false },
      { name: 'Hats', note: 2, isRest: false },
      { name: 'Ride', note: 3, isRest: false },
    ];
    const kit: Pad[] = [{ note: 40, name: 'Custom' }, { note: 41, name: 'Bottom' }, { note: 42, name: 'Chat' }, { note: 43, name: 'Override' }];
    expect(notes(map(states, kit, 'change'))).toEqual([1, 2, 3]);
  });

  it('picks the best pad, not the lowest: closed hat over open hat, plain snare over snare rim', () => {
    const states: State[] = [{ name: 'Snare', note: 0, isRest: false }, { name: 'Hats', note: 0, isRest: false }];
    const kit: Pad[] = [{ note: 37, name: 'Snare Rim' }, { note: 38, name: 'Snare' }, { note: 40, name: 'Open Hat' }, { note: 42, name: 'Closed Hat' }];
    expect(notes(map(states, kit, 'change'))).toEqual([38, 42]);
  });

  it('knows SN, CH, OH, KD', () => {
    const states: State[] = [{ name: 'Kick', note: 0, isRest: false }, { name: 'Snare', note: 0, isRest: false }, { name: 'Hats', note: 0, isRest: false }];
    expect(notes(map(states, [{ note: 35, name: 'KD 1' }, { note: 40, name: 'SN' }, { note: 44, name: 'OH' }, { note: 46, name: 'CH' }], 'change'))).toEqual([35, 40, 46]);
    expect(notes(map(states.slice(2), [{ note: 44, name: 'OH' }], 'change'))).toEqual([44]);
  });

  it('does not read short aliases inside longer words', () => {
    const states: State[] = [{ name: 'Snare', note: 0, isRest: false }];
    expect(notes(map(states, [{ note: 36, name: 'Bassdrum' }], 'change'))).toEqual([0]);
  });

  it('matches a custom name by the name itself, ignoring case', () => {
    const states: State[] = [{ name: 'Cowbell', note: 60, isRest: false }];
    expect(notes(map(states, [{ note: 56, name: 'COWBELL 909' }], 'change'))).toEqual([56]);
  });

  it('keeps the current note when no pad matches', () => {
    const states: State[] = [{ name: 'Ride', note: 51, isRest: false }];
    expect(notes(map(states, FACTORY_KIT, 'change'))).toEqual([51]);
  });

  it('never maps Rest', () => {
    const rest: State[] = [{ name: 'Rest', note: -1, isRest: true }];
    expect(notes(map(rest, [{ note: 36, name: 'Rest' }], 'change'))).toEqual([-1]);
  });

  it('gives each pad to one drum only', () => {
    const states: State[] = [
      { name: 'Kick', note: 0, isRest: false },
      { name: 'Kick', note: 1, isRest: false },
    ];
    expect(notes(map(states, [{ note: 36, name: 'Kick A' }], 'change'))).toEqual([36, 1]);
    expect(notes(map(states, [{ note: 36, name: 'Kick A' }, { note: 35, name: 'Kick B' }], 'change'))).toEqual([35, 36]);
  });

  it('on load keeps a saved note whose pad is filled and maps only the others', () => {
    const saved: State[] = [
      { name: 'Kick', note: 47, isRest: false }, // hand-set onto the tom pad: kept
      { name: 'Snare', note: 70, isRest: false }, // pad 70 empty: mapped by name
      { name: 'Hats', note: 42, isRest: false },
    ];
    expect(notes(map(saved, FACTORY_KIT, 'load'))).toEqual([47, 38, 42]);
  });

  it('on load does not hand a kept pad to another drum', () => {
    const saved: State[] = [
      { name: 'Snare', note: 70, isRest: false },
      { name: 'Perc', note: 38, isRest: false }, // kept on the snare pad
    ];
    expect(notes(map(saved, [{ note: 38, name: 'Snare' }], 'load'))).toEqual([70, 38]);
  });

  it('with no pads (no Drum Rack) changes nothing', () => {
    expect(map(DEFAULTS, [], 'change')).toEqual(DEFAULTS);
  });

  it('returns new objects and leaves the input alone', () => {
    const input = DEFAULTS.map((s) => ({ ...s }));
    const out = map(input, FACTORY_KIT, 'change');
    expect(input).toEqual(DEFAULTS);
    expect(out).not.toBe(input);
  });
});
