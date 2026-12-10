import { describe, expect, it } from 'vitest';
import { loadJsui, recorder } from './jsuiHarness';

const W = 268;
const H = 136;
const DRUMS = [
  { name: 'Kick', color: [0.9, 0.5, 0.4] },
  { name: 'Snare', color: [0.8, 0.6, 0.2] },
  { name: 'Hats', color: [0.4, 0.8, 0.5] },
  { name: 'Rest', color: [0.36, 0.36, 0.36] },
];
const RULES = [
  { state: 'Kick', type: 'mod', n: 4, k: 0, multiplier: 16 },
  { state: 'Snare', type: 'list', steps: [4, 12], multiplier: 8 },
  { state: 'Snare', type: 'list', steps: [1], multiplier: 0 },
];

function model(selected = 0) {
  return { rules: RULES, selected, drums: DRUMS, startIndex: 0, steps: 16 };
}

describe('rules view: wording and strength', () => {
  const { api } = loadJsui('rules_view.js');

  it('cuts long step lists but keeps the strength in the list', () => {
    const long = { state: 'Kick', type: 'list', steps: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15], multiplier: 0 };
    const text = api.listText(long);
    expect(text.length).toBeLessThanOrEqual(26);
    expect(text).toMatch(/^Kick · step 2,3,4.*… · never$/);
    expect(api.listText({ ...long, multiplier: 16 })).toMatch(/… · ×16$/);
    expect(api.listText(RULES[0])).toBe('Kick · every 4 · ×16'); // short text unchanged
    // Cut at a comma or space, never inside a number or word.
    expect(api.listText({ state: 'Snare', type: 'list', steps: [4, 12, 20, 28], multiplier: 16 })).toBe('Snare · step 5,13… · ×16');
    expect(api.listText({ state: 'ClosedHat2', type: 'mod', n: 4, k: 2, multiplier: 0.13 })).toBe('ClosedHat2… · ×0.13');
    expect(api.listText({ state: 'ClosedHat2', type: 'list', steps: [11], multiplier: 0.33 })).toBe('ClosedHat2 · step… · ×0.33');
  });

  it('describes rules in 1-based steps', () => {
    expect(api.describe(RULES[0])).toBe('Kick · every 4 · ×16');
    expect(api.describe(RULES[1])).toBe('Snare · step 5,13 · ×8');
    expect(api.describe(RULES[2])).toBe('Snare · step 2 · never');
    expect(api.describe({ state: 'Hats', type: 'mod', n: 4, k: 2, multiplier: 1.5 })).toBe('Hats · every 4 from 3 · ×1.5');
  });

  it('strength slider: 0-25 % is never..no change in .05 steps, then log up to x16 in .25 steps', () => {
    expect(api.posToWeight(0)).toBe(0);
    expect(api.posToWeight(0.125)).toBe(0.5);
    expect(api.posToWeight(0.25)).toBe(1);
    expect(api.posToWeight(1)).toBe(16);
    expect(api.posToWeight(0.4375)).toBe(2); // 2^((.4375-.25)/.75*4) = 2
    for (const w of [0, 0.5, 1, 2, 4, 16]) expect(api.posToWeight(api.weightToPos(w))).toBe(w);
    expect(api.strengthText(0)).toBe('Never');
    expect(api.strengthText(1)).toBe('No change');
    expect(api.strengthText(8)).toBe('×8');
  });

  it('expands Every rules to step lists and toggles steps (step 0 locked)', () => {
    expect(api.ruleSteps(RULES[0], 16)).toEqual([0, 4, 8, 12]);
    expect(api.ruleSteps(RULES[1], 16)).toEqual([4, 12]);
    const toggled = api.toggleStep(RULES[0], 4, 16);
    expect(toggled).toMatchObject({ state: 'Kick', type: 'list', steps: [8, 12], multiplier: 16 });
    expect(api.toggleStep(RULES[1], 6, 16).steps).toEqual([4, 6, 12]);
    expect(api.toggleStep(RULES[1], 0, 16)).toBe(RULES[1]); // step 1 belongs to the start drum
  });
});

describe('rules view: drawing', () => {
  const { api } = loadJsui('rules_view.js');

  it('lists every rule with its drum colour chip and wording, selected row highlighted', () => {
    const { g, ops } = recorder();
    api.draw(g, model(1), W, H);
    const texts = ops.filter((o) => o.op === 'text').map((o) => o.args[2]);
    expect(texts).toEqual(expect.arrayContaining(['Kick · every 4 · ×16', 'Snare · step 5,13 · ×8']));
    expect(texts).toEqual(expect.arrayContaining(['Add', 'Delete', 'Clear', 'Every', 'Steps', '×8']));
    const chip = ops.find((o) => o.op === 'fill' && o.args[2] === 6 && o.args[1] === api.LIST_TOP + 4)!;
    expect(chip.color.slice(0, 3)).toEqual(DRUMS[0].color);
  });

  it('shows a hint instead of the editor when there are no rules', () => {
    const { g, ops } = recorder();
    api.draw(g, { ...model(), rules: [], selected: 0 }, W, H);
    expect(ops.some((o) => o.op === 'text' && String(o.args[2]).startsWith('Add a rule'))).toBe(true);
  });
});

describe('rules view: mouse', () => {
  function live(m = model(0)) {
    const sent: unknown[][] = [];
    const h = loadJsui('rules_view.js', { outlet: (_n: number, ...a: unknown[]) => sent.push(a.flat()) });
    const s = h.sandbox as any;
    s.mgraphics = { size: [W, H], redraw: () => {} };
    s.model(JSON.stringify(m));
    return { s, sent, api: h.api };
  }

  it('Add, Delete and Clear buttons send their messages', () => {
    const { s, sent, api } = live();
    for (const b of ['add', 'delete', 'clear'] as const) {
      const r = api.BUTTONS[b];
      s.onclick(r[0] + 2, r[1] + 2, 1);
    }
    expect(sent).toEqual([['ruleadd'], ['removerule'], ['clearrules']]);
  });

  it('clicking a rule in the list selects it', () => {
    const { s, sent, api } = live();
    s.onclick(10, api.LIST_TOP + api.ROW + 3, 1);
    expect(sent).toEqual([['selectrule', 1]]);
  });

  it('editor clicks send the edited rule as JSON: next drum, Steps mode, a strip step, strength', () => {
    const { s, sent, api } = live();
    const next = api.EDITOR.drumNext;
    s.onclick(next[0] + 2, next[1] + 2, 1);
    expect(sent[0][0]).toBe('ruleedit');
    expect(sent[0][1]).toBe(0);
    expect(JSON.parse(String(sent[0][2]))).toMatchObject({ state: 'Snare', type: 'mod', n: 4 });

    const strip = api.EDITOR.strip;
    const cellW = (strip[2] - 15) / 16;
    s.onclick(strip[0] + 2 * (cellW + 1) + 1, strip[1] + 2, 1); // step 3 (model 2)
    expect(JSON.parse(String(sent[1][2]))).toMatchObject({ type: 'list', steps: [2, 4, 8, 12] });

    const slider = api.EDITOR.strength;
    s.onclick(slider[0], slider[1] + 2, 1);
    s.ondrag(slider[0], slider[1] + 2, 0);
    expect(JSON.parse(String(sent.at(-1)![2])).multiplier).toBe(0);
  });
});
