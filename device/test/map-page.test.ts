// The Map page: notes, rolls, rest and start in one table; select a row, then Delete.
import { describe, expect, it } from 'vitest';
import * as layout from '../src/ui-layout.mjs';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadJsui, recorder } from './jsuiHarness';
import { loadMaxJs } from './loadMaxJs';

const MAP = 2;

function setup() {
  const objects = deviceObjects();
  const d = loadMaxJs({ patcher: fakePatcher(objects) });
  d.g.loaded();
  d.g.edit(1);
  d.g.pattern(1);
  d.g.page(MAP);
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
  const model = () => JSON.parse(String(find('map_view').attrs.model?.[0]));
  const names = () => d.api.getDev().states.map((s: { name: string }) => s.name);
  return { ...d, find, long, model, names };
}

describe('Map rows', () => {
  it('has one roll knob per note and none for the rest', () => {
    const { g, long } = setup();
    expect([1, 2, 3, 4, 5, 6].map((i) => long(`Roll ${i}`).hidden)).toEqual([false, false, false, false, true, true]);
    g.staterest(4, 0);
    expect(long('Roll 5').hidden).toBe(false);
  });

  it('rows are min(20, 106 / notes) px and the controls follow them', () => {
    const { g, api, find, long } = setup();
    expect([2, 5, 6, 7, 8].map(api.mapRowHeight)).toEqual([20, 20, 17, 15, 13]);
    const gap = () => [find('note_1').rect[1] - find('note_0').rect[1], long('Roll 2').rect[1] - long('Roll 1').rect[1]];
    expect(gap()).toEqual([20, 20]);
    g.numstates(8);
    expect(gap()).toEqual([13, 13]);
    const last = find('note_7').rect;
    expect(last[1] + last[3]).toBeLessThanOrEqual(layout.MAP_TOP + 106);
  });

  it('a box Max keeps taller than a low row is centred on it', () => {
    const { g, find } = setup();
    const box = find('note_3');
    const set = box.setboxattr.bind(box);
    box.setboxattr = (name: string, value: unknown) => {
      const [x, y, w, h] = value as number[];
      set(name, [x, y, w, Math.max(17, h)]);
    };
    g.numstates(8); // 13 px rows: row 3 is 75 to 88
    expect(box.rect[1] + box.rect[3] / 2).toBeCloseTo(81.5, 0);
  });

  it('rows keep their place when the editor slides', () => {
    const { g, find } = setup();
    const [x, y] = find('note_2').rect;
    g.pattern(0);
    expect(find('note_2').rect.slice(0, 2)).toEqual([x - 213, y]);
    g.pattern(1);
    expect(find('note_2').rect.slice(0, 2)).toEqual([x, y]);
  });

  it('a moving roll goes to the view as one number', () => {
    const { g, find } = setup();
    g.rollchance(1, 34.6);
    expect(find('map_view').attrs.roll).toEqual([1, 35]);
  });

  it('the view gets names, colours, note names, rest and start', () => {
    const { model, api } = setup();
    expect(model().rows.map((r: { name: string }) => r.name)).toEqual(['Kick', 'Snare', 'Hats', 'Perc', 'Rest']);
    expect(model().rows.map((r: { noteName: string }) => r.noteName)).toEqual(['C1', 'D1', 'F#1', 'C#1', 'off']);
    expect(model().rows.map((r: { rest: boolean }) => r.rest)).toEqual([false, false, false, false, true]);
    expect(model().rows.map((r: { start: boolean }) => r.start)).toEqual([true, false, false, false, false]);
    expect(model().rows.map((r: { roll: number }) => r.roll)).toEqual([0, 0, 0, 0, 0]);
    expect(model().rows[0].color).toEqual(api.DRUM_COLORS[0]);
    expect(model().rows[4].color).toEqual(api.REST_COLOR);
  });
});

