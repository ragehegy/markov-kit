import { describe, expect, it } from 'vitest';
import { loadJsui, recorder } from './jsuiHarness';

const { api } = loadJsui('drum_chips.js');

describe('drum colour chips', () => {
  it('draws one 8x8 chip per drum, one row (14 px) apart, in the given colours', () => {
    const { g, ops } = recorder();
    const colors = [
      [0.9, 0.5, 0.4],
      [0.8, 0.6, 0.2],
      [0.36, 0.36, 0.36],
    ];
    api.draw(g, { colors }, 10, 96);
    const chips = ops.filter((o) => o.op === 'fill' && o.args[2] === 8);
    expect(chips.map((o) => o.args[1])).toEqual([3, 17, 31]);
    expect(chips.map((o) => o.color.slice(0, 3))).toEqual(colors);
  });

  it('draws nothing but the background when there are no drums', () => {
    const { g, ops } = recorder();
    api.draw(g, { colors: [] }, 10, 96);
    expect(ops.filter((o) => o.op === 'fill')).toHaveLength(1);
  });

  it('uses the same row pitch as the Drums page layout', async () => {
    const { DRUM_ROW } = await import('../src/ui-layout.mjs');
    expect(api.ROW).toBe(DRUM_ROW);
  });
});
