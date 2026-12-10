import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAmxd, readPatcher } from '../../scripts/amxd.mjs';
import * as buildModule from '../../scripts/build-device.mjs';
import { GENERATED } from '../../scripts/device-layout.mjs';
import { CONTROLS } from '../src/ui-text.mjs';

const { buildDevice } = buildModule;

const DEVICE = readFileSync(new URL('../Seed Runner.amxd', import.meta.url));
const JS = readFileSync(new URL('../src/markov.js', import.meta.url), 'utf8');

type Box = { box: Record<string, any> };

function boxesOf(bytes: Buffer): Box[] {
  return readPatcher(parseAmxd(bytes)).patcher.boxes;
}

describe('build-device', () => {
  const { bytes, report } = buildDevice(DEVICE, JS);
  const boxes = boxesOf(bytes);

  it("wires [transport]'s raw ticks into the clock's pos message, once", () => {
    const doc = readPatcher(parseAmxd(bytes));
    const pack = doc.patcher.boxes.find((b: Box) => String(b.box.text).startsWith('pack 0 0 0 0 0. 0 0'));
    const transport = doc.patcher.boxes.find((b: Box) => b.box.text === 'transport');
    expect(pack.box.text).toBe('pack 0 0 0 0 0. 0 0 0.');
    expect(pack.box.numinlets).toBe(8);
    const raw = doc.patcher.lines.filter(
      (l: any) => l.patchline.source[0] === transport.box.id && l.patchline.source[1] === 7,
    );
    expect(raw.map((l: any) => l.patchline.destination)).toEqual([[pack.box.id, 7]]);
    const again = boxesOf(buildDevice(bytes, JS).bytes); // building a built device changes nothing here
    expect(again.filter((b) => String(b.box.text).startsWith('pack 0 0 0 0 0.')).map((b) => b.box.text)).toEqual(['pack 0 0 0 0 0. 0 0 0.']);
  });

  it('labels every live.* control and reports none missing', () => {
    expect(report.missing).toEqual([]);
    expect(report.controls).toBe(Object.keys(CONTROLS).length);
    for (const { box } of boxes) {
      const long = box.saved_attribute_attributes?.valueof?.parameter_longname;
      if (!long || !CONTROLS[long]) continue;
      expect(box.annotation_name).toBe(CONTROLS[long].title);
      expect(box.annotation).toBe(CONTROLS[long].text);
      expect(box.saved_attribute_attributes.valueof.parameter_shortname).toBe(CONTROLS[long].shortName);
    }
  });

  it('keeps the parameter list short names in sync', () => {
    const params = readPatcher(parseAmxd(bytes)).patcher.parameters;
    const newSeed = Object.values(params).find((v: any) => v[0] === 'New Seed') as string[];
    expect(newSeed[1]).toBe(CONTROLS['New Seed'].shortName);
  });

  it('labels the matrix cells and named objects', () => {
    const cell = boxes.find((b) => b.box.varname === 'cell_3_4');
    expect(cell?.box.annotation_name).toBe('Chance');
    expect(boxes.find((b) => b.box.varname === 'rule_entry')?.box.annotation).toMatch(/press Return/);
  });

  it('embeds the current markov.js and versions the description', () => {
    const model = parseAmxd(bytes);
    const js = model.files.find((f: { name: string }) => f.name === 'markov.js');
    expect(js.data.toString('utf8')).toBe(JS);
    expect(readPatcher(model).patcher.description).toMatch(/^Seed Runner v\d+\.\d+\.\d+/);
  });

  it('names the device Seed Runner inside the file, with no trace of the old name', () => {
    const model = parseAmxd(bytes);
    expect(model.files.find((f: { type: string }) => f.type === 'JSON').name).toBe('Seed Runner.amxd');
    const bootpaths = readPatcher(model).patcher.dependency_cache.map((d: { bootpath: string }) => d.bootpath);
    expect(bootpaths.every((b: string) => b.endsWith('/Seed Runner Project/code'))).toBe(true);
    expect(bytes.includes(Buffer.from('Markov Kit', 'latin1'))).toBe(false);
  });

  it('ships the factory state no matter what the source device had saved', () => {
    const { factoryState } = buildModule;
    const pattr = boxes.find((b) => b.box.varname === 'markovdata');
    expect(pattr?.box.restore).toEqual(factoryState(JS));
    expect(pattr?.box.restore.slice(0, 5)).toEqual([1, 5, 'Kick', 36, 0]);
    expect(pattr?.box.restore.at(-1)).toBe(0); // no rules
    // a device saved with test data (renamed state, a rule) is cleaned by the build
    const dirty = readPatcher(parseAmxd(DEVICE));
    const p = dirty.patcher;
    const tampered = {
      ...dirty,
      patcher: {
        ...p,
        boxes: p.boxes.map((b: Box) =>
          b.box.varname === 'markovdata' ? { box: { ...b.box, restore: [1, 2, 'Hat', 42, 0, 'Rest', -1, 1, 1, 0, 0, 1, 0] } } : b,
        ),
      },
    };
    const cleaned = buildModule.applyUiText(tampered, '0.1.0', JS).patcher.patcher.boxes;
    expect(cleaned.find((b: Box) => b.box.varname === 'markovdata').box.restore).toEqual(factoryState(JS));
  });

  it('is idempotent: same bytes on a second run', () => {
    const again = buildDevice(bytes, JS).bytes;
    expect(again.equals(bytes)).toBe(true);
    expect(boxesOf(again).filter((b) => b.box.varname === 'page_tab')).toHaveLength(1);
  });

  it('embeds the pattern view script and lists it as a dependency', () => {
    const model = parseAmxd(bytes);
    const view = model.files.find((f: { name: string }) => f.name === 'pattern_view.js');
    expect(view.data.toString('utf8')).toBe(readFileSync(new URL('../src/ui/pattern_view.js', import.meta.url), 'utf8'));
    const deps = readPatcher(model).patcher.dependency_cache.map((d: { name: string }) => d.name);
    expect(deps).toEqual(expect.arrayContaining(['markov.js', 'pattern_view.js']));
    expect(deps.filter((n: string) => n === 'pattern_view.js')).toHaveLength(1);
  });

  it('keeps every original patch cord', () => {
    const before = readPatcher(parseAmxd(DEVICE)).patcher;
    const after = readPatcher(parseAmxd(bytes)).patcher;
    const key = (l: any) => `${l.patchline.source.join(':')}>${l.patchline.destination.join(':')}`;
    const afterKeys = new Set(after.lines.map(key));
    // cords between objects the build doesn't regenerate (it re-creates its own with fresh ids)
    const original = new Set(
      before.boxes.filter((b: Box) => !GENERATED.some((re: RegExp) => re.test(b.box.varname || ''))).map((b: Box) => b.box.id),
    );
    for (const l of before.lines) {
      if (original.has(l.patchline.source[0]) && original.has(l.patchline.destination[0])) expect(afterKeys.has(key(l))).toBe(true);
    }
  });
});