describe('select a note, then Delete', () => {
  it('a click selects; the selected row shows its name box', () => {
    const { g, find, model } = setup();
    expect(model().selected).toBe(-1);
    expect(find('name_1').hidden).toBe(true);
    g.selectnote(1);
    expect(model().selected).toBe(1);
    expect([0, 1, 2].map((i) => find(`name_${i}`).hidden)).toEqual([true, false, true]);
  });

  it('Delete removes the selected note, then nothing is selected: a second click removes nothing', () => {
    const { g, names, model } = setup();
    g.selectnote(1);
    g.deletenote();
    expect(names()).toEqual(['Kick', 'Hats', 'Perc', 'Rest']);
    expect(model().selected).toBe(-1);
    g.deletenote();
    expect(names()).toHaveLength(4);
  });

  it('Delete is dim with nothing selected, with Rest selected, and with two notes left', () => {
    const { g, find, names } = setup();
    const active = () => [find('map_delete').attrs.active?.[0], find('face_map_delete').attrs.active?.[0]];
    expect(active()).toEqual([0, 0]);
    g.selectnote(0);
    expect(active()).toEqual([1, 1]);
    g.selectnote(4);
    expect(active()).toEqual([0, 0]);
    g.deletenote();
    expect(names()).toHaveLength(5);
    g.numstates(2);
    g.selectnote(0);
    expect(active()).toEqual([0, 0]);
    g.deletenote();
    expect(names()).toHaveLength(2);
  });

  it('another tab, another note count, Reset and restored data clear the selection', () => {
    const { g, api, model } = setup();
    for (const change of [() => { g.page(0); g.page(MAP); }, () => g.numstates(6), () => g.init()]) {
      g.selectnote(1);
      change();
      expect(model().selected).toBe(-1);
    }
    g.selectnote(1);
    const other = api.serialize();
    g.statename(0, 'Boom');
    g.inlet = 1;
    g.list(...other);
    g.inlet = 0;
    expect(model().selected).toBe(-1);
  });

  it('changing a note keeps its row selected', () => {
    const { g, model } = setup();
    g.selectnote(2);
    g.statenote(2, 50);
    g.startslot(2);
    g.rollchance(2, 30);
    expect(model().selected).toBe(2);
  });
});

describe('map_view.js', () => {
  const sent: unknown[][] = [];
  const { api, sandbox } = loadJsui('map_view.js', {
    outlet: (_n: number, ...a: unknown[]) => sent.push(a),
    mgraphics: { init() {}, redraw() {}, size: [224, 136] },
  });
  const rows = ['Kick', 'Snare', 'Rest'].map((name, i) => ({ name, noteName: 'C1', color: [1, 0, 0], rest: i === 2, start: i === 0 }));
  const model = { rows, selected: 1, rowHeight: 20 };
  const click = (x: number, y: number) => {
    sent.length = 0;
    (sandbox as { onclick(x: number, y: number): void }).onclick(x, y);
    return sent.slice();
  };
  (sandbox as { model(j: string): void }).model(JSON.stringify(model));

  it('a click on a row selects it; the dots set Rest and Start', () => {
    expect(click(4, 15)).toEqual([['selectnote', 0]]);
    expect(click(40, 35)).toEqual([['selectnote', 1]]);
    expect(click(183, 35)).toEqual([['selectnote', 1], ['staterest', 1, 1]]);
    expect(click(183, 55)).toEqual([['selectnote', 2], ['staterest', 2, 0]]);
    expect(click(207, 35)).toEqual([['selectnote', 1], ['startslot', 1]]);
  });

  it('clicks above, below and beside the rows do nothing', () => {
    expect(click(40, 4)).toEqual([]);
    expect(click(40, 75)).toEqual([]);
    expect(click(222, 35)).toEqual([]);
  });

  it('Rest and Start are dots: filled when on, an outline when off', () => {
    const { g, ops } = recorder();
    api.draw(g, model, 224, 136);
    expect(ops.filter((o) => o.op === 'fillDot')).toHaveLength(2); // one rest, one start
    expect(ops.filter((o) => o.op === 'strokeDot')).toHaveLength(4);
  });

  it('draws a knob and its number per note, none for the rest, and follows a roll that moves', () => {
    const numbers = () => {
      const { g, ops } = recorder();
      api.draw(g, api.view(), 224, 136);
      return { text: ops.filter((o) => o.op === 'text').map((o) => o.args[2]), arcs: ops.filter((o) => o.args[0] === 'arc') };
    };
    expect(numbers().arcs).toHaveLength(2); // two tracks at 0
    (sandbox as { roll(i: number, v: number): void }).roll(0, 35);
    expect(numbers().text).toContain('35');
    expect(numbers().arcs).toHaveLength(3);
  });

  it('draws every name but the selected one (its name box is there)', () => {
    const { g, ops } = recorder();
    api.draw(g, model, 224, 136);
    const text = ops.filter((o) => o.op === 'text').map((o) => o.args[2]);
    expect(text).toContain('Kick');
    expect(text).not.toContain('Snare');
  });

  it('its columns are the layout columns', () => {
    expect(api.COLUMNS).toEqual(layout.MAP_COLUMNS);
    expect(api.HEADER).toBe(layout.MAP_TOP - 26);
  });
});
