import { describe, expect, it } from 'vitest';
import { deviceObjects, fakePatcher, type FakeObj } from './fakePatcher';
import { loadMaxJs } from './loadMaxJs';

function setup() {
  const objects = deviceObjects();
  const { g, api, posts } = loadMaxJs({ patcher: fakePatcher(objects) });
  g.loaded();
  g.autoregen(1);
  g.edit(1);
  g.pattern(1);
  const find = (v: string) => objects.find((o) => o.varname === v) as FakeObj;
  const lastModel = (v: string) => JSON.parse(String(find(v).attrs.model[0]));
  return { g, api, posts, find, lastModel };
}

describe('rules editor messages', () => {
  it('ruleadd adds "first drum every 4 x2", selects it and updates the Rules view', () => {
    const { g, api, lastModel } = setup();
    g.ruleadd();
    g.ruleadd();
    expect(api.getDev().rules).toEqual([
      { state: 'Kick', type: 'mod', n: 4, k: 0, multiplier: 2 },
      { state: 'Kick', type: 'mod', n: 4, k: 0, multiplier: 2 },
    ]);
    const m = lastModel('rules_view');
    expect(m.selected).toBe(1);
    expect(m.rules).toHaveLength(2);
    expect(m.drums[0]).toMatchObject({ name: 'Kick' });
    expect(m.drums).toHaveLength(5);
  });

  it('ruleadd stops at the rule limit', () => {
    const { g, api, posts } = setup();
    for (let i = 0; i < 33; i += 1) g.ruleadd();
    expect(api.getDev().rules).toHaveLength(32);
    expect(posts.some((p) => p.includes('max 32 rules'))).toBe(true);
  });

  it('ruleedit replaces a rule after checking it; bad input is refused and the view reset', () => {
    const { g, api, posts, lastModel } = setup();
    g.ruleadd();
    g.ruleedit(0, JSON.stringify({ state: 'Snare', type: 'list', steps: [12, 4, 4], multiplier: 8 }));
    expect(api.getDev().rules[0]).toEqual({ state: 'Snare', type: 'list', steps: [4, 12], multiplier: 8 });
    expect(lastModel('rules_view').rules[0].state).toBe('Snare');
    for (const bad of [
      { state: 'Snare', type: 'mod', n: 0, k: 0, multiplier: 1 },
      { state: 'Snare', type: 'mod', n: 4, k: 4, multiplier: 1 },
      { state: 'Snare', type: 'list', steps: [], multiplier: 1 },
      { state: 'Snare', type: 'list', steps: [1.5], multiplier: 1 },
      { state: 'Snare', type: 'list', steps: [2], multiplier: 17 },
      { state: '', type: 'list', steps: [2], multiplier: 1 },
      { state: 'Snare', type: 'odd', multiplier: 1 },
    ]) {
      g.ruleedit(0, JSON.stringify(bad));
    }
    g.ruleedit(0, '{not json');
    g.ruleedit(5, JSON.stringify({ state: 'Kick', type: 'mod', n: 2, k: 0, multiplier: 1 })); // no rule 5
    expect(api.getDev().rules[0]).toEqual({ state: 'Snare', type: 'list', steps: [4, 12], multiplier: 8 });
    expect(posts.filter((p) => p.includes('rule edit rejected'))).toHaveLength(8);
  });

  it('rules change the pattern (engine applies them)', () => {
    const { g, api } = setup();
    g.ruleadd();
    g.ruleedit(0, JSON.stringify({ state: 'Snare', type: 'mod', n: 2, k: 1, multiplier: 0 }));
    const snare = api.getDev().states.findIndex((s: { name: string }) => s.name === 'Snare');
    const seq: number[] = api.getDev().sequence;
    expect(seq.filter((s, t) => t % 2 === 1 && s === snare)).toEqual([]);
  });

  it('selectrule updates the Rules view and the pattern rings', () => {
    const { g, lastModel } = setup();
    g.ruleadd();
    g.ruleedit(0, JSON.stringify({ state: 'Snare', type: 'list', steps: [4, 12], multiplier: 0 }));
    g.ruleadd();
    g.page(2);
    expect(lastModel('pattern_view').rule).toEqual({ row: 0, steps: [4, 8, 12], strong: true });
    g.selectrule(0);
    expect(lastModel('rules_view').selected).toBe(0);
    expect(lastModel('pattern_view').rule).toEqual({ row: 1, steps: [4, 12], strong: false });
  });

  it('rings show only on the Rules page with the editor open', () => {
    const { g, lastModel } = setup();
    g.ruleadd();
    expect(lastModel('pattern_view').rule).toBeUndefined(); // Chance page
    g.page(2);
    expect(lastModel('pattern_view').rule).toBeDefined();
    g.edit(0);
    expect(lastModel('pattern_view').rule).toBeUndefined();
  });
});

describe('pattern clicks on the Rules page', () => {
  function rulesPage() {
    const s = setup();
    s.g.ruleadd(); // Kick every 4
    s.g.page(2);
    return s;
  }

  it('a click on the rule\'s own drum toggles that step (Every becomes a step list)', () => {
    const { g, api } = rulesPage();
    g.patternclick('Kick', 4);
    expect(api.getDev().rules[0]).toEqual({ state: 'Kick', type: 'list', steps: [8, 12], multiplier: 2 });
    g.patternclick('Kick', 5);
    expect(api.getDev().rules[0].steps).toEqual([5, 8, 12]);
  });

  it('a click on another drum moves the rule there, keeping its steps plus the clicked one', () => {
    const { g, api } = rulesPage();
    g.patternclick('Hats', 6);
    expect(api.getDev().rules[0]).toEqual({ state: 'Hats', type: 'list', steps: [4, 6, 8, 12], multiplier: 2 });
    g.patternclick('Snare', 8);
    expect(api.getDev().rules[0]).toEqual({ state: 'Snare', type: 'list', steps: [4, 6, 8, 12], multiplier: 2 });
  });

  it('ignores step 1, other pages and the last step of a rule', () => {
    const { g, api, posts } = rulesPage();
    const before = api.getDev().rules[0];
    g.patternclick('Kick', 0);
    g.page(0);
    g.patternclick('Kick', 4);
    expect(api.getDev().rules[0]).toEqual(before);
    g.page(2);
    g.ruleedit(0, JSON.stringify({ state: 'Kick', type: 'list', steps: [3], multiplier: 2 }));
    g.patternclick('Kick', 3); // would leave no steps
    expect(api.getDev().rules[0].steps).toEqual([3]);
    expect(posts.some((p) => p.includes('step list is empty'))).toBe(true);
  });
});
