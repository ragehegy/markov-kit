// Golden-pattern test in a running Live. See docs/dev/LIVE_TEST.md.
//   npm run test:live -- install                 copy the harness to Live's User Library
//   npm run test:live -- ping                    is the harness running in Live?
//   npm run test:live -- run [--scenario all|factory|rolls] [--bars 2] [--tempo 120]
//                           [--config D] [--save]
// "run" asks the harness to record the device's output and compares it with the notes the
// engine (device/src/markov.js) predicts. --save writes compat/results/<version>/<config>.json.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { homedir, platform } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareNotes, expectedNotes, SCENARIOS } from './live-test-lib.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HARNESS_SRC = join(ROOT, 'tests', 'live-harness', 'MarkovKitHarness');
const PORT = 9898;
const REPLY_TIMEOUT_MS = 120000;

function userLibrary() {
  // Live's default User Library: ~/Music/Ableton on macOS, ~/Documents/Ableton on Windows.
  const base = platform() === 'win32' ? join(homedir(), 'Documents') : join(homedir(), 'Music');
  return join(base, 'Ableton', 'User Library');
}

function install() {
  const dest = join(userLibrary(), 'Remote Scripts', 'MarkovKitHarness');
  mkdirSync(dest, { recursive: true });
  cpSync(HARNESS_SRC, dest, { recursive: true, filter: (src) => !src.includes('__pycache__') });
  console.info(`Installed the harness to ${dest}`);
  console.info('Next: restart Live, then Preferences > Link, Tempo & MIDI > Control Surface: MarkovKitHarness.');
}

/** Send one JSON request to the harness and wait for its one-line JSON answer. */
export function request(payload, timeoutMs = REPLY_TIMEOUT_MS) {
  return new Promise((resolvePromise, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: PORT });
    let data = '';
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('no answer from the harness in time'));
    }, timeoutMs);
    socket.on('connect', () => socket.write(`${JSON.stringify(payload)}\n`));
    socket.on('data', (chunk) => {
      data += chunk;
    });
    socket.on('end', () => {
      clearTimeout(timer);
      try {
        resolvePromise(JSON.parse(data.trim()));
      } catch (e) {
        reject(new Error(`bad answer from the harness: ${data.slice(0, 200)}`));
      }
    });
    socket.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`can't reach the harness on 127.0.0.1:${PORT} (${e.code}). Is Live running with the MarkovKitHarness control surface?`));
    });
  });
}

function option(args, name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

async function run(args) {
  const bars = Number(option(args, 'bars', '2'));
  const tempo = Number(option(args, 'tempo', '120'));
  const config = option(args, 'config', 'local');
  const which = option(args, 'scenario', 'all');
  const names = which === 'all' ? Object.keys(SCENARIOS) : [which];
  const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
  const report = { version, config, date: new Date().toISOString().slice(0, 10), tempo, bars, scenarios: [] };
  let failed = false;
  for (const name of names) {
    const scenario = SCENARIOS[name];
    if (!scenario) throw new Error(`unknown scenario ${name}`);
    process.stdout.write(`${name}: recording ${bars} bars at ${tempo} BPM in Live... `);
    const answer = await request({ cmd: 'golden', params: scenario.live, bars, tempo });
    if (!answer.ok) {
      console.info(`ERROR\n  ${answer.error}`);
      report.scenarios.push({ name, ok: false, error: answer.error });
      failed = true;
      continue;
    }
    report.live = answer.live;
    const result = compareNotes(expectedNotes(scenario, tempo), answer.notes);
    console.info(result.ok ? `pass (${answer.notes.length} notes, ${result.cycles} bars${result.offsetSteps ? `, offset ${result.offsetSteps} steps` : ''})` : 'FAIL');
    for (const p of result.problems.slice(0, 20)) console.info(`  ${p}`);
    report.scenarios.push({ name, ok: result.ok, notes: answer.notes.length, cycles: result.cycles, offsetSteps: result.offsetSteps, problems: result.problems });
    failed = failed || !result.ok;
  }
  if (args.includes('--save')) {
    const dir = join(ROOT, 'compat', 'results', version);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${config}.json`);
    writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    console.info(`Saved ${file}`);
  }
  process.exitCode = failed ? 1 : 0;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'install') return install();
  if (cmd === 'ping') {
    const answer = await request({ cmd: 'ping' }, 5000);
    console.info(`Harness v${answer.harness} running in Live ${answer.live}`);
    return undefined;
  }
  if (cmd === 'run') return run(args);
  console.error('usage: npm run test:live -- install | ping | run [--scenario all|factory|rolls] [--bars 2] [--tempo 120] [--config D] [--save]');
  process.exitCode = 2;
  return undefined;
}

const ranDirectly = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (ranDirectly) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

