import { describe, expect, it } from 'vitest';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

function setup() {
  const objects = deviceObjects();
  const { g, api, outlets } = loadMaxJs({ patcher: fakePatcher(objects) });
  g.loaded();
  g.edit(1); // the page tests look inside the editor panel
  g.pattern(1);
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
  return { g, api, find, long, outlets };
}

describe('page switching', () => {
  it('starts on the Chance page: the chance table shown, rules and map hidden', () => {
    const { find, long } = setup();
    expect(find('cell_0_0').hidden).toBe(false);
    expect(find('chance_view').hidden).toBe(false);
    expect(find('pg_chance_lbl_title').hidden).toBe(false);
    expect(long('States').hidden).toBe(true);
    expect(find('name_0').hidden).toBe(true);
    expect(find('pg_map_lbl_title').hidden).toBe(true);
    expect(long('Roll 1').hidden).toBe(true);
    expect(find('rules_view').hidden).toBe(true);
    expect(find('pg_rules_lbl_title').hidden).toBe(true);
  });

  it('page 1 shows rules, page 2 the map with the rolls; always-visible controls never hide', () => {
    const { g, find, long } = setup();
    g.page(1);
    expect(find('rules_view').hidden).toBe(false);
    expect(find('cell_0_0').hidden).toBe(true);
    expect(long('Roll 1').hidden).toBe(true);
    g.page(2);
    expect(find('rules_view').hidden).toBe(true);
    for (const n of ['Roll 1', 'States']) expect(long(n).hidden, n).toBe(false);
    for (const v of ['map_view', 'name_0', 'note_0', 'pg_map_lbl_hits']) expect(find(v).hidden, v).toBe(false);
    for (const v of ['status', 'lane_0', 'ui_lbl_play']) expect(find(v).hidden).toBe(false);
    expect(long('Steps').hidden).toBe(false);
  });

  it('hides slots beyond the number of states, on every page', () => {
    const { g, find, long } = setup(); // 5 states
    expect(find('cell_4_4').hidden).toBe(false);
    expect(find('cell_0_5').hidden).toBe(true);
    expect(find('cell_5_0').hidden).toBe(true);
    g.page(2);
    expect(find('note_3').hidden).toBe(false);
    expect(find('note_4').hidden).toBe(true); // the rest plays no note
    expect(find('name_4').hidden).toBe(false);
    expect(find('note_5').hidden).toBe(true);
    expect(find('name_5').hidden).toBe(true);
    expect(long('Roll 4').hidden).toBe(false);
    expect(long('Roll 6').hidden).toBe(true);
    g.numstates(7);
    expect(long('Roll 6').hidden).toBe(false);
  });

  it('clamps bad page numbers and keeps the page through Reset', () => {
    const { g, api } = setup();
    g.page(9);
    expect(api.getDev().page).toBe(2);
    g.init();
    expect(api.getDev().page).toBe(2);
  });
});

describe('name labels', () => {
  it('lanes start with the drum name', () => {
    const { find } = setup();
    expect(find('lane_0').text).toMatch(/^Kick +[x.r]/);
    expect(find('lane_4').text).toBe('Rest  (rest)');
  });

  it('cuts long patterns to fit the lane', () => {
    const { g, find } = setup();
    g.steps(64);
    g.regenerate();
    const text = find('lane_0').text as string;
    expect(text.length).toBeLessThanOrEqual(6 + 24 + 3);
    expect(text.endsWith('...')).toBe(true);
  });
});
