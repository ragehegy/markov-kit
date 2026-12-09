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

describe('editor tabs: Chance, Rolls, Rules, Drums', () => {
  it('Drums page (3) shows the drum rows, chips, Start radios, count, Reset and version', () => {
    const { g, find, long } = setup();
    g.page(3);
    for (const v of ['name_0', 'note_0', 'note_name_0', 'rest_0', 'start_0', 'drum_chips', 'version_label']) expect(find(v).hidden, v).toBe(false);
    expect(long('States').hidden).toBe(false);
    expect(long('Reset').hidden).toBe(false);
    expect(find('cell_0_0').hidden).toBe(true);
  });

  it('Rolls page hides the roll slider and name of the Rest drum', () => {
    const { g, find, long } = setup();
    g.page(1);
    expect(long('Roll 4').hidden).toBe(false); // Perc
    expect(long('Roll 5').hidden).toBe(true); // Rest (slot 4)
    expect(find('roll_name_4').hidden).toBe(true);
    g.staterest(4, 0); // no rest any more: its slider comes back
    expect(long('Roll 5').hidden).toBe(false);
  });
});

describe('Drums page behaviour', () => {
  it('Start radios: one on, clicking another moves the start drum and the Start parameter', () => {
    const { g, api, find, long } = setup();
    expect(find('start_0').value).toBe(1);
    expect(find('start_1').value).toBe(0);
    g.startslot(2);
    expect(api.getDev().startIndex).toBe(2);
    expect(long('Start').value).toBe(3); // 1-based parameter, set without output
    expect(find('start_2').value).toBe(1);
    expect(find('start_0').value).toBe(0);
  });

  it('shows note names next to the numbers, "off" for silent drums', () => {
    const { g, find } = setup();
    expect(find('note_name_0').text).toBe('C1'); // 36
    expect(find('note_name_1').text).toBe('D1'); // 38
    expect(find('note_name_2').text).toBe('F#1'); // 42
    expect(find('note_name_4').text).toBe('off'); // Rest, -1
    g.statenote(3, 60);
    expect(find('note_name_3').text).toBe('C3');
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
  it('chips and roll sliders use the same hues as the pattern view; Rest is grey', () => {
    const { find, long, api } = setup();
    const view = loadJsui('pattern_view.js').api;
    expect(api.DRUM_COLORS).toEqual(view.DRUM_COLORS);
    const chips = JSON.parse(String(find('drum_chips').attrs.model?.[0]));
    expect(chips.colors[0]).toEqual(view.DRUM_COLORS[0]);
    expect(chips.colors[4]).toEqual(api.REST_COLOR);
    expect(long('Roll 2').attrs.slidercolor?.slice(0, 3)).toEqual(view.DRUM_COLORS[1]);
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

  it('the chance view and the Size | Edge tab belong to the Chance page', () => {
    const { g, find } = setup();
    expect(find('chance_view').hidden).toBe(false);
    expect(find('chance_mode').hidden).toBe(false);
    g.page(3);
    expect(find('chance_view').hidden).toBe(true);
    expect(find('chance_mode').hidden).toBe(true);
  });
});

