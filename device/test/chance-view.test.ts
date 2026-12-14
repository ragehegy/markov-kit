import { describe, expect, it } from 'vitest';
import { loadJsui, recorder } from './jsuiHarness';

const W = 268;
const H = 120;
const KICK = [0.05, 0.2, 0.25, 0.2, 0.3];

function model() {
  const names = ['Kick', 'Snare', 'Hats', 'Perc', 'Rest'];
  const colors = [[0.9, 0.5, 0.4], [0.8, 0.6, 0.2], [0.4, 0.8, 0.5], [0, 0.8, 0.8], [0.36, 0.36, 0.36]];
  return {
    rows: names.map((name, i) => ({ name, color: colors[i], isRest: name === 'Rest', weights: i === 0 ? KICK : [0.2, 0.2, 0.2, 0.2, 0.2] })),
  };
}

describe('chance view maths', () => {
  const { api } = loadJsui('chance_view.js');

  it('row height: up to 16 px, shrinking so 8 rows fit', () => {
    expect(api.rowHeight(5)).toBe(16);
    expect(api.rowHeight(8)).toBe(10); // floor((95 - 14) / 8): the side labels take 11 px
  });

  it('segment widths follow weight / row sum and fill the bar', () => {
    const segs = api.segments(KICK, 100);
    expect(segs.map((s: { w: number }) => +s.w.toFixed(3))).toEqual([5, 20, 25, 20, 30]);
    expect(segs[4].x + segs[4].w).toBeCloseTo(100);
    expect(api.segmentAt(segs, 6)).toBe(1);
    expect(api.segmentAt(segs, 99)).toBe(4);
  });

  it('Size drag: changes one weight by row sum / 160 per pixel, never below 0', () => {
    const out = api.sizeDrag(KICK, 2, 16);
    expect(out[2]).toBeCloseTo(0.25 + 16 / 160);
    expect(out.filter((_: number, i: number) => i !== 2)).toEqual(KICK.filter((_, i) => i !== 2));
    expect(api.sizeDrag(KICK, 0, -500)[0]).toBe(0);
    expect(KICK).toEqual([0.05, 0.2, 0.25, 0.2, 0.3]); // input untouched
  });

  it('Edge drag: moves the border right of a segment; only it and its neighbour change; total kept', () => {
    const out = api.edgeDrag(KICK, 1, 20, 200); // 20 px of a 200 px bar = 10 % of the row
    expect(out[1]).toBeCloseTo(0.3);
    expect(out[2]).toBeCloseTo(0.15);
    expect(out.reduce((a: number, b: number) => a + b)).toBeCloseTo(1);
    const clamped = api.edgeDrag(KICK, 1, 200, 200);
    expect(clamped[2]).toBe(0);
    expect(clamped[1]).toBeCloseTo(0.45);
    const last = api.edgeDrag(KICK, 4, -20, 200); // last segment drags its left border
    expect(last[3]).toBeCloseTo(0.1);
    expect(last[4]).toBeCloseTo(0.4);
  });

  it('footer reads the selected row in percent with initials, "–" for Rest', () => {
    expect(api.footerText(model().rows, 0)).toBe('After Kick:  K5  S20  H25  P20  –30');
  });
});

