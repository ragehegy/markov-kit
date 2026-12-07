// v0.2.0 spike runner (macOS, dev only). Builds "Seed Runner Spike.amxd" (the device with
// tests/spike/spike-v020.js in place of markov.js) into the User Library, asks the Live test
// harness (v2) to load it on a temporary track, prints what the device found, then removes
// the spike device again.
//   node scripts/spike-device.mjs drums   with a Drum Rack kit: pad names, notes, kit changes
//   node scripts/spike-device.mjs clip    without one: write a clip, lengthen it, undo once
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseAmxd, patcherFile, serializeAmxd, withFile, withFileName } from './amxd.mjs';
import { request } from './live-test.mjs';

const NAME = 'Seed Runner Spike';
const OUT = '/private/tmp/seedrunner-spike.json';
const INDEX_WAIT_MS = 8000;
const LIBRARY = join(homedir(), 'Music', 'Ableton', 'User Library', 'Presets', 'MIDI Effects', 'Max MIDI Effect');

export function spikeDevice(deviceBytes, spikeJs, fileName) {
  const swapped = withFile(parseAmxd(deviceBytes), 'markov.js', spikeJs);
  return serializeAmxd(withFileName(swapped, patcherFile(swapped).name, fileName));
}

async function main() {
  const mode = process.argv[2] || 'drums';
  if (!['drums', 'clip'].includes(mode)) throw new Error('usage: node scripts/spike-device.mjs drums|clip');
  const root = new URL('..', import.meta.url);
  const target = join(LIBRARY, `${NAME}.amxd`);
  writeFileSync(target, spikeDevice(readFileSync(new URL('device/Seed Runner.amxd', root)), readFileSync(new URL('tests/spike/spike-v020.js', root)), `${NAME}.amxd`));
  rmSync(OUT, { force: true });
  try {
    await new Promise((done) => setTimeout(done, INDEX_WAIT_MS)); // let Live's browser see the new file
    const answer = await request({ cmd: 'spike', device: NAME, seconds: 8, kit: mode === 'drums' });
    console.info(JSON.stringify(answer));
    if (!existsSync(OUT)) throw new Error('the spike device wrote no findings');
    console.info(JSON.stringify(JSON.parse(readFileSync(OUT, 'utf8')), null, 1));
  } finally {
    rmSync(target, { force: true });
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
