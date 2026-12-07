// Turns compat/matrix.json into the user-facing table docs/user/COMPATIBILITY.md.
//   node scripts/compat-docs.mjs          write the doc
//   node scripts/compat-docs.mjs --check  exit 1 if the doc is out of date
// Policy and tiers: docs/build/COMPATIBILITY_PLAN.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MATRIX = `${ROOT}compat/matrix.json`;
const DOC = `${ROOT}docs/user/COMPATIBILITY.md`;

const STATUSES = { pass: 'Works', issues: 'Works, with known issues', fail: 'Doesn’t work', blocked: 'Couldn’t be tested' };
const TIERS = { 1: 'Tested every release', 2: 'Best effort', 3: 'Not tested by us' };

/** Compare dotted versions numerically: "8.1.11" > "8.1.3"; missing parts count as 0. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Problems with the matrix, as readable strings; [] when it's valid. */
export function validateMatrix(m) {
  const errors = [];
  if (!m?.minimum?.live || !m?.minimum?.max) errors.push('minimum.live and minimum.max are required');
  const ids = new Set();
  for (const c of m?.configs || []) {
    if (ids.has(c.id)) errors.push(`duplicate config id ${c.id}`);
    ids.add(c.id);
    if (!TIERS[c.tier]) errors.push(`config ${c.id}: tier must be 1, 2 or 3`);
    for (const key of ['os', 'live', 'max']) if (!c[key]) errors.push(`config ${c.id}: ${key} is required`);
    for (const r of c.results || []) {
      if (!STATUSES[r.status]) errors.push(`config ${c.id}: unknown status "${r.status}"`);
      if (!r.version || !r.date) errors.push(`config ${c.id}: results need version and date`);
    }
  }
  return errors;
}

function latest(results) {
  return [...(results || [])].sort((a, b) => compareVersions(b.version, a.version) || String(b.date).localeCompare(String(a.date)))[0];
}

function resultCell(r) {
  if (!r) return 'Not tested yet';
  const where = r.os ? ` (${r.os})` : '';
  return `${STATUSES[r.status]} with v${r.version}${where}`;
}

/** The whole COMPATIBILITY.md as a string. */
export function renderCompat(m) {
  const rows = [...m.configs]
    .sort((a, b) => a.tier - b.tier) // stable: keeps the matrix's order within a tier
    .map((c) => {
      const r = latest(c.results);
      const note = r?.note ? r.note.replace(/\|/g, '\\|') : '';
      return `| ${c.os} | Live ${c.live} | Max ${c.max} | ${TIERS[c.tier]} | ${resultCell(r)} | ${note} |`;
    });
  return `# Compatibility

Where Seed Runner runs, and where it has been tested. This page is generated from
\`compat/matrix.json\`; don't edit it by hand.

## Requirements

- **Live ${m.minimum.live} or newer** (Max ${m.minimum.max} or newer, which comes with Live).
- **Edition:** ${m.editions.supported.join(', or ')}.
- **Can't run it:** ${m.editions.unsupported.join(', ')}; ${m.unsupported.join(', ')}.

## Tested setups

| OS | Live | Max | Testing | Latest result | Notes |
|---|---|---|---|---|---|
${rows.join('\n')}

"Not tested by us" means it should work (same device file), but nobody has checked yet.
Running Seed Runner somewhere not listed? Tell us with a
[compatibility report](https://github.com/ragehegy/markov-kit/issues/new?template=compatibility_report.yml).
`;
}

function main() {
  const m = JSON.parse(readFileSync(MATRIX, 'utf8'));
  const errors = validateMatrix(m);
  if (errors.length) {
    console.error(`compat/matrix.json:\n  ${errors.join('\n  ')}`);
    process.exit(1);
  }
  const md = renderCompat(m);
  if (process.argv.includes('--check')) {
    const current = readFileSync(DOC, 'utf8');
    if (current !== md) {
      console.error('docs/user/COMPATIBILITY.md is out of date: run npm run compat:docs');
      process.exit(1);
    }
    console.info('compat: docs up to date');
    return;
  }
  writeFileSync(DOC, md);
  console.info(`compat: wrote ${DOC}`);
}

// Run directly (not imported)? Compared case-insensitively: Windows may change the drive letter's case.
const ranDirectly = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (ranDirectly) main();
