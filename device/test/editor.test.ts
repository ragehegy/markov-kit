import { describe, expect, it } from 'vitest';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';
import { loadJsui } from './jsuiHarness';

function setup() {
  const objects = deviceObjects();
  const d = loadMaxJs({ patcher: fakePatcher(objects) });
  d.g.loaded();
  d.g.edit(1);
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
  return { ...d, find, long };
}

describe('editor tabs: Chance, Rules, Map', () => {
  it('Map page (2) shows the table, its boxes, the count, Reset and version', () => {
    const { g, find, long } = setup();
    g.page(2);
    for (const v of ['note_0', 'map_view', 'version_label']) expect(find(v).hidden, v).toBe(false);
    for (const n of ['States', 'Reset', 'Roll 1', 'Roll Count'].filter((l) => long(l))) expect(long(n).hidden, n).toBe(false);
    expect(find('cell_0_0').hidden).toBe(true);
  });
});

describe('Map page behaviour', () => {
  it('a Start dot moves the start note and the Start parameter', () => {
    const { g, api, long } = setup();
    g.startslot(2);
    expect(api.getDev().startIndex).toBe(2);
    expect(long('Start').value).toBe(3); // 1-based parameter, set without output
    expect(api.mapModel().rows.map((r: { start: boolean }) => r.start)).toEqual([false, false, true, false, false]);
  });

  it('a changed note shows its new name', () => {
    const { g, api } = setup();
    g.statenote(3, 60);
    expect(api.mapModel().rows[3].noteName).toBe('C3');
  });

  it('caps note names at 10 characters', () => {
    const { g, api } = setup();
    g.statename(0, 'BigRoomKick');
    expect(api.getDev().states[0].name).toBe('BigRoomKic');
  });

  it('shows the device version in the footer', () => {
    const { find, api } = setup();
    expect(find('version_label').text).toBe(`v${api.VERSION}`);
  });
});

describe('drum colours', () => {
  it('the Map and the pattern view use the same hues; Rest is grey', () => {
    const { api } = setup();
    const view = loadJsui('pattern_view.js').api;
    expect(api.DRUM_COLORS).toEqual(view.DRUM_COLORS);
    expect(api.mapModel().rows[0].color).toEqual(view.DRUM_COLORS[0]);
    expect(api.mapModel().rows[4].color).toEqual(api.REST_COLOR);
  });
});

describe('Chance page', () => {
  it('sends the chance view each drum with its colour and raw row weights', () => {
    const { find, api } = setup();
    const m = JSON.parse(String(find('chance_view').attrs.model?.[0]));
    expect(m.rows.map((r: { name: string }) => r.name)).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
    expect(m.rows[0].weights).toEqual(api.getDev().matrix[0]);
    expect(m.rows[4].isRest).toBe(true);
    expect(m.rows[4].color).toEqual(api.REST_COLOR);
  });

  it('setrow stores an edited row as given (not normalised), leaves other rows, marks changes', () => {
    const { g, api } = setup();
    const before = api.getDev().matrix.map((r: number[]) => r.slice());
    g.setrow(1, 0.5, 0, 0.5, 0, 1);
    const m = api.getDev().matrix;
    expect(m[1]).toEqual([0.5, 0, 0.5, 0, 1]);
    expect(m[0]).toEqual(before[0]);
    expect(api.getDev().dirty).toBe(true);
  });

  it('setrow ignores bad input: wrong row, wrong length, negative or non-numbers, all zero', () => {
    const { g, api } = setup();
    const before = JSON.stringify(api.getDev().matrix);
    g.setrow(9, 1, 1, 1, 1, 1);
    g.setrow(0, 1, 1);
    g.setrow(0, 1, -1, 1, 1, 1);
    g.setrow(0, 1, 'x', 1, 1, 1);
    g.setrow(0, 0, 0, 0, 0, 0);
    expect(JSON.stringify(api.getDev().matrix)).toBe(before);
  });

  it('the chance view and the Size / Edge button belong to the Chance page', () => {
    const { g, find } = setup();
    expect(find('chance_view').hidden).toBe(false);
    expect(find('chance_mode').hidden).toBe(false);
    g.page(2);
    expect(find('chance_view').hidden).toBe(true);
    expect(find('chance_mode').hidden).toBe(true);
  });
});

