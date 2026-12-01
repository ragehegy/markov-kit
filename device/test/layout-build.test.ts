import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { applyLayout } from '../../scripts/device-layout.mjs';
import { CONTROLS, DEVICE_WIDTH, LABELS, PAGE_TAB } from '../src/ui-layout.mjs';

type Box = { box: Record<string, any> };
const DOC = readPatcher(parseAmxd(readFileSync(new URL('../Markov Kit.amxd', import.meta.url))));
const { doc, report } = applyLayout(DOC);
const boxes: Box[] = doc.patcher.boxes;
const byVar = (v: string) => boxes.find((b) => b.box.varname === v)?.box;
const byLong = (n: string) => boxes.find((b) => b.box.saved_attribute_attributes?.valueof?.parameter_longname === n)?.box;

describe('device layout', () => {
  it('finds every control and object it places', () => {
    expect(report.missing).toEqual([]);
  });

  it('moves controls to their new rects', () => {
    for (const [name, rect] of Object.entries(CONTROLS)) expect(byLong(name)?.presentation_rect).toEqual(rect);
    expect(byVar('cell_0_0')?.presentation_rect[0]).toBe(716);
    expect(byVar('lane_0')?.presentation_rect).toEqual([310, 18, 248, 15]);
  });

  it('fits the device: everything visible is inside 169 px and the device width', () => {
    for (const { box } of boxes) {
      if (box.presentation !== 1 || !box.presentation_rect) continue;
      const [x, y, w, h] = box.presentation_rect;
      expect(y + h, `${box.varname} bottom`).toBeLessThanOrEqual(169);
      expect(x + w, `${box.varname} right`).toBeLessThanOrEqual(DEVICE_WIDTH);
    }
    expect(doc.patcher.devicewidth).toBe(DEVICE_WIDTH);
  });

  it('removes the old labels and headers but no builder wiring', () => {
    expect(boxes.some((b) => /^mkvl_|^mkvb_h_/.test(b.box.varname || ''))).toBe(false);
    expect(boxes.some((b) => /^mkvb_cell_/.test(b.box.varname || ''))).toBe(true);
    expect(byVar('sum_0')?.presentation).toBe(0);
  });

  it('creates labels with page prefixes and the name labels markov.js fills', () => {
    for (const l of LABELS) {
      const v = l.page ? `pg_${l.page}_lbl_${l.id}` : `ui_lbl_${l.id}`;
      expect(byVar(v)?.text).toBe(l.text);
    }
    expect(byVar('col_name_7')).toBeDefined();
    expect(byVar('roll_name_0')).toBeDefined();
    expect(byLong('Roll 1')?.showname).toBe(0);
  });

  it('adds the Page tab wired through prepend page into markov.js, listed as a parameter', () => {
    const tab = byVar(PAGE_TAB.varname)!;
    const prepend = byVar(PAGE_TAB.prependVarname)!;
    const markov = byVar('markov')!;
    expect(tab.maxclass).toBe('live.tab');
    expect(tab.saved_attribute_attributes.valueof.parameter_enum).toEqual(['Drums', 'Rolls', 'Rules']);
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${tab.id}>${prepend.id}`);
    expect(links).toContain(`${prepend.id}>${markov.id}`);
    expect(doc.patcher.parameters[tab.id]).toEqual(['Page', 'Page', 0]);
  });

  it('gives every box a unique id and every cord valid ends', () => {
    const ids = boxes.map((b) => b.box.id);
    expect(new Set(ids).size).toBe(ids.length);
    const idSet = new Set(ids);
    for (const l of doc.patcher.lines) {
      expect(idSet.has(l.patchline.source[0])).toBe(true);
      expect(idSet.has(l.patchline.destination[0])).toBe(true);
    }
  });

  it('is idempotent', () => {
    expect(applyLayout(doc).doc).toEqual(doc);
  });
});
