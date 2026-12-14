import { describe, expect, it } from 'vitest';
import { loadJsui, recorder } from './jsuiHarness';

const { api } = loadJsui('pattern_view.js');
const W = 200;
const H = 157;

function model(steps: number, rows: { name: string; color: number; cells: string }[], dirty = false) {
  return { steps, dirty, rows };
}

const FOUR = model(16, [
  { name: 'Kick', color: 0, cells: 'x....x.x..x.....' },
  { name: 'Snare', color: 1, cells: '.x....r..r..x.xr' },
  { name: 'Hats', color: 2, cells: '................' },
  { name: 'Perc', color: 3, cells: '..x........x....' },
]);

describe('pattern view layout', () => {
  it('shows up to 32 steps; longer patterns page with the playhead', () => {
    expect(api.pageFor(16, 5)).toEqual({ start: 0, shown: 16 });
    expect(api.pageFor(64, 40)).toEqual({ start: 32, shown: 32 });
    expect(api.pageFor(40, 35)).toEqual({ start: 32, shown: 8 });
    expect(api.pageFor(64, -1)).toEqual({ start: 0, shown: 32 });
  });

  it('numbers steps from 1, every 4 (every 8 above 16 shown), playhead number in accent', () => {
    const L = api.layout(FOUR, 6, W, H);
    expect(L.labels.filter((l: any) => !l.accent).map((l: any) => l.text)).toEqual(['1', '5', '9', '13']);
    // a regular number right next to the playhead's is dropped so they don't overlap
    expect(api.layout(FOUR, 7, W, H).labels.map((l: any) => l.text)).toEqual(['1', '5', '8', '13']);
    expect(L.labels.find((l: any) => l.accent).text).toBe('7');
    const long = api.layout(model(32, FOUR.rows.map((r) => ({ ...r, cells: r.cells.repeat(2) }))), -1, W, H);
    expect(long.labels.map((l: any) => l.text)).toEqual(['1', '9', '17', '25']);
  });

  it('shows the page range when the pattern is longer than 32 steps', () => {
    const v = model(64, FOUR.rows.map((r) => ({ ...r, cells: r.cells.repeat(4) })));
    expect(api.layout(v, 40, W, H).pageLabel).toBe('33–64');
    expect(api.layout(FOUR, 3, W, H).pageLabel).toBe('');
  });

  it('row height: capped at 18 px, shrinks so up to 7 drums fit', () => {
    expect(api.layout(FOUR, -1, W, H).rowH).toBe(18);
    const seven = model(16, Array.from({ length: 7 }, (_, i) => ({ name: `D${i}`, color: i, cells: '.'.repeat(16) })));
    const L = api.layout(seven, -1, W, H);
    expect(L.gridY + 7 * L.rowH + 6).toBeLessThanOrEqual(H - 4);
    expect(L.rowH).toBeGreaterThanOrEqual(17);
  });

  it('cells fill the grid width', () => {
    const L = api.layout(FOUR, -1, W, H);
    expect(L.gridX + 16 * L.cellW + 15).toBeCloseTo(W - 4, 5);
  });
});

describe('pattern view drawing', () => {
  function fills(v: unknown, head: number) {
    const { g, ops } = recorder();
    api.draw(g, v, head, W, H);
    return ops;
  }

  it('draws hits in the drum colour, empty cells dark', () => {
    const ops = fills(FOUR, -1);
    const L = api.layout(FOUR, -1, W, H);
    const at = (step: number, row: number) =>
      ops.find((o) => o.op === 'fill' && o.args[0] === L.gridX + step * (L.cellW + 1) && o.args[1] === L.gridY + row * (L.rowH + 1));
    expect(at(0, 0)!.color.slice(0, 3)).toEqual(api.DRUM_COLORS[0]);
    expect(at(1, 0)!.color.slice(0, 3)).toEqual(api.COLORS.empty.slice(0, 3));
    expect(at(4, 0)!.color.slice(0, 3)).toEqual(api.COLORS.beat.slice(0, 3)); // every 4th step lighter
  });

  it('marks rolls with a notch and the hit under the playhead with a white ring', () => {
    const ops = fills(FOUR, 6);
    expect(ops.filter((o) => o.op === 'fill' && o.args[2] === 2).length).toBe(3); // 3 rolls in Snare
    const rings = ops.filter((o) => o.op === 'stroke');
    expect(rings).toHaveLength(1); // Snare hit at step 6 is under the playhead
    expect(rings[0].color).toEqual([1, 1, 1, 1]);
  });

  it('draws drum names in their colour and dims everything but the background while edits wait', () => {
    const ops = fills({ ...FOUR, dirty: true }, -1);
    const kick = ops.find((o) => o.op === 'text' && o.args[2] === 'Kick')!;
    expect(kick.color.slice(0, 3)).toEqual(api.DRUM_COLORS[0]);
    expect(kick.color[3]).toBe(0.5);
    expect(ops[0].color[3]).toBe(1); // background stays solid
    expect(ops.filter((o) => o.op === 'fill').slice(1).every((o) => o.color[3] <= 0.5)).toBe(true);
  });
});

