// The Map page: notes, rolls, type and remove icon in one table.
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
    expect(model().rows.map((r: { note: number }) => r.note)).toEqual([36, 38, 42, 37, -1]);
    expect(model().canRemove).toBe(true);
  });
});

describe('the remove icon', () => {
  const at = (ms: number) => ({ Date: class { getTime() { return ms; } } });

  it('one click removes the row; the second click of a double-click removes nothing', () => {
    const { g, names } = setup();
    Object.assign(g, at(10_000));
    g.removenote(1);
    expect(names()).toEqual(['Kick', 'Hats', 'Perc', 'Rest']);
    Object.assign(g, at(10_300));
    g.removenote(1);
    expect(names()).toHaveLength(4);
    Object.assign(g, at(10_600));
    g.removenote(1);
    expect(names()).toEqual(['Kick', 'Perc', 'Rest']);
  });

  it('works with roll knobs that report back at once, as Live\'s do, whatever the pattern holds', () => {
    for (const row of [0, 1, 2, 3]) {
      const d = setup();
      for (let i = 0; i < 8; i += 1) {
        d.long(`Roll ${i + 1}`).message = (cmd, v) => {
          if (cmd === 'float') d.g.rollchance(i, v);
        };
      }
      d.g.rollchance(3, 40);
      const saved = d.outlets.filter((o) => o.n === 4).length;
      d.g.removenote(row);
      expect(d.names()).toHaveLength(4);
      expect(Math.max(...d.api.getDev().sequence)).toBeLessThan(4);
      expect(d.model().rows.map((r: { roll: number }) => r.roll)).toEqual(row === 3 ? [0, 0, 0, 0] : [0, 0, 40, 0]);
      expect(d.outlets.filter((o) => o.n === 4).length).toBe(saved + 1);
      expect(d.model().rows).toHaveLength(4);
    }
  });

  it('never removes the rest, a row that is not there, or one of the last two notes', () => {
    const { g, names, model } = setup();
    for (const i of [4, 7, -1]) g.removenote(i);
    expect(names()).toHaveLength(5);
    g.numstates(2);
    expect(model().canRemove).toBe(false);
    g.removenote(0);
    expect(names()).toHaveLength(2);
  });
});

describe('the type switch', () => {
  const types = (d: ReturnType<typeof setup>) => d.model().rows.map((r: { rest: boolean; start: boolean }) => (r.rest ? 'R' : '') + (r.start ? 'S' : '') || '-').join(' ');

  it('normal, Rest, Start, normal: a round gives both types back to the notes that had them', () => {
    const d = setup();
    expect(types(d)).toBe('S - - - R');
    d.g.nexttype(1);
    expect(types(d)).toBe('S R - - -');
    d.g.nexttype(1);
    expect(types(d)).toBe('- S - - R');
    expect(d.long('Start').value).toBe(2); // the Start parameter follows, 1-based
    d.g.nexttype(1);
    expect(types(d)).toBe('S - - - R');
    expect(d.long('Start').value).toBe(1);
  });

  it('from Start, another note becomes Start: there is always one', () => {
    const d = setup();
    d.g.nexttype(0);
    expect(types(d)).toBe('- S - - R');
    d.g.nexttype(0);
    expect(types(d)).toBe('R S - - -');
    d.g.nexttype(0);
    expect(types(d)).toBe('S - - - R');
  });

  it('from Rest: Start, normal, and back; there may be no rest', () => {
    const d = setup();
    d.g.nexttype(4);
    expect(types(d)).toBe('- - - - S');
    d.g.nexttype(4);
    expect(types(d)).toBe('S - - - -');
    d.g.nexttype(4);
    expect(types(d)).toBe('S - - - R');
  });

  it('clicking another row starts from what is there', () => {
    const d = setup();
    d.g.nexttype(1); // Snare is the rest now
    d.g.nexttype(2); // Hats takes it
    expect(types(d)).toBe('S - R - -');
    d.g.nexttype(2); // and gives it back to Snare, not to the old Rest row
    expect(types(d)).toBe('- R S - -');
  });

  it('every row, from every start: one Start, at most one rest, and three clicks change nothing', () => {
    for (let start = 1; start <= 5; start += 1) {
      for (let row = 0; row < 5; row += 1) {
        const d = setup();
        d.g.start(start);
        if (start === 5) d.g.staterest(1, 1); // Start on the rest row is a saved state of its own
        const before = types(d);
        for (let click = 0; click < 3; click += 1) {
          d.g.nexttype(row);
          expect(types(d).match(/S/g)).toHaveLength(1);
          expect((types(d).match(/R/g) ?? []).length).toBeLessThanOrEqual(1);
        }
        expect(types(d), `start ${start}, row ${row}`).toBe(before);
      }
    }
  });

  it('with two notes it still leaves one Start', () => {
    const d = setup();
    d.g.numstates(2);
    d.g.nexttype(0);
    expect(types(d)).toBe('- S');
  });

  it('a row that is not there does nothing', () => {
    const d = setup();
    const before = types(d);
    d.g.nexttype(-1);
    d.g.nexttype(7);
    expect(types(d)).toBe(before);
  });
});

