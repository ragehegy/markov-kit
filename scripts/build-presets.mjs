// Builds Live device presets (.adv) for Seed Runner from device/presets/*.json.
//
// A preset is a gzipped Live XML file that points at the device (.amxd) and holds a value
// for every automatable parameter plus the device's hidden data (the pattr blob). Live
// lists parameters by long name in alphabetical order, so the list is read from the built
// device itself: a new control shows up in every preset without editing this file.
//
// Usage: node scripts/build-presets.mjs <out-dir> [<device.amxd path Live should load>]
// npm run build:device calls installPresets() to write them next to the device.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseAmxd, readPatcher } from './amxd.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const PRESET_DIR = join(ROOT, 'device', 'presets');
/** Where Live finds the device, relative to the User Library (RelativePathType 6). */
export const DEVICE_LIBRARY_PATH = 'Presets/MIDI Effects/Max MIDI Effect/Seed Runner.amxd';

const TYPE_TAG = { 0: 'MxDFloatParameter', 1: 'MxDIntParameter', 2: 'MxDEnumParameter' };

function walkBoxes(patcher, visit) {
  for (const { box } of patcher.boxes || []) {
    visit(box);
    if (box.patcher) walkBoxes(box.patcher, visit);
  }
}

/** Pure: the device's automatable parameters, in the order Live stores them. */
export function parameterDefs(deviceBytes) {
  const defs = [];
  walkBoxes(readPatcher(parseAmxd(deviceBytes)).patcher, (box) => {
    const v = box.saved_attribute_attributes?.valueof;
    if (!v || box.parameter_enable === 0 || v.parameter_invisible || !(v.parameter_type in TYPE_TAG)) return;
    const names = v.parameter_enum || null;
    const max = names ? names.length - 1 : (v.parameter_mmax ?? 127);
    defs.push({
      name: v.parameter_longname,
      shortName: v.parameter_shortname || v.parameter_longname,
      type: v.parameter_type,
      min: names ? 0 : (v.parameter_mmin ?? 0),
      max,
      initial: v.parameter_initial?.[0] ?? 0,
      names,
    });
  });
  return defs.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Pure: throws if the preset names a parameter the device lacks or a value out of range. */
export function checkPreset(preset, defs) {
  if (!preset || typeof preset.name !== 'string' || !preset.name.trim()) throw new Error('preset: name missing');
  const byName = new Map(defs.map((d) => [d.name, d]));
  for (const [name, value] of Object.entries(preset.parameters || {})) {
    const def = byName.get(name);
    if (!def) throw new Error(`preset ${preset.name}: no parameter "${name}" in the device`);
    if (typeof value !== 'number' || value < def.min || value > def.max) {
      throw new Error(`preset ${preset.name}: ${name} = ${value} is outside ${def.min}..${def.max}`);
    }
  }
  if (!Array.isArray(preset.markovdata) || preset.markovdata[0] !== 1) {
    throw new Error(`preset ${preset.name}: markovdata must be a saved data list (version 1)`);
  }
  return preset;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function controllerRange(def) {
  if (def.type === 2) return '';
  return `\t\t\t\t\t\t<MidiControllerRange>\n\t\t\t\t\t\t\t<Min Value="${def.min}" />\n\t\t\t\t\t\t\t<Max Value="${def.max}" />\n\t\t\t\t\t\t</MidiControllerRange>\n`;
}

function modulationTarget(def) {
  if (def.type === 2) return '';
  return '\t\t\t\t\t\t<ModulationTarget Id="0">\n\t\t\t\t\t\t\t<LockEnvelope Value="0" />\n\t\t\t\t\t\t</ModulationTarget>\n';
}

function enumNames(def) {
  if (!def.names) return '';
  const items = def.names
    .map((n, i) => `\t\t\t\t\t\t<Name Id="${i}">\n\t\t\t\t\t\t\t<Name Value="${esc(n)}" />\n\t\t\t\t\t\t</Name>\n`)
    .join('');
  return `\t\t\t\t\t<Names>\n${items}\t\t\t\t\t</Names>\n`;
}

function parameterXml(def, index, value) {
  const tag = TYPE_TAG[def.type];
  return (
    `\t\t\t\t<${tag} Id="${index}">\n` +
    `\t\t\t\t\t<Index Value="${index}" />\n\t\t\t\t\t<Type Value="${def.type}" />\n` +
    `\t\t\t\t\t<Name Value="${esc(def.name)}" />\n\t\t\t\t\t<ShortName Value="${esc(def.shortName)}" />\n` +
    `\t\t\t\t\t<MinValue Value="${def.min}" />\n\t\t\t\t\t<MaxValue Value="${def.max}" />\n` +
    `\t\t\t\t\t<Default Value="${def.initial}" />\n\t\t\t\t\t<ModType Value="0" />\n` +
    '\t\t\t\t\t<MinMod Value="-1" />\n\t\t\t\t\t<MaxMod Value="1" />\n' +
    `\t\t\t\t\t<Timeable>\n\t\t\t\t\t\t<LomId Value="0" />\n\t\t\t\t\t\t<Manual Value="${value}" />\n` +
    controllerRange(def) +
    '\t\t\t\t\t\t<AutomationTarget Id="0">\n\t\t\t\t\t\t\t<LockEnvelope Value="0" />\n\t\t\t\t\t\t</AutomationTarget>\n' +
    modulationTarget(def) +
    '\t\t\t\t\t</Timeable>\n' +
    enumNames(def) +
    `\t\t\t\t</${tag}>\n`
  );
}

/** Pure: the hidden data Max keeps in the preset, as the hex lines Live writes. */
export function blobHex(preset) {
  const entries = { ...(preset.hidden || {}), markovdata: preset.markovdata };
  const body = Object.entries(entries)
    .map(([k, v]) => `\t${JSON.stringify(k)} : [ ${(Array.isArray(v) ? v : [v]).map((x) => JSON.stringify(x)).join(', ')} ]`)
    .join(',\n');
  const hex = Buffer.concat([Buffer.from(`{\n${body}\n}\n`, 'utf8'), Buffer.from([0])]).toString('hex').toUpperCase();
  return hex.match(/.{1,80}/g).map((line) => `\t\t\t\t\t\t${line}`).join('\n');
}

/** Pure: the preset's Live XML. `devicePath` is the absolute .amxd path on this machine. */
export function presetXml(preset, defs, devicePath, deviceSize) {
  checkPreset(preset, defs);
  const params = defs.map((d, i) => parameterXml(d, i, preset.parameters?.[d.name] ?? d.initial)).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="11.0_433" SchemaChangeCount="6" Creator="Ableton Live 11.0.12" Revision="b232c5df34c47e19f055f82f14a99f5af33b3a5c">
\t<MxDeviceMidiEffect>
\t\t<LomId Value="0" />
\t\t<LomIdView Value="0" />
\t\t<IsExpanded Value="true" />
\t\t<On>
\t\t\t<LomId Value="0" />
\t\t\t<Manual Value="true" />
\t\t\t<AutomationTarget Id="0">
\t\t\t\t<LockEnvelope Value="0" />
\t\t\t</AutomationTarget>
\t\t\t<MidiCCOnOffThresholds>
\t\t\t\t<Min Value="64" />
\t\t\t\t<Max Value="127" />
\t\t\t</MidiCCOnOffThresholds>
\t\t</On>
\t\t<ModulationSourceCount Value="0" />
\t\t<ParametersListWrapper LomId="0" />
\t\t<Pointee Id="0" />
\t\t<LastSelectedTimeableIndex Value="0" />
\t\t<LastSelectedClipEnvelopeIndex Value="0" />
\t\t<LastPresetRef>
\t\t\t<Value />
\t\t</LastPresetRef>
\t\t<LockedScripts />
\t\t<IsFolded Value="false" />
\t\t<ShouldShowPresetName Value="true" />
\t\t<UserName Value="" />
\t\t<Annotation Value="" />
\t\t<SourceContext>
\t\t\t<Value />
\t\t</SourceContext>
\t\t<OverwriteProtectionNumber Value="2816" />
\t\t<PatchSlot>
\t\t\t<Value>
\t\t\t\t<MxDPatchRef Id="1">
\t\t\t\t\t<FileRef>
\t\t\t\t\t\t<RelativePathType Value="6" />
\t\t\t\t\t\t<RelativePath Value="${esc(DEVICE_LIBRARY_PATH)}" />
\t\t\t\t\t\t<Path Value="${esc(devicePath)}" />
\t\t\t\t\t\t<Type Value="2" />
\t\t\t\t\t\t<LivePackName Value="" />
\t\t\t\t\t\t<LivePackId Value="" />
\t\t\t\t\t\t<OriginalFileSize Value="${deviceSize}" />
\t\t\t\t\t\t<OriginalCrc Value="0" />
\t\t\t\t\t</FileRef>
\t\t\t\t\t<LastModDate Value="0" />
\t\t\t\t\t<SourceContext />
\t\t\t\t\t<SampleUsageHint Value="0" />
\t\t\t\t</MxDPatchRef>
\t\t\t</Value>
\t\t</PatchSlot>
\t\t<ParameterList>
\t\t\t<ParameterList>
${params}\t\t\t</ParameterList>
\t\t</ParameterList>
\t\t<FileDropList>
\t\t\t<FileDropList />
\t\t</FileDropList>
\t\t<IdRefList>
\t\t\t<IdRefList />
\t\t</IdRefList>
\t\t<BlobSlot>
\t\t\t<Value>
\t\t\t\t<MxDBlob Id="${defs.length + 20}">
\t\t\t\t\t<Blob>
${blobHex(preset)}
\t\t\t\t\t</Blob>
\t\t\t\t\t<HasData Value="true" />
\t\t\t\t</MxDBlob>
\t\t\t</Value>
\t\t</BlobSlot>
\t\t<Routables>
\t\t\t<InRoutings />
\t\t\t<OutRoutings />
\t\t\t<MidiInRoutings />
\t\t\t<MidiOutRoutings />
\t\t</Routables>
\t</MxDeviceMidiEffect>
</Ableton>
`;
}

/** Reads every device/presets/*.json. */
export function readPresets(dir = PRESET_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const preset = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (preset.name !== basename(f, '.json')) throw new Error(`preset ${f}: name must match the file name`);
      return preset;
    });
}

/** Writes each preset as <outDir>/<name>.adv pointing at devicePath. Returns the paths. */
export function installPresets(deviceBytes, devicePath, outDir, presets = readPresets()) {
  const defs = parameterDefs(deviceBytes);
  return presets.map((preset) => {
    const target = join(outDir, `${preset.name}.adv`);
    writeFileSync(target, gzipSync(presetXml(preset, defs, devicePath, deviceBytes.length)));
    return target;
  });
}

const ranDirectly = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (ranDirectly) {
  const [outDir, devicePath = join(ROOT, 'device', 'Seed Runner.amxd')] = process.argv.slice(2);
  if (!outDir) {
    console.error('usage: node scripts/build-presets.mjs <out-dir> [<device.amxd>]');
    process.exit(1);
  }
  const written = installPresets(readFileSync(join(ROOT, 'device', 'Seed Runner.amxd')), devicePath, outDir);
  for (const p of written) console.info(`build-presets: ${p}`);
}
