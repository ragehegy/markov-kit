// Renders the device's drawn views (jsui scripts) to an HTML page of SVGs, without Max.
// Runs the real markov.js to build the models, so previews show real patterns.
//
// Usage: node scripts/preview-views.mjs <out.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCALE = 2;

function load(file, extra = {}) {
  const sandbox = { module: { exports: {} }, post() {}, outlet() {}, arrayfromargs: (a) => Array.prototype.slice.call(a), ...extra };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(`${ROOT}${file}`, 'utf8'), sandbox, { filename: file });
  return sandbox;
}

/** A stand-in for mgraphics that writes SVG. */
function svgGraphics() {
  const parts = [];
  let color = 'rgba(0,0,0,1)';
  let path = null;
  let lineWidth = 1;
  let fontSize = 9;
  const rgba = (r, g, b, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
  return {
    parts,
    set_source_rgba: (...c) => {
      color = rgba(...c);
    },
    rectangle: (x, y, w, h) => {
      path = { x, y, w, h };
    },
    arc: (x, y, r, a, b) => {
      const at = (t) => `${x + Math.cos(t) * r} ${y + Math.sin(t) * r}`;
      path = { d: `M${at(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b)}` };
    },
    line_to: (x, y) => {
      path = { d: `M${path.x} ${path.y}L${x} ${y}` };
    },
    ellipse: (x, y, w, h) => {
      path = { x, y, w, h, r: w / 2 };
    },
    fill: () => parts.push(`<rect rx="${path.r ?? 0}" x="${path.x}" y="${path.y}" width="${path.w}" height="${path.h}" fill="${color}"/>`),
    stroke: () =>
      parts.push(path.d ? `<path d="${path.d}" fill="none" stroke="${color}" stroke-width="${lineWidth}"/>` : `<rect rx="${path.r ?? 0}" x="${path.x}" y="${path.y}" width="${path.w}" height="${path.h}" fill="none" stroke="${color}" stroke-width="${lineWidth}"/>`),
    set_line_width: (w) => {
      lineWidth = w;
    },
    select_font_face: () => {},
    set_font_size: (s) => {
      fontSize = s;
    },
    move_to: (x, y) => {
      path = { x, y };
    },
    show_text: (s) =>
      parts.push(`<text x="${path.x}" y="${path.y}" fill="${color}" font-family="Arial" font-size="${fontSize}">${s}</text>`),
  };
}

function render(viewFile, model, head, w, h) {
  const view = load(`device/src/ui/${viewFile}`).module.exports;
  const g = svgGraphics();
  if (viewFile === 'pattern_view.js' || viewFile === 'chance_view.js') view.draw(g, model, head, w, h);
  else view.draw(g, model, w, h);
  return `<svg width="${w * SCALE}" height="${h * SCALE}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${g.parts.join('')}</svg>`;
}

function engineModel(setup) {
  const m = load('device/src/markov.js');
  m.loaded();
  setup(m);
  return m.module.exports.patternModel();
}

const CASES = [
  ['Default, playhead on step 7', engineModel(() => {}), 6],
  ['Snare rolls (Roll 2 = 60 %, 2 hits), playhead on a hit', engineModel((m) => { m.rollchance(1, 60); m.rollcount(2); m.regenerate(); }), 6],
  ['Changes waiting (dimmed)', engineModel((m) => { m.steps(12); }), 3],
  ['64 steps, second page', engineModel((m) => { m.steps(64); m.regenerate(); }), 40],
  ['8 drums (7 rows, Rest hidden)', engineModel((m) => { m.numstates(8); m.regenerate(); }), 9],
];

function mapModel(setup) {
  const m = load('device/src/markov.js');
  m.loaded();
  setup(m);
  return m.module.exports.mapModel();
}

const MAPS = [
  ['Map, default', mapModel(() => {})],
  ['Map, 8 notes', mapModel((m) => m.numstates(8))],
];

function chanceModel(setup) {
  const m = load('device/src/markov.js');
  m.loaded();
  setup(m);
  return m.module.exports.chanceModel();
}

const CHANCE = [
  ['Chance bars, default (Kick selected)', chanceModel(() => {}), 0],
  ['Chance bars, 8 drums, Hats selected', chanceModel((m) => m.numstates(8)), 2],
];

function rulesSetup(m) {
  m.ruleadd();
  m.ruleedit(0, JSON.stringify({ state: 'Kick', type: 'mod', n: 4, k: 0, multiplier: 16 }));
  m.ruleadd();
  m.ruleedit(1, JSON.stringify({ state: 'Snare', type: 'list', steps: [4, 12], multiplier: 0 }));
  m.ruleadd();
  m.ruleedit(2, JSON.stringify({ state: 'Hats', type: 'mod', n: 2, k: 1, multiplier: 1.5 }));
  m.selectrule(1);
  m.edit(1);
  m.page(2);
}

function rulesModel(setup) {
  const m = load('device/src/markov.js');
  m.loaded();
  setup(m);
  return m.module.exports.rulesModel();
}

const RULES = [
  ['Rules, Snare "never" rule selected', rulesModel(rulesSetup)],
  ['Rules, Kick every 4 selected', rulesModel((m) => { rulesSetup(m); m.selectrule(0); })],
  ['Rules, none yet', rulesModel(() => {})],
];
CASES.push(['Pattern on the Rules page: rings on the selected rule (Snare, never on 5 and 13)', engineModel(rulesSetup), -1]);

const out = process.argv[2];
if (!out) {
  console.error('usage: node scripts/preview-views.mjs <out.html>');
  process.exit(1);
}
const html = `<!doctype html><meta charset="utf-8"><body style="background:#2f2f2f;color:#d2d2d2;font:13px Arial;padding:16px">
${CASES.map(([title, model, head]) => `<h3 style="font-weight:500">${title}</h3>${render('pattern_view.js', model, head, 200, 157)}`).join('\n')}
${CHANCE.map(([title, model, sel]) => `<h3 style="font-weight:500">${title}</h3>${render('chance_view.js', model, sel, 268, 120)}`).join('\n')}
${RULES.map(([title, model]) => `<h3 style="font-weight:500">${title}</h3>${render('rules_view.js', model, -1, 268, 136)}`).join('\n')}
${MAPS.map(([title, model]) => `<h3 style="font-weight:500">${title}</h3>${render('map_view.js', model, -1, 224, 136)}`).join('\n')}
</body>`;
writeFileSync(out, html);
console.info(`preview: ${CASES.length + MAPS.length + CHANCE.length + RULES.length} views -> ${out}`);