describe('map_view.js', () => {
  const sent: unknown[][] = [];
  const { api, sandbox } = loadJsui('map_view.js', {
    outlet: (_n: number, ...a: unknown[]) => sent.push(a),
    mgraphics: { init() {}, redraw() {}, size: [224, 136] },
  });
  const view = sandbox as Record<'onclick' | 'roll', (x: number, y: number) => void> & { model(j: string): void };
  const rows = ['C1', 'D1', 'off'].map((noteName, i) => ({ note: [36, 38, -1][i], noteName, color: [1, 0, 0], rest: i === 2, start: i === 0 }));
  const load = (changes = {}) => view.model(JSON.stringify({ rows, canRemove: true, rowHeight: 20, ...changes }));
  const click = (x: number, y: number) => {
    sent.length = 0;
    view.onclick(x, y);
    return sent.slice();
  };
  const drawn = () => {
    const { g, ops } = recorder();
    api.draw(g, api.view(), 224, 136);
    return ops;
  };
  const text = () => drawn().filter((o) => o.op === 'text').map((o) => o.args[2]);
  const icons = () => drawn().filter((o) => o.args[0] === 'line' && (o.args[1] as number) > 200);

  it('a click on the type or the x is one message; nothing else is clickable', () => {
    load();
    expect(click(185, 35)).toEqual([['nexttype', 1]]);
    expect(click(185, 55)).toEqual([['nexttype', 2]]);
    expect(click(211, 35)).toEqual([['removenote', 1]]);
    for (const [x, y] of [[4, 15], [40, 35], [185, 4], [185, 75], [222, 35]]) expect(click(x, y), `${x},${y}`).toEqual([]);
  });

  it('the rest has no x, and no row has one with two notes left', () => {
    load();
    expect(icons()).toHaveLength(4); // two strokes each
    expect(click(211, 55)).toEqual([]);
    load({ canRemove: false });
    expect(icons()).toHaveLength(0);
    expect(click(211, 15)).toEqual([]);
  });

  it('the icon is an orange ring with an x, like unmap in the LFO, and fits the lowest row', () => {
    load({ rowHeight: 13 });
    const rings = drawn().filter((o) => o.args[0] === 'arc' && (o.args[1] as number) > 200);
    expect(rings).toHaveLength(2);
    for (const o of [...rings, ...icons()]) expect(o.color!.slice(0, 3)).toEqual([1, 0.612, 0.227]);
    expect((rings[0].args[3] as number) * 2 + 1).toBeLessThanOrEqual(11);
  });

  it('shows each type by name, and the note with its name except on the rest', () => {
    load();
    expect(text()).toEqual(['36', 'C1', '0', 'Start', '38', 'D1', '0', 'Normal', 'Rest']);
    load({ rows: [{ ...rows[2], start: true }] });
    expect(text()).toEqual(['Rest+']);
  });

  it('draws a knob per note, none for the rest, and follows a roll that moves', () => {
    load();
    const arcs = () => drawn().filter((o) => o.args[0] === 'arc' && (o.args[1] as number) < 200); // not the icons' rings
    expect(arcs()).toHaveLength(2); // two tracks at 0
    view.roll(0, 35);
    expect(text()).toContain('35');
    expect(arcs()).toHaveLength(3);
  });

  it('its columns are the layout columns', () => {
    expect(api.COLUMNS).toEqual(layout.MAP_COLUMNS);
    expect(api.HEADER).toBe(layout.MAP_TOP - 26);
    const device = setup();
    for (let notes = 2; notes <= 8; notes += 1) {
      device.g.numstates(notes);
      expect(api.fieldHeight(device.api.mapRowHeight(notes))).toBe(device.api.mapField(0).h);
    }
  });
});
