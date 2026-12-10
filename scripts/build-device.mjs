// Builds device/Seed Runner.amxd from source without opening Max:
//   1. embeds device/src/markov.js into the frozen device
//   2. applies the layout (positions, labels, Page tab) from device/src/ui-layout.mjs
//      and the Info View text and short names from device/src/ui-text.mjs
//   3. sets the device description from the version in markov.js
//   4. resets the saved state (pattr "markovdata") to the factory defaults, computed by
//      running markov.js itself, so every build ships clean
//
// Usage: npm run build:device   rewrite device/Seed Runner.amxd, then install it and its
//                               presets (device/presets/*.json) in your Live User Library,
//                               replacing the copy there, so Live always runs the latest
//                               build. Skipped on CI, when the User Library is missing, or
//                               with -- --only-build.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseAmxd, patcherFile, readPatcher, serializeAmxd, withFile, withFileName, withPatcher, withTextFile } from './amxd.mjs';
import { JSUI_VIEWS } from '../device/src/ui-layout.mjs';
import { CONTROLS, OBJECTS } from '../device/src/ui-text.mjs';
import { applyLayout } from './device-layout.mjs';
import { installPresets } from './build-presets.mjs';

/** The device's name: its file name, the name inside the file, and Max's project folder. */
export const DEVICE_NAME = 'Seed Runner';
const DEVICE_FILE = `${DEVICE_NAME}.amxd`;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEVICE = join(ROOT, 'device', DEVICE_FILE);
const SOURCE_JS = join(ROOT, 'device', 'src', 'markov.js');
const UI_DIR = join(ROOT, 'device', 'src', 'ui');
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

/**
 * Pure: returns { patcher, report } with the UI text applied. Running it twice gives
 * the same result.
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
  const parameters = Object.fromEntries(
    Object.entries(p.parameters || {}).map(([id, value]) =>
      shortById[id] && Array.isArray(value) ? [id, [value[0], shortById[id], ...value.slice(2)]] : [id, value],
    ),
  );
  const description = `${DEVICE_NAME} v${version}: plays a pattern by chance, each step picking the next. Put it before a Drum Rack or any instrument and press play. Same seed, same pattern. Hover any control for help.`;
  const patcher = { ...doc, patcher: { ...p, boxes, parameters, description } };
  const missing = Object.keys(CONTROLS).filter((name) => !found.has(name));
  return { patcher, report: { controls: found.size, missing } };
}

/** The drawn views' scripts, read from device/src/ui. */
export function readViewSources() {
  return Object.fromEntries(JSUI_VIEWS.map((v) => [v.file, readFileSync(join(UI_DIR, v.file), 'utf8')]));
}

/** Points a dependency at this device's Max project folder ("<name> Project/code"). */
function withProjectBootpath(dep) {
  const bootpath = dep.bootpath ? dep.bootpath.replace(/[^/]+ Project\/code$/, `${DEVICE_NAME} Project/code`) : dep.bootpath;
  return { ...dep, bootpath };
}

/** Adds each embedded script to the patch's dependency list (same folder as markov.js). */
function withDependencies(doc, files) {
  const cache = doc.patcher.dependency_cache || [];
  const main = cache.find((d) => d.name === 'markov.js') || { bootpath: '', type: 'TEXT', implicit: 1 };
  const others = cache.filter((d) => !files.includes(d.name));
  const added = files.map((name) => ({ ...main, name }));
  const dependency_cache = [...others, ...added].map(withProjectBootpath);
  return { ...doc, patcher: { ...doc.patcher, dependency_cache } };
}

const CLOCK_PACK = 'pack 0 0 0 0 0. 0 0';
const CLOCK_PACK_RAW = `${CLOCK_PACK} 0.`;
const TRANSPORT_RAW_OUTLET = 7; // [transport] outlet 7: song position in raw ticks

/**
 * Pure: [transport]'s raw ticks (outlet 7) go into the clock [pack] as its 8th item, so the
 * device's pos message carries the true song position across time signature changes.
 * Idempotent: a patch already wired is returned as it is.
 */
export function withRawTicks(doc) {
  const boxes = doc.patcher.boxes;
  const pack = boxes.find((b) => b.box.text === CLOCK_PACK || b.box.text === CLOCK_PACK_RAW);
  const transport = boxes.find((b) => b.box.text === 'transport');
  if (!pack || !transport) throw new Error('build-device: clock [transport] -> [pack] not found');
  const packId = pack.box.id;
  const transportId = transport.box.id;
  const wired = doc.patcher.lines.some(
    (l) => l.patchline.source[0] === transportId && l.patchline.source[1] === TRANSPORT_RAW_OUTLET && l.patchline.destination[0] === packId,
  );
  const nextBoxes = boxes.map((b) => (b.box.id === packId ? { box: { ...b.box, text: CLOCK_PACK_RAW, numinlets: 8 } } : b));
  const line = { patchline: { destination: [packId, 7], source: [transportId, TRANSPORT_RAW_OUTLET] } };
  const lines = wired ? doc.patcher.lines : [...doc.patcher.lines, line];
  return { ...doc, patcher: { ...doc.patcher, boxes: nextBoxes, lines } };
}

/** Pure: frozen device bytes + markov.js source (+ view scripts) -> new device bytes and a report. */
export function buildDevice(deviceBytes, jsSource, viewSources = readViewSources()) {
  const model = parseAmxd(deviceBytes);
  if (!model.frozen) throw new Error('build-device: the device must be frozen (it embeds markov.js)');
  const version = versionOf(jsSource);
  const laidOut = applyLayout(withRawTicks(readPatcher(model)));
  const { patcher, report } = applyUiText(withDependencies(laidOut.doc, Object.keys(viewSources)), version, jsSource);
  const withViews = Object.entries(viewSources).reduce(
    (m, [name, src]) => withTextFile(m, name, Buffer.from(src, 'utf8')),
    withFile(model, 'markov.js', Buffer.from(jsSource, 'utf8')),
  );
  const named = withFileName(withViews, patcherFile(withViews).name, DEVICE_FILE);
  const next = withPatcher(named, patcher);
  return { bytes: serializeAmxd(next), report: { ...report, version, layout: laidOut.report } };
}

function main() {
  const { bytes, report } = buildDevice(readFileSync(DEVICE), readFileSync(SOURCE_JS, 'utf8'));
  const missing = [...report.missing, ...report.layout.missing];
  if (missing.length) {
    console.error(`build-device: not found in the patch: ${missing.join(', ')}`);
    process.exit(1);
  }
  writeFileSync(DEVICE, bytes);
  console.info(`build-device: v${report.version}, ${report.controls} controls labelled, layout: ${report.layout.removed} old objects removed, ${report.layout.created} created -> ${DEVICE}`);
  if (shouldInstall(process.argv, process.env)) install(bytes);
}

/** Install unless asked not to, on CI, or with no Live User Library on this machine. */
export function shouldInstall(argv, env, libraryExists = existsSync(USER_LIBRARY)) {
  if (argv.includes('--only-build') || env.CI) return false;
  return libraryExists;
}

/** One copy of the device in Live: the User Library one, replaced by every build. */
function install(bytes) {
  const target = join(USER_LIBRARY, DEVICE_FILE);
  copyFileSync(DEVICE, target);
  console.info(`build-device: installed -> ${target}`);
  for (const preset of installPresets(bytes, target, USER_LIBRARY)) console.info(`build-device: preset -> ${preset}`);
}

// Run directly (not imported)? Compared case-insensitively: Windows may change the drive letter's case.
const ranDirectly = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (ranDirectly) main();
