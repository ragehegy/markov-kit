import { describe, expect, it } from 'vitest';
import { fakeTasks } from './fakeLive';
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
  it('starts on the Chance page: the chance table shown, drums, rolls and rules hidden', () => {
    const { find, long } = setup();
    expect(find('cell_0_0').hidden).toBe(false);
    expect(find('chance_view').hidden).toBe(false);
    expect(find('pg_chance_lbl_title').hidden).toBe(false);
    expect(long('States').hidden).toBe(true);
    expect(find('name_0').hidden).toBe(true);
    expect(find('pg_drums_lbl_title').hidden).toBe(true);
    expect(long('Roll 1').hidden).toBe(true);
    expect(find('rules_view').hidden).toBe(true);
    expect(find('pg_rules_lbl_title').hidden).toBe(true);
  });

  it('page 1 shows rolls, page 2 shows rules; always-visible controls never hide', () => {
    const { g, find, long } = setup();
    g.page(1);
    expect(long('Roll 1').hidden).toBe(false);
    expect(find('roll_name_0').hidden).toBe(false);
    expect(find('cell_0_0').hidden).toBe(true);
    g.page(2);
    expect(find('rules_view').hidden).toBe(false);
    expect(long('Roll 1').hidden).toBe(true);
    for (const v of ['status', 'lane_0', 'ui_lbl_play']) expect(find(v).hidden).toBe(false);
    expect(long('Steps').hidden).toBe(false);
  });

  it('hides slots beyond the number of states, on every page', () => {
    const { g, find, long } = setup(); // 5 states
    expect(find('cell_4_4').hidden).toBe(false);
    expect(find('cell_0_5').hidden).toBe(true);
    expect(find('cell_5_0').hidden).toBe(true);
    g.page(3);
    expect(find('name_4').hidden).toBe(false);
    expect(find('name_5').hidden).toBe(true);
    expect(find('start_5').hidden).toBe(true);
    g.page(1);
    expect(long('Roll 4').hidden).toBe(false);
    expect(long('Roll 6').hidden).toBe(true);
    expect(find('roll_name_6').hidden).toBe(true);
    g.numstates(7);
    expect(long('Roll 6').hidden).toBe(false);
  });

  it('clamps bad page numbers and keeps the page through Reset', () => {
    const { g, api } = setup();
    g.page(9);
    expect(api.getDev().page).toBe(3);
    g.init();
    expect(api.getDev().page).toBe(3);
  });
});

describe('name labels', () => {
  it('lanes start with the drum name; columns and roll dials are named', () => {
    const { find } = setup();
    expect(find('lane_0').text).toMatch(/^Kick +[x.r]/);
    expect(find('lane_4').text).toBe('Rest  (rest)');
    expect(find('roll_name_2').text).toBe('Hats');
    expect(find('roll_name_6').text).toBe('');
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

describe('Roll slider value', () => {
  it('shows the value under the slider while it moves, then the name again', () => {
    const tasks = fakeTasks();
    const objects = deviceObjects();
    const { g } = loadMaxJs({ patcher: fakePatcher(objects), globals: { Task: tasks.Task } });
    const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
    g.loaded();
    tasks.flush();
    g.rollchance(1, 40);
    expect(find('roll_name_1').text).toBe('40%');
    tasks.flush();
    expect(find('roll_name_1').text).toBe('Snar');
  });
});
