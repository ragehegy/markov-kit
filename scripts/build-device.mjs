// Builds device/Markov Kit.amxd from source without opening Max:
//   1. embeds device/src/markov.js into the frozen device
//   2. applies the Info View text, short names and hints from device/src/ui-text.mjs
//   3. sets the device description from the version in markov.js
//   4. resets the saved state (pattr "markovdata") to the factory defaults, computed by
//      running markov.js itself, so every build ships clean
//
// Usage: npm run build:device             rewrite device/Markov Kit.amxd
//        npm run build:device -- --install also copy it to your Live User Library
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseAmxd, readPatcher, serializeAmxd, withFile, withPatcher } from './amxd.mjs';
import { CONTROLS, OBJECTS, RULE_HINT } from '../device/src/ui-text.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEVICE = join(ROOT, 'device', 'Markov Kit.amxd');
const SOURCE_JS = join(ROOT, 'device', 'src', 'markov.js');
const USER_LIBRARY = join(homedir(), 'Music', 'Ableton', 'User Library', 'Presets', 'MIDI Effects', 'Max MIDI Effect');

export function versionOf(js) {
  const match = /var VERSION = "([^"]+)"/.exec(js);
  if (!match) throw new Error('build-device: VERSION not found in markov.js');
  return match[1];
}

/** Runs markov.js the way Max would (globals stubbed) and returns its factory state list. */
export function factoryState(js) {
  const sandbox = {
    module: { exports: {} },
    post() {},
    outlet() {},
    arrayfromargs: (a) => Array.prototype.slice.call(a),
  };
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox, { filename: 'markov.js' });
  return Array.from(sandbox.module.exports.serialize());
}

function withFactoryState(box, js, version) {
  if (box.varname === 'markovdata') return { ...box, restore: factoryState(js) };
  if (box.varname === 'status') return { ...box, text: `v${version}  ok  seed 1234` };
  return box;
}

function objectText(varname) {
  if (!varname) return null;
  if (OBJECTS[varname]) return OBJECTS[varname];
  const family = Object.keys(OBJECTS).find((key) => key.endsWith('*') && varname.startsWith(key.slice(0, -1)));
  return family ? OBJECTS[family] : null;
}

function withInfo(box, info) {
  return { ...box, annotation_name: info.title, annotation: info.text };
}

function applyControl(box, control) {
  const attrs = box.saved_attribute_attributes;
  const valueof = { ...attrs.valueof, parameter_shortname: control.shortName };
  return withInfo({ ...box, saved_attribute_attributes: { ...attrs, valueof } }, control);
}

function hintBox(id) {
  return {
    box: {
      fontsize: 9.0,
      id,
      maxclass: 'comment',
      numinlets: 1,
      numoutlets: 0,
      patching_rect: RULE_HINT.patchingRect,
      presentation: 1,
      presentation_rect: RULE_HINT.presentationRect,
      text: RULE_HINT.text,
      varname: RULE_HINT.varname,
    },
  };
}

function nextId(boxes) {
  const max = Math.max(...boxes.map((b) => Number(String(b.box.id).split('-')[1]) || 0));
  return `obj-${max + 1}`;
}

/**
 * Pure: returns { patcher, report } with the UI text applied. Running it twice gives
 * the same result (the hint box is replaced, not added again).
 */
export function applyUiText(doc, version, js) {
  const p = doc.patcher;
  const found = new Set();
  const shortById = {};
  const boxes = p.boxes.map(({ box: original }) => {
    const box = js ? withFactoryState(original, js, version) : original;
    const longName = box.saved_attribute_attributes?.valueof?.parameter_longname;
    if (longName && CONTROLS[longName]) {
      found.add(longName);
      shortById[box.id] = CONTROLS[longName].shortName;
      return { box: applyControl(box, CONTROLS[longName]) };
    }
    const info = objectText(box.varname);
    return { box: info ? withInfo(box, info) : box };
  });
  const oldHint = boxes.find((b) => b.box.varname === RULE_HINT.varname);
  const kept = boxes.filter((b) => b.box.varname !== RULE_HINT.varname);
  const hint = hintBox(oldHint ? oldHint.box.id : nextId(boxes));
  const parameters = Object.fromEntries(
    Object.entries(p.parameters || {}).map(([id, value]) =>
      shortById[id] && Array.isArray(value) ? [id, [value[0], shortById[id], ...value.slice(2)]] : [id, value],
    ),
  );
  const description = `Markov Kit v${version}: writes drum patterns with a Markov chain. Put it before a Drum Rack and press play. Same seed, same groove. Hover any control for help.`;
  const patcher = { ...doc, patcher: { ...p, boxes: [...kept, hint], parameters, description } };
  const missing = Object.keys(CONTROLS).filter((name) => !found.has(name));
  return { patcher, report: { controls: found.size, missing } };
}

/** Pure: frozen device bytes + markov.js source -> new device bytes and a report. */
export function buildDevice(deviceBytes, jsSource) {
  const model = parseAmxd(deviceBytes);
  if (!model.frozen) throw new Error('build-device: the device must be frozen (it embeds markov.js)');
  const version = versionOf(jsSource);
  const { patcher, report } = applyUiText(readPatcher(model), version, jsSource);
  const next = withPatcher(withFile(model, 'markov.js', Buffer.from(jsSource, 'utf8')), patcher);
  return { bytes: serializeAmxd(next), report: { ...report, version } };
}

function main() {
  const { bytes, report } = buildDevice(readFileSync(DEVICE), readFileSync(SOURCE_JS, 'utf8'));
  if (report.missing.length) {
    console.error(`build-device: controls not found in the patch: ${report.missing.join(', ')}`);
    process.exit(1);
  }
  writeFileSync(DEVICE, bytes);
  console.info(`build-device: v${report.version}, ${report.controls} controls labelled -> ${DEVICE}`);
  if (process.argv.includes('--install')) {
    const target = join(USER_LIBRARY, 'Markov Kit.amxd');
    copyFileSync(DEVICE, target);
    console.info(`build-device: installed -> ${target}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