describe('pattern view: note names', () => {
  const named = (name: string) => model(16, [{ name, color: 0, cells: 'x'.repeat(16) }]);
  const label = (g: ReturnType<typeof recorder>['g'], ops: ReturnType<typeof recorder>['ops'], name: string) => {
    api.draw(g, named(name), -1, W, H);
    return ops.find((o) => o.op === 'text' && o.args[0] === 4)!.args[2];
  };

  it('shows a six-letter name like KickTL in full', () => {
    const { g, ops } = recorder();
    expect(label(g, ops, 'KickTL')).toBe('KickTL');
  });

  it('cuts a long name to what fits the label column, measured in Max', () => {
    const { g, ops } = recorder();
    const measured = { ...g, text_measure: (s: string) => [s.length * 6, 9] };
    const shown = label(measured, ops, 'ClosedHat');
    expect(shown).toBe('Close');
    expect(shown.length * 6).toBeLessThanOrEqual(31); // LABEL_W - 3
  });

  it('falls back to about 5 px a letter when Max gives no usable width', () => {
    for (const bad of [undefined, [NaN, 9], [], ['12', 9]]) {
      const { g, ops } = recorder();
      expect(label({ ...g, text_measure: () => bad }, ops, 'KickTL')).toBe('KickTL');
    }
  });

  it('keeps at least one letter however narrow', () => {
    const { g, ops } = recorder();
    expect(label({ ...g, text_measure: () => [99, 9] }, ops, 'Kick')).toBe('K');
  });
});

describe('pattern view: rule rings and clicks (Rules page)', () => {
  const view = () => FOUR;
  const ruleModel = (strong: boolean) => ({ ...view(), rule: { row: 1, steps: [4, 12], strong } });

  it('rings the rule steps on its row: accent to boost, red to weaken', () => {
    for (const strong of [true, false]) {
      const { g, ops } = recorder();
      api.draw(g, ruleModel(strong), -1, W, H);
      const L = api.layout(ruleModel(strong), -1, W, H);
      const rings = ops.filter((o) => o.op === 'stroke');
      expect(rings).toHaveLength(2);
      expect(rings[0].args[0]).toBeCloseTo(L.gridX + 4 * (L.cellW + 1) + 1.5);
      expect(rings[0].args[1]).toBeCloseTo(L.gridY + (L.rowH + 1) + 1.5);
      expect(rings[0].color.slice(0, 3)).toEqual(strong ? [1, 0.612, 0.227] : [0.878, 0.376, 0.306]);
    }
  });

  it('cellAt finds the row and step under a point', () => {
    const L = api.layout(view(), -1, W, H);
    expect(api.cellAt(L, 3, L.gridX + 5 * (L.cellW + 1) + 1, L.gridY + 2 * (L.rowH + 1) + 1)).toEqual({ row: 2, step: 5 });
    expect(api.cellAt(L, 3, 1, L.gridY + 1)).toBeNull();
  });

  it('clicks send patternclick only while a rule is shown, never for step 1', () => {
    const sent: unknown[][] = [];
    const h = loadJsui('pattern_view.js', { outlet: (_n: number, ...a: unknown[]) => sent.push(a.flat()) });
    const s = h.sandbox as any;
    s.mgraphics = { size: [W, H], redraw: () => {} };
    s.model(JSON.stringify(view()));
    const L = api.layout(view(), -1, W, H);
    const at = (step: number, row: number) => [L.gridX + step * (L.cellW + 1) + 1, L.gridY + row * (L.rowH + 1) + 1];
    s.onclick(...at(3, 0), 1);
    expect(sent).toEqual([]);
    s.model(JSON.stringify(ruleModel(true)));
    s.onclick(...at(3, 0), 1);
    s.onclick(...at(0, 1), 1);
    expect(sent).toEqual([['patternclick', view().rows[0].name, 3]]);
  });
});

describe('pattern view: clip behind', () => {
  const frame = (behind: boolean) => {
    const { g, ops } = recorder();
    api.draw(g, { ...FOUR, behind }, -1, W, H);
    return ops.filter((o: any) => o.op === 'stroke' && o.args[0] === 0.5 && o.args[2] === W - 1);
  };

  it('draws a 1 px accent frame round the view when the clip lags the pattern', () => {
    expect(frame(true)).toHaveLength(1);
    expect(frame(true)[0].color.slice(0, 3)).toEqual([1, 0.612, 0.227]);
  });

  it('draws no frame otherwise', () => {
    expect(frame(false)).toHaveLength(0);
  });
});