describe('chance view drawing', () => {
  const { api } = loadJsui('chance_view.js');

  it('draws a stacked bar per drum in the drum colours, initial and percent on segments that fit', () => {
    const { g, ops } = recorder();
    api.draw(g, model(), 0, W, H);
    const kickBar = ops.filter((o) => o.op === 'fill' && o.args[1] === api.TOP && (o.args[2] as number) < W - 40);
    expect(kickBar.map((o) => o.color.slice(0, 3))).toEqual(model().rows.map((r) => r.color));
    const letters = ops
      .filter((o) => o.op === 'text' && o.args[1] === api.TOP + 11 && (o.args[0] as number) >= api.BAR_X)
      .map((o) => o.args[2]);
    expect(letters).toEqual(['S(20)', 'H(25)', 'P(20)', '–(30)']); // Kick at 5 % is too narrow
  });

  it('selected row name is bold white; footer shows that row', () => {
    const { g, ops } = recorder();
    api.draw(g, model(), 0, W, H);
    const kick = ops.find((o) => o.op === 'text' && o.args[2] === 'Kick')!;
    expect(kick.color.slice(0, 3)).toEqual([1, 1, 1]);
    expect(ops.some((o) => o.op === 'text' && String(o.args[2]).startsWith('After Kick'))).toBe(true);
  });

  it('shows a six-letter name like KickTL in full and cuts longer ones to fit', () => {
    const { g, ops } = recorder();
    const m = model();
    const v = { rows: m.rows.map((r, i) => (i === 0 ? { ...r, name: 'KickTL' } : i === 2 ? { ...r, name: 'ClosedHat' } : r)) };
    api.draw({ ...g, text_measure: (s: string) => [s.length * 5, 9] }, v, 0, W, H);
    const names = ops.filter((o) => o.op === 'text' && o.args[0] === 2).map((o) => o.args[2]);
    expect(names).toContain('KickTL');
    expect(names).toContain('Closed');
  });

  it('fits names with the same rule as the pattern, at least one letter', () => {
    const { g } = recorder();
    expect(api.fitName({ ...g, text_measure: (s: string) => [s.length * 6, 9] }, 'ClosedHat', 34)).toBe('Close');
    expect(api.fitName({ ...g, text_measure: () => [NaN, 9] }, 'KickTL', 34)).toBe('KickTL');
    expect(api.fitName({ ...g, text_measure: () => [99, 9] }, 'Kick', 34)).toBe('K');
  });
});

describe('chance view mouse', () => {
  function live() {
    const sent: unknown[][] = [];
    const h = loadJsui('chance_view.js', { outlet: (_n: number, ...a: unknown[]) => sent.push(a.flat()) });
    const s = h.sandbox as any;
    s.mgraphics = { size: [W, H], redraw: () => {} };
    s.model(JSON.stringify(model()));
    return { s, sent, api: h.api };
  }

  it('clicking a row selects it without sending anything', () => {
    const { s, sent, api } = live();
    s.onclick(100, api.TOP + 3 * (api.rowHeight(5) + 2) + 2, 1);
    s.ondrag(100, api.TOP + 3 * (api.rowHeight(5) + 2) + 2, 0);
    expect(s.getSelected()).toBe(3);
    expect(sent).toEqual([]);
  });

  it('a Size drag sends the whole row once, on release', () => {
    const { s, sent, api } = live();
    const y = api.TOP + 2;
    const segs = api.segments(KICK, W - api.BAR_X);
    const x = api.BAR_X + segs[2].x + 4; // inside Hats
    s.onclick(x, y, 1);
    s.ondrag(x + 8, y, 1);
    s.ondrag(x + 16, y, 1);
    expect(sent).toEqual([]);
    s.ondrag(x + 16, y, 0);
    expect(sent).toHaveLength(1);
    expect(sent[0][0]).toBe('setrow');
    expect(sent[0][1]).toBe(0);
    expect(sent[0][4]).toBeCloseTo(0.25 + 16 / 160);
  });

  it('Edge mode moves only two neighbours', () => {
    const { s, sent, api } = live();
    s.mode(1);
    const y = api.TOP + 2;
    const segs = api.segments(KICK, W - api.BAR_X);
    const x = api.BAR_X + segs[1].x + 4; // inside Snare: drags the Snare | Hats border
    s.onclick(x, y, 1);
    s.ondrag(x + 10, y, 0);
    const row = sent[0].slice(2) as number[];
    expect(row[0]).toBe(0.05);
    expect(row[3]).toBe(0.2);
    expect(row[1] + row[2]).toBeCloseTo(0.45);
  });
});

describe('chance view header line', () => {
  const { api } = loadJsui('chance_view.js');

  it('"Plays next" starts after "Playing now ↓" ends (they used to overlap)', () => {
    const { g, ops } = recorder();
    api.draw(g, model(), 0, W, H);
    const now = ops.find((o) => o.op === 'text' && String(o.args[2]).startsWith('Playing now'))!;
    const next = ops.find((o) => o.op === 'text' && String(o.args[2]).startsWith('Plays next'))!;
    expect((next.args[0] as number) - (now.args[0] as number)).toBeGreaterThanOrEqual(String(now.args[2]).length * 5);
  });
});
