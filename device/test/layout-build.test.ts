import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { applyLayout } from '../../scripts/device-layout.mjs';
import { CONTROLS, CONVERT, DEVICE_WIDTH, FIELD_STYLE, FIELD_STYLED, LABELS, MAX_WIDTH, NEW_TOGGLES, PAGE_TAB, PANEL_WIDTHS } from '../src/ui-layout.mjs';

type Box = { box: Record<string, any> };
const DOC = readPatcher(parseAmxd(readFileSync(new URL('../Seed Runner.amxd', import.meta.url))));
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
    expect(byVar('cell_0_0')?.presentation_rect[0]).toBe(436);
    expect(byVar('lane_0')?.presentation_rect).toEqual([183, 18, 200, 15]);
  });

  it('fits the device: everything is inside 169 px and the widest fold-out', () => {
    for (const { box } of boxes) {
      if (box.presentation !== 1 || !box.presentation_rect) continue;
      const [x, y, w, h] = box.presentation_rect;
      expect(y + h, `${box.varname} bottom`).toBeLessThanOrEqual(169);
      expect(x + w, `${box.varname} right`).toBeLessThanOrEqual(MAX_WIDTH);
    }
    expect(doc.patcher.devicewidth).toBe(DEVICE_WIDTH);
    expect(DEVICE_WIDTH).toBe(PANEL_WIDTHS.core);
  });

  it('keeps the always-visible controls inside the 176 px core strip', () => {
    for (const name of ['New Seed', 'Seed', 'Seeded', 'Regenerate', 'Auto Regen', 'Steps', 'Rate', 'Density', 'Stickiness', 'Gate', 'Velocity', 'Pattern', 'Edit']) {
      const [x, , w] = byLong(name)!.presentation_rect;
      expect(x + w, name).toBeLessThanOrEqual(PANEL_WIDTHS.core);
    }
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
    expect(byVar('note_name_7')).toBeDefined();
    expect(byVar('col_name_0')).toBeUndefined(); // the chance view replaced the grid's labels
    expect(byVar('roll_name_0')).toBeDefined();
    expect(byLong('Roll 1')?.showname).toBe(0);
  });

  it('adds the Page tab wired through prepend page into markov.js, listed as a parameter', () => {
    const tab = byVar(PAGE_TAB.varname)!;
    const prepend = byVar(PAGE_TAB.prependVarname)!;
    const markov = byVar('markov')!;
    expect(tab.maxclass).toBe('live.tab');
    expect(tab.saved_attribute_attributes.valueof.parameter_enum).toEqual(['Chance', 'Rolls', 'Rules', 'Map']);
    expect(tab.num_lines_presentation).toBe(1);
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${tab.id}>${prepend.id}`);
    expect(links).toContain(`${prepend.id}>${markov.id}`);
    expect(doc.patcher.parameters[tab.id]).toEqual(['Page', 'Page', 0]);
  });

  it('converts buttons and toggles to labelled live.text, and Velocity to a dial, keeping Long Names', () => {
    for (const [name, conv] of Object.entries(CONVERT)) {
      const box = byLong(name)!;
      expect(box.maxclass, name).toBe(conv.maxclass);
      if (conv.maxclass === 'live.text') {
        expect(box.mode).toBe(conv.mode);
        expect(box.text).toBe(conv.text);
      }
    }
    expect(byLong('Velocity')!.saved_attribute_attributes.valueof.parameter_mmax).toBe(127);
  });

  it("draws Seed, Steps and Drums like Live's own fields: dark fill, no black border", () => {
    expect(FIELD_STYLED).toEqual(['Seed', 'Steps', 'States']);
    for (const name of FIELD_STYLED) {
      const box = byLong(name)!;
      expect(box.maxclass, name).toBe('live.numbox');
      for (const [attr, rgba] of Object.entries(FIELD_STYLE)) expect(box[attr], `${name} ${attr}`).toEqual(rgba);
    }
  });

  it('adds Pattern and Edit (stored, not automatable), Clip and Write (automatable), wired into markov.js', () => {
    const markov = byVar('markov')!;
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    for (const spec of NEW_TOGGLES) {
      const toggle = byVar(spec.varname)!;
      const pre = byVar(`${spec.varname}_prepend`)!;
      expect(toggle.maxclass).toBe('live.text');
      expect(toggle.mode).toBe(spec.mode ?? 1);
      expect(toggle.saved_attribute_attributes.valueof.parameter_invisible).toBe(spec.automatable ? 0 : 1);
      expect(pre.text).toBe(`prepend ${spec.message}`);
      expect(links).toContain(`${toggle.id}>${pre.id}`);
      expect(links).toContain(`${pre.id}>${markov.id}`);
      expect(doc.patcher.parameters[toggle.id]).toEqual([spec.longName, spec.longName, 0]);
    }
  });

  it('wires "width" from markov.js to live.thisdevice through deferlow and prepend setwidth', () => {
    const route = boxes.find((b) => (b.box.text || '').startsWith('route step'))!.box;
    expect(route.text).toBe('route step refresh seedui width');
    expect(route.numoutlets).toBe(5);
    const defer = byVar('width_defer')!;
    const pre = byVar('width_prepend')!;
    const device = boxes.find((b) => b.box.text === 'live.thisdevice')!.box;
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source.join(':')}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${route.id}:3>${defer.id}`);
    expect(links).toContain(`${defer.id}:0>${pre.id}`);
    expect(links).toContain(`${pre.id}:0>${device.id}`);
    expect(pre.text).toBe('prepend setwidth');
  });

  it('adds the drawn pattern view in the Pattern panel, fed the playhead by the display route', () => {
    const view = byVar('pattern_view')!;
    expect(view.maxclass).toBe('jsui');
    expect(view.filename).toBe('pattern_view.js');
    expect(view.presentation_rect).toEqual([183, 6, 200, 157]);
    const route = boxes.find((b) => (b.box.text || '').startsWith('route step'))!.box;
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source.join(':')}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${route.id}:0>${view.id}`);
    expect(byVar('lane_0')!.presentation).toBe(0);
  });

  it('Drums page: Start radios wired as startslot <i>, chips view, note names; Start box out of view', () => {
    const markov = byVar('markov')!;
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    for (let i = 0; i < 8; i += 1) {
      const radio = byVar(`start_${i}`)!;
      const pre = byVar(`start_${i}_prepend`)!;
      expect(radio.maxclass).toBe('toggle');
      expect(pre.text).toBe(`prepend startslot ${i}`);
      expect(links).toContain(`${radio.id}>${pre.id}`);
      expect(links).toContain(`${pre.id}>${markov.id}`);
      expect(byVar(`note_name_${i}`)).toBeDefined();
    }
    expect(byVar('drum_chips')!.maxclass).toBe('jsui');
    expect(byLong('Start')!.presentation).toBe(0);
  });

  it('Rolls are vertical sliders; Normalize and Reset are labelled buttons', () => {
    for (let i = 1; i <= 8; i += 1) expect(byLong(`Roll ${i}`)!.maxclass).toBe('live.slider');
    expect(byLong('Normalize')!.text).toBe('Normalize');
    expect(byLong('Reset')!.maxclass).toBe('live.text');
  });

  it('the Seed box is wide enough for the largest seed (8 digits) and stays in the Generate column', () => {
    const [x, , w] = byLong('Seed')!.presentation_rect as number[];
    // 8 digits at Live's small font are about 44 px, plus about 4 px padding each side.
    expect(w).toBeGreaterThanOrEqual(52);
    expect(x + w).toBeLessThanOrEqual(76);
  });

  it('the Seed label and the Rate menu show their text in full ("Seed", "1/16")', () => {
    const r = (b: any) => b.presentation_rect as number[];
    const seedLabel = byVar('ui_lbl_seed')!;
    // "Seed" at size 8 is about 19 px plus the comment's inset; at the default size it was cut to "See".
    expect(seedLabel.fontsize).toBe(8);
    expect(r(seedLabel)[2]).toBeGreaterThanOrEqual(24);
    // "1/16" plus the menu arrow: 32 px showed "1...".
    const [rx, , rw] = r(byLong('Rate')!);
    expect(rw).toBeGreaterThanOrEqual(38);
    expect(rx + rw).toBeLessThanOrEqual(76);
    const [sx, , sw] = r(byLong('Steps')!);
    expect(sx + sw).toBeLessThanOrEqual(rx - 2);
  });

  it('labels never overlap their controls; drum rows end above the footer', () => {
    const r = (b: any) => b.presentation_rect as number[];
    const seedLabel = r(byVar('ui_lbl_seed')!);
    expect(seedLabel[0] + seedLabel[2]).toBeLessThanOrEqual(r(byLong('Seed')!)[0]);
    for (const [label, box] of [['ui_lbl_steps', 'Steps'], ['ui_lbl_rate', 'Rate']]) {
      const l = r(byVar(label)!);
      expect(l[1] + l[3], label).toBeLessThanOrEqual(r(byLong(box)!)[1]);
    }
    const lastRow = r(byVar('name_7')!);
    expect(lastRow[1] + lastRow[3]).toBeLessThanOrEqual(r(byLong('States')!)[1]);
    expect(byVar('name_0')!.fontsize).toBe(8);
    expect(byVar('note_0')!.fontsize).toBe(8);
  });

  it('Chance page: drawn bars send rows into markov.js; Size | Edge tab feeds the view; grid out of view', () => {
    const view = byVar('chance_view')!;
    const tab = byVar('chance_mode')!;
    const markov = byVar('markov')!;
    expect(view.maxclass).toBe('jsui');
    expect(view.filename).toBe('chance_view.js');
    expect(tab.saved_attribute_attributes.valueof.parameter_enum).toEqual(['Size', 'Edge']);
    expect(tab.saved_attribute_attributes.valueof.parameter_invisible).toBe(1);
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${view.id}>${markov.id}`);
    expect(links).toContain(`${tab.id}>${view.id}`);
    expect(doc.patcher.parameters[tab.id]).toEqual(['Chance Mode', 'Chance Mode', 0]);
    expect(byVar('cell_3_3')!.presentation).toBe(0);
  });

  it('Rules page: one drawn view wired into markov.js; pattern clicks too; typed-rule controls out of view', () => {
    const markov = byVar('markov')!;
    const view = byVar('rules_view')!;
    expect(view.maxclass).toBe('jsui');
    expect(view.filename).toBe('rules_view.js');
    expect(view.presentation_rect).toEqual([396, 26, 268, 136]);
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${view.id}>${markov.id}`);
    expect(links).toContain(`${byVar('pattern_view')!.id}>${markov.id}`);
    for (const v of ['rule_entry', 'rules_menu']) expect(byVar(v)!.presentation, v).toBe(0);
    for (const n of ['Remove Rule', 'Clear Rules']) expect(byLong(n)!.presentation, n).toBe(0);
    expect(boxes.filter((b) => /^pg_rules_lbl_/.test(b.box.varname || ''))).toEqual([]);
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

  it('roll sliders read 0 to 100 as whole numbers', () => {
    for (let i = 1; i <= 8; i += 1) {
      const v = byLong(`Roll ${i}`)!.saved_attribute_attributes.valueof;
      expect([v.parameter_mmax, v.parameter_type, v.parameter_unitstyle, v.parameter_units]).toEqual([100, 0, 9, '%d %%']); // float: old 0-to-1 values survive the load
    }
  });

  it('saves three Push banks, Main and Rolls (8 each) and Clip, of existing parameters', () => {
    const banks = doc.patcher.parameters.parameterbanks;
    expect(Object.keys(banks)).toEqual(['0', '1', '2']);
    expect(banks['0'].name).toBe('Main');
    expect(banks['1'].name).toBe('Rolls');
    expect(banks['2']).toMatchObject({ name: 'Clip', parameters: ['Clip', 'Write', 'Steps', 'Rate'] });
    for (const bank of Object.values(banks) as { parameters: string[] }[]) {
      expect(bank.parameters.length).toBeLessThanOrEqual(8);
      for (const name of bank.parameters) {
        expect(byLong(name), name).toBeTruthy();
        expect(byLong(name)!.saved_attribute_attributes.valueof.parameter_invisible ?? 0, `${name} automatable`).toBe(0);
      }
    }
  });
});
