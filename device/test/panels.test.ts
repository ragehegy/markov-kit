import { describe, expect, it } from 'vitest';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';
import { PANEL_WIDTHS } from '../src/ui-layout.mjs';

function setup() {
  const objects = deviceObjects();
  const d = loadMaxJs({ patcher: fakePatcher(objects) });
  d.g.loaded();
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const long = (n: string) => objects.find((o) => o.longname === n) as FakeObj;
  const widths = () => d.outlets.filter((o) => o.n === 2 && o.args[0] === 'width').map((o) => o.args[1]);
  return { ...d, find, long, widths };
}

describe('fold-out panels', () => {
  it('starts as the 176 px core strip: pattern and editor hidden', () => {
    const { find, long } = setup();
    expect(find('lane_0').hidden).toBe(true);
    expect(find('step_num').hidden).toBe(true);
    expect(find('page_tab').hidden).toBe(true);
    expect(find('cell_0_0').hidden).toBe(true);
    expect(long('Steps').hidden).toBe(false);
    expect(find('status').hidden).toBe(false);
  });

  it('sends the device width for each combination', () => {
    const { g, widths } = setup();
    g.pattern(1);
    g.edit(1);
    g.pattern(0);
    g.edit(0);
    const { core, pattern, edit } = PANEL_WIDTHS;
    expect(widths()).toEqual([core + pattern, core + pattern + edit, core + edit, core]);
  });

  it('Pattern shows the lanes; Edit shows the current page of the editor', () => {
    const { g, find, long } = setup();
    g.pattern(1);
    expect(find('lane_0').hidden).toBe(false);
    expect(find('cell_0_0').hidden).toBe(true);
    g.edit(1);
    expect(find('page_tab').hidden).toBe(false);
    expect(find('cell_0_0').hidden).toBe(false);
    expect(long('Roll 1').hidden).toBe(true); // Rolls page not selected
  });

  it('the editor slides left when the pattern panel is closed, and back when it opens', () => {
    const { g, find } = setup();
    const x = 393; // page_tab's laid-out x (fakePatcher), as if the pattern panel were open
    g.edit(1);
    expect(find('page_tab').rect[0]).toBe(x - PANEL_WIDTHS.pattern);
    g.pattern(1);
    expect(find('page_tab').rect[0]).toBe(x);
    g.pattern(0);
    expect(find('page_tab').rect[0]).toBe(x - PANEL_WIDTHS.pattern);
  });
});

describe('Apply and Seed states', () => {
  it('Apply lights up only when edits wait and Auto apply is off', () => {
    const { g, long } = setup();
    const apply = long('Regenerate');
    expect(apply.attrs.textcolor).toBeDefined();
    const idle = apply.attrs.textcolor;
    g.steps(12);
    const waiting = apply.attrs.textcolor;
    expect(waiting).not.toEqual(idle);
    g.regenerate();
    expect(apply.attrs.textcolor).toEqual(idle);
    g.autoregen(1);
    g.steps(9);
    expect(apply.attrs.textcolor).toEqual(idle);
  });

  it('Seed shows in the accent colour while Lock is off', () => {
    const { g, long } = setup();
    const locked = long('Seed').attrs.textcolor;
    g.seeded(0);
    expect(long('Seed').attrs.textcolor).not.toEqual(locked);
    g.seeded(1);
    expect(long('Seed').attrs.textcolor).toEqual(locked);
  });

  it('while unlocked the Seed box follows the playing seed; locking keeps that seed without "changed"', () => {
    const { g, api, long } = setup();
    g.seeded(0);
    g.steps(4);
    g.regenerate();
    for (let s = 0; s < 9; s += 1) g.pos(1, 1, s * 120, 480, 120, 4, 4); // loops twice: new seeds
    g.refreshui();
    const playing = api.getDev().activeSeed;
    expect(playing).not.toBe(1234);
    expect(long('Seed').value).toBe(playing);
    g.seeded(1);
    expect(api.getDev().seed).toBe(playing);
    expect(api.getDev().dirty).toBe(false);
    const sequence = Array.from(api.getDev().sequence);
    g.regenerate();
    expect(Array.from(api.getDev().sequence)).toEqual(sequence); // same groove kept
  });

  it('on load, Lock arriving after a restored seed keeps that seed', () => {
    const objects = deviceObjects();
    const { g, api } = loadMaxJs({ patcher: fakePatcher(objects) });
    g.seed(777); // Live restores the Seed parameter...
    g.seeded(1); // ...then Lock, before the device has built anything
    g.loaded();
    expect(api.getDev().seed).toBe(777);
    expect(api.getDev().activeSeed).toBe(777);
  });

  it('sends the pattern view its model: non-rest drums in colour order, hits and rolls, dirty flag', () => {
    const { g, find } = setup();
    g.rollchance(1, 100);
    g.regenerate();
    const view = find('pattern_view');
    const m = JSON.parse(String(view.attrs.model?.[0]));
    expect(m.steps).toBe(16);
    expect(m.dirty).toBe(false);
    expect(m.rows.map((r: { name: string }) => r.name)).toEqual(['Kick', 'Snare', 'Hats', 'Perc']);
    expect(m.rows.map((r: { color: number }) => r.color)).toEqual([0, 1, 2, 3]);
    expect(m.rows[0].cells).toMatch(/^x[.xr]{15}$/);
    expect(m.rows[1].cells).toContain('r'); // snare rolls always
    expect(m.rows[1].cells).not.toContain('x');
    g.steps(12);
    expect(JSON.parse(String(view.attrs.model?.[0])).dirty).toBe(true);
  });

  it('the pattern view belongs to the Pattern panel', () => {
    const { g, find } = setup();
    expect(find('pattern_view').hidden).toBe(true);
    g.pattern(1);
    expect(find('pattern_view').hidden).toBe(false);
  });
});
