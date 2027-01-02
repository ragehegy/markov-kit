import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import { applyLayout } from '../../scripts/device-layout.mjs';
import { ACTION_BUTTONS, BUTTON_FACES, MAP_COLUMNS, CONTROLS, CONVERT, DEVICE_WIDTH, FIELD_STYLE, FIELD_STYLED, JSUI_VIEWS, LABELS, MAX_WIDTH, NEW_TOGGLES, PAGE_TAB, PANEL_WIDTHS, RULE_NUMBERS } from '../src/ui-layout.mjs';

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
    expect(byVar('col_name_0')).toBeUndefined(); // the chance view replaced the grid's labels
    for (const old of ['roll_name_0', 'note_name_0', 'start_0', 'drum_chips', 'remove_marks', 'map_remove', 'map_delete', 'face_map_delete', 'pg_map_lbl_rest', 'pg_map_lbl_start']) expect(byVar(old), old).toBeUndefined();
  });

  it('adds the Page tab wired through prepend page into markov.js, listed as a parameter', () => {
    const tab = byVar(PAGE_TAB.varname)!;
    const prepend = byVar(PAGE_TAB.prependVarname)!;
    const markov = byVar('markov')!;
    expect(tab.maxclass).toBe('live.tab');
    expect(tab.saved_attribute_attributes.valueof.parameter_enum).toEqual(['Chance', 'Rules', 'Map']);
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
    expect(FIELD_STYLED).toEqual(['Seed', 'Steps']);
    for (const name of [...FIELD_STYLED, 'note_count']) {
      const box = byLong(name) ?? byVar(name)!;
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

  it('Map page: one table view wired into markov.js; Rest boxes and the Start box out of view', () => {
    const view = byVar('map_view')!;
    expect(view.maxclass).toBe('jsui');
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${view.id}>${byVar('markov')!.id}`);
    expect(byVar('rest_0')!.presentation).toBe(0);
    expect(byLong('Start')!.presentation).toBe(0);
  });

  it('rolls: a number box over the drawn knob in each row, and small knobs for Hits, Where, Volume', () => {
    for (let i = 1; i <= 8; i += 1) expect(byLong(`Roll ${i}`)).toMatchObject({ maxclass: 'live.numbox', parameter_enable: 1, textcolor: [0, 0, 0, 0] });
    for (const n of ['Roll Count', 'Roll Offset', 'Roll Velocity']) expect(byLong(n), n).toMatchObject({ maxclass: 'live.dial', appearance: 1, showname: 0 });
    const hits = byLong('Roll Count')!.saved_attribute_attributes.valueof;
    expect([hits.parameter_mmin, hits.parameter_mmax, hits.parameter_type]).toEqual([1, 4, 1]);
  });

  it("note boxes are Live's own number boxes, over the drawn field, hidden from Live's Undo and automation", () => {
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    for (let i = 0; i < 8; i += 1) {
      const box = byVar(`note_${i}`)!;
      expect(box).toMatchObject({ maxclass: 'live.numbox', parameter_enable: 1, textcolor: [0, 0, 0, 0] });
      expect(box.saved_attribute_attributes.valueof).toMatchObject({ parameter_invisible: 2, parameter_longname: `Note ${i + 1}`, parameter_mmin: -1, parameter_mmax: 127, parameter_type: 1 });
      expect(box.presentation_rect[2]).toBe(MAP_COLUMNS.note[1]);
      expect(links).toContain(`${box.id}>${byVar(`mkvb_statenote_${i}_note_${i}`)!.id}`);
    }
  });

  it('every push button has a square face of its size right behind it, and no fill of its own', () => {
    const at = (b: any) => boxes.findIndex((x) => x.box.id === b.id);
    const pushButtons = boxes.map((b) => b.box).filter((b) => b.maxclass === 'live.text' && b.mode === 0 && b.presentation === 1);
    expect(pushButtons).toHaveLength(BUTTON_FACES.length);
    for (const button of pushButtons) {
      const face = boxes.map((b) => b.box).find((b) => /^face_/.test(b.varname || '') && String(b.presentation_rect) === String(button.presentation_rect))!;
      expect(face, button.text).toBeDefined();
      expect(face).toMatchObject({ mode: 1, ignoreclick: 1, parameter_enable: 0 });
      expect(at(face)).toBeGreaterThan(at(button));
      expect(button.activebgcolor).toEqual([0, 0, 0, 0]);
    }
    expect(ACTION_BUTTONS.map((b: { varname: string }) => b.varname)).toEqual(['chance_copy', 'chance_paste']);
  });

  it('nothing is hidden behind a drawn view: the views come last, as the first box is in front', () => {
    const order = boxes.map((b) => b.box.varname);
    const firstView = Math.min(...JSUI_VIEWS.map((v: { varname: string }) => order.indexOf(v.varname)));
    for (const v of [...RULE_NUMBERS, ...ACTION_BUTTONS].map((b: { varname: string }) => b.varname)) expect(order.indexOf(v), v).toBeLessThan(firstView);
    expect(order.slice(firstView)).toHaveLength(JSUI_VIEWS.length);
  });

  it('Seed, Steps and Rate share a column: label left, 48 px field, one row each', () => {
    const r = (b: any) => b.presentation_rect as number[];
    const rows = [['ui_lbl_seed', 'Seed'], ['ui_lbl_steps', 'Steps'], ['ui_lbl_rate', 'Rate']].map(([l, c]) => [r(byVar(l)!), r(byLong(c)!)]);
    for (const [label, field] of rows) {
      expect([field[0], field[2], field[3]]).toEqual([30, 48, 16]);
      expect(label[0] + label[2]).toBeLessThanOrEqual(field[0]);
      expect(label[1]).toBeGreaterThanOrEqual(field[1]);
    }
    expect(r(byLong('Regenerate')!)[1] + 16).toBeLessThan(rows[1][1][1]); // under Apply
    expect(rows[1][1][1] + 16).toBeLessThan(rows[2][1][1]);
    expect(byLong('Seed')!.fontsize).toBe(9); // 8 digits (16777215) fit, seen in Live
  });

  it('shows the Notes count in a box outside the Undo history; the States parameter is kept, hidden, with its own message', () => {
    const box = byVar('note_count')!;
    expect(box.saved_attribute_attributes.valueof).toMatchObject({ parameter_invisible: 2, parameter_mmin: 2, parameter_mmax: 8 });
    expect(doc.patcher.parameters[box.id]).toEqual(['Note Count', 'Note Count', 0]);
    const param = byLong('States')!;
    expect([param.parameter_enable, param.presentation]).toEqual([1, 0]);
    const next = (id: string) => doc.patcher.lines.filter((l: any) => l.patchline.source[0] === id).map((l: any) => doc.patcher.boxes.find((b: any) => b.box.id === l.patchline.destination[0]).box);
    expect(next(param.id).map((b: any) => b.text)).toEqual(['prepend statesparam']);
    expect(next(box.id).map((b: any) => b.text)).toEqual(['prepend numstates']);
    for (const b of [...next(param.id), ...next(box.id)]) expect(next(b.id)[0].varname).toBe('markov');
  });

  it('the Map rows end above the footer', () => {
    const r = (b: any) => b.presentation_rect as number[];
    const lastRow = r(byVar('note_7')!);
    expect(lastRow[1] + lastRow[3]).toBeLessThanOrEqual(r(byLong('States')!)[1]);
    expect(byVar('name_0')!.fontsize).toBe(8);
  });

  it('Chance page: drawn bars send rows into markov.js; one Size / Edge button feeds the view; grid out of view', () => {
    const view = byVar('chance_view')!;
    const button = byVar('chance_mode')!;
    const markov = byVar('markov')!;
    expect(view.maxclass).toBe('jsui');
    expect(view.filename).toBe('chance_view.js');
    expect(button).toMatchObject({ maxclass: 'live.text', mode: 1, text: 'Size', texton: 'Edge' });
    expect(button.activebgcolor).not.toEqual(button.activebgoncolor);
    expect(button.saved_attribute_attributes.valueof.parameter_enum).toEqual(['Size', 'Edge']);
    expect(button.saved_attribute_attributes.valueof.parameter_invisible).toBe(1);
    const links = doc.patcher.lines.map((l: any) => `${l.patchline.source[0]}>${l.patchline.destination[0]}`);
    expect(links).toContain(`${view.id}>${markov.id}`);
    expect(links).toContain(`${button.id}>${view.id}`);
    expect(doc.patcher.parameters[button.id]).toEqual(['Chance Mode', 'Chance Mode', 0]);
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

  it('roll knobs read 0 to 100 as whole numbers', () => {
    for (let i = 1; i <= 8; i += 1) {
      const v = byLong(`Roll ${i}`)!.saved_attribute_attributes.valueof;
      expect([v.parameter_mmax, v.parameter_type, v.parameter_unitstyle, v.parameter_units]).toEqual([100, 0, 5, '']); // float: old 0-to-1 values survive the load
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
