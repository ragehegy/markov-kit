/*
 * rules_view.js  --  the Rules page, drawn in a [jsui] (Max 8, ES5).
 * Left: the rule list with Add / Delete / Clear. Right: an editor for the selected rule
 * (drum, Every | Steps, a 16-step strip, strength slider).
 *
 * Messages in:
 *   model <json>   { rules: [..], selected, drums: [{ name, color }], startIndex, steps }
 * Out:
 *   ruleadd | removerule | clearrules | selectrule <i> | ruleedit <i> <rule json>
 *
 * The rule model is markov.js's: { state, type: "mod", n, k, multiplier } or
 * { state, type: "list", steps: [0-based], multiplier }. Step 0 belongs to the start drum,
 * so the strip never toggles it. Design: docs/build/UI_V2_PLAN.md (milestone 5).
 */

inlets = 1;
outlets = 1;

var FONT = "Arial";
var FONT_BOLD = "Arial Bold";
var LIST_W = 122;
var LIST_TOP = 2;
var ROW = 14;
var VISIBLE_ROWS = 8;
var MAX_TEXT = 26;
var STRIP_CELLS = 16;
var EX = 128; // editor x
var EW = 140; // editor width
var NUM_PX = 6; // number boxes: px of vertical drag per step
var MAX_N = 64;

var BUTTONS = {
  add: [0, 120, 38, 14],
  delete: [42, 120, 40, 14],
  clear: [86, 120, 36, 14]
};

var EDITOR = {
  drumPrev: [EX, 2, 14, 14],
  drumNext: [EX + EW - 14, 2, 14, 14],
  every: [EX, 20, EW / 2, 14],
  stepsMode: [EX + EW / 2, 20, EW / 2, 14],
  n: [EX + 34, 38, 24, 14],
  k: [EX + 94, 38, 24, 14],
  strip: [EX, 56, EW, 14],
  stripPage: [EX, 72, EW, 12],
  strength: [EX, 104, EW, 10]
};

var COLORS = {
  bg: [0.184, 0.184, 0.184, 1],
  panel: [0.235, 0.235, 0.235, 1],
  button: [0.29, 0.29, 0.29, 1],
  text: [0.824, 0.824, 0.824, 1],
  dim: [0.549, 0.549, 0.549, 1],
  faint: [0.38, 0.38, 0.38, 1],
  selected: [0.33, 0.33, 0.33, 1],
  accent: [1, 0.612, 0.227, 1],
  never: [0.878, 0.376, 0.306, 1],
  off: [0.26, 0.26, 0.26, 1]
};

// ---------------------------------------------------------------------------
// PURE HELPERS
// ---------------------------------------------------------------------------

function fmt(x) {
  return String(+x.toFixed(2));
}

/** Strength slider position 0..1 -> multiplier. 0-25 %: 0..1 in .05; then x1..x16 log in .25. */
function posToWeight(p) {
  var q = Math.max(0, Math.min(1, p));
  if (q <= 0.25) return +(Math.round(q / 0.25 / 0.05) * 0.05).toFixed(2);
  return Math.round(Math.pow(2, ((q - 0.25) / 0.75) * 4) * 4) / 4;
}

function weightToPos(w) {
  if (w <= 1) return Math.max(0, w) * 0.25;
  return 0.25 + (Math.log(Math.min(16, w)) / Math.LN2 / 4) * 0.75;
}

function strengthText(w) {
  if (w === 0) return "Never";
  if (w === 1) return "No change";
  return "×" + fmt(w);
}

function describe(rule) {
  var where;
  if (rule.type === "mod") where = "every " + rule.n + (rule.k ? " from " + (rule.k + 1) : "");
  else where = "step " + rule.steps.map(function (s) { return s + 1; }).join(",");
  var strength = rule.multiplier === 0 ? "never" : "×" + fmt(rule.multiplier);
  return rule.state + " · " + where + " · " + strength;
}

/** describe() cut to MAX_TEXT: a long step list is cut, the note and the strength stay. */
function listText(rule) {
  var s = describe(rule);
  if (s.length <= MAX_TEXT) return s;
  var tail = s.slice(s.lastIndexOf(" · "));
  var limit = Math.max(0, MAX_TEXT - tail.length - 1);
  var head = s.slice(0, limit);
  // Cut at a comma or space, never inside a step number or word; drop trailing separators.
  if (s.charAt(limit) !== "," && s.charAt(limit) !== " ") head = head.slice(0, Math.max(head.lastIndexOf(","), head.lastIndexOf(" ")) + 1);
  head = head.replace(/[\s,·]+$/, "");
  return head + "…" + tail;
}

/** The 0-based steps (< steps) a rule fires on. */
function ruleSteps(rule, steps) {
  if (rule.type !== "mod") return rule.steps.slice();
  var out = [];
  for (var t = 0; t < steps; t++) if (t % rule.n === rule.k) out.push(t);
  return out;
}

function copyRule(rule, changes) {
  var out = { state: rule.state, type: rule.type, multiplier: rule.multiplier };
  if (rule.type === "mod") {
    out.n = rule.n;
    out.k = rule.k;
  } else out.steps = rule.steps.slice();
  for (var key in changes) if (changes.hasOwnProperty(key)) out[key] = changes[key];
  if (out.type === "list") {
    delete out.n;
    delete out.k;
  } else delete out.steps;
  return out;
}

/** Steps view of a rule: list type without step 0. */
function asList(rule, steps) {
  var list = ruleSteps(rule, steps).filter(function (s) { return s !== 0; });
  return copyRule(rule, { type: "list", steps: list });
}

/** Toggle one step (step 0 is locked); the result is always a step list. Returns a new rule. */
function toggleStep(rule, step, steps) {
  if (step <= 0) return rule;
  var list = asList(rule, steps).steps;
  var at = list.indexOf(step);
  var next = at >= 0 ? list.filter(function (s) { return s !== step; }) : list.concat([step]);
  next.sort(function (a, b) { return a - b; });
  return copyRule(rule, { type: "list", steps: next });
}

/** Every mode from a step list: every 4 from the first step (or 1). */
function asEvery(rule) {
  if (rule.type === "mod") return rule;
  var first = rule.steps.length ? rule.steps[0] : 0;
  return copyRule(rule, { type: "mod", n: 4, k: first % 4 });
}

function listOffset(sel, n) {
  if (n <= VISIBLE_ROWS || sel < VISIBLE_ROWS) return 0;
  return Math.min(sel - VISIBLE_ROWS + 1, n - VISIBLE_ROWS);
}

function inRect(r, x, y) {
  return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
}

function cellWidth() {
  return (EDITOR.strip[2] - (STRIP_CELLS - 1)) / STRIP_CELLS;
}

function drumIndex(drums, name) {
  for (var i = 0; i < drums.length; i++) if (drums[i].name === name) return i;
  return -1;
}

// ---------------------------------------------------------------------------
// DRAWING
// ---------------------------------------------------------------------------

function setColor(g, c) {
  g.set_source_rgba(c[0], c[1], c[2], c.length > 3 ? c[3] : 1);
}

function box(g, c, r) {
  setColor(g, c);
  g.rectangle(r[0], r[1], r[2], r[3]);
  g.fill();
}

function label(g, c, x, y, s) {
  setColor(g, c);
  g.move_to(x, y);
  g.show_text(s);
}

function button(g, r, s, on, enabled) {
  box(g, on ? COLORS.accent : COLORS.button, r);
  label(g, on ? COLORS.bg : enabled ? COLORS.text : COLORS.faint, r[0] + 4, r[1] + r[3] - 4, s);
}

function drawList(g, v) {
  var n = v.rules.length;
  var off = listOffset(v.selected, n);
  for (var i = off; i < Math.min(n, off + VISIBLE_ROWS); i++) {
    var y = LIST_TOP + (i - off) * ROW;
    var rule = v.rules[i];
    if (i === v.selected) box(g, COLORS.selected, [0, y, LIST_W, ROW]);
    var d = v.drums[drumIndex(v.drums, rule.state)];
    box(g, d ? d.color : COLORS.dim, [2, y + 4, 6, 6]);
    var s = listText(rule);
    g.select_font_face(i === v.selected ? FONT_BOLD : FONT);
    label(g, i === v.selected ? [1, 1, 1, 1] : COLORS.text, 11, y + ROW - 4, s);
  }
  g.select_font_face(FONT);
  if (n > VISIBLE_ROWS) label(g, COLORS.dim, LIST_W - 22, 118, (off + 1) + "–" + Math.min(n, off + VISIBLE_ROWS));
  button(g, BUTTONS.add, "Add", false, true);
  button(g, BUTTONS["delete"], "Delete", false, n > 0);
  button(g, BUTTONS.clear, "Clear", false, n > 0);
}

function drawStrip(g, v, rule, page) {
  var r = EDITOR.strip;
  var cw = cellWidth();
  var on = ruleSteps(rule, v.steps);
  var strong = rule.multiplier >= 1;
  for (var i = 0; i < STRIP_CELLS; i++) {
    var step = page * STRIP_CELLS + i;
    var x = r[0] + i * (cw + 1);
    var c = COLORS.off;
    if (step >= v.steps) c = COLORS.bg;
    else if (step === 0) c = COLORS.faint;
    else if (on.indexOf(step) >= 0) c = strong ? COLORS.accent : COLORS.never;
    box(g, c, [x, r[1], cw, r[3]]);
  }
  if (v.steps > STRIP_CELLS) {
    var pages = Math.ceil(v.steps / STRIP_CELLS);
    label(g, COLORS.dim, r[0], EDITOR.stripPage[1] + 9, "Steps " + (page * STRIP_CELLS + 1) + "–" + Math.min(v.steps, (page + 1) * STRIP_CELLS) + "  (" + (page + 1) + "/" + pages + " ▸)");
  }
}

function drawEditor(g, v, rule, page) {
  var e = EDITOR;
  var d = v.drums[drumIndex(v.drums, rule.state)];
  button(g, e.drumPrev, "◀", false, true);
  button(g, e.drumNext, "▶", false, true);
  box(g, d ? d.color : COLORS.dim, [EX + 18, 6, 6, 6]);
  g.select_font_face(FONT_BOLD);
  label(g, COLORS.text, EX + 28, 13, rule.state);
  g.select_font_face(FONT);
  var every = rule.type === "mod";
  button(g, e.every, "Every", every, true);
  button(g, e.stepsMode, "Steps", !every, true);
  var c = every ? COLORS.text : COLORS.faint;
  label(g, c, EX, 49, "Every");
  box(g, COLORS.panel, e.n);
  label(g, c, e.n[0] + 4, 49, every ? String(rule.n) : "-");
  label(g, c, EX + 64, 49, "from");
  box(g, COLORS.panel, e.k);
  label(g, c, e.k[0] + 4, 49, every ? String(rule.k + 1) : "-");
  drawStrip(g, v, rule, page);
  label(g, COLORS.dim, EX, 98, "Strength");
  var txt = strengthText(rule.multiplier);
  label(g, rule.multiplier === 0 ? COLORS.never : COLORS.text, EX + 60, 98, txt);
  var s = e.strength;
  box(g, COLORS.panel, s);
  var p = weightToPos(rule.multiplier);
  box(g, rule.multiplier >= 1 ? COLORS.accent : COLORS.never, [s[0], s[1], Math.max(1, p * s[2]), s[3]]);
  box(g, COLORS.text, [s[0] + Math.round(0.25 * s[2]), s[1] - 2, 1, s[3] + 4]); // "no change" tick
}

function draw(g, v, w, h, page) {
  box(g, COLORS.bg, [0, 0, w, h]);
  g.select_font_face(FONT);
  g.set_font_size(9);
  drawList(g, v);
  var rule = v.rules[v.selected];
  if (!rule) {
    label(g, COLORS.dim, EX, 20, "Add a rule to boost or");
    label(g, COLORS.dim, EX, 32, "block a note on chosen");
    label(g, COLORS.dim, EX, 44, "steps of the pattern.");
    return;
  }
  drawEditor(g, v, rule, page || 0);
}

// ---------------------------------------------------------------------------
// MAX GLUE
// ---------------------------------------------------------------------------

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

var view = { rules: [], selected: 0, drums: [], startIndex: 0, steps: 16 };
var stripPage = 0;
var drag = null; // { kind: "n" | "k" | "strength", startY, start, rule }

function shown() {
  if (!drag || !drag.rule) return view;
  var rules = view.rules.slice();
  rules[view.selected] = drag.rule;
  return { rules: rules, selected: view.selected, drums: view.drums, startIndex: view.startIndex, steps: view.steps };
}

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, shown(), size[0], size[1], stripPage);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = {
      rules: v.rules || [],
      selected: Math.max(0, Math.min(v.selected || 0, (v.rules || []).length - 1)),
      drums: v.drums || [],
      startIndex: v.startIndex || 0,
      steps: v.steps || 16
    };
  } catch (e) {
    post("rules_view: bad model (" + e.message + ")\n");
    return;
  }
  if (stripPage * STRIP_CELLS >= view.steps) stripPage = 0;
  mgraphics.redraw();
}

function sendEdit(rule) {
  var rules = view.rules.slice();
  rules[view.selected] = rule;
  view = { rules: rules, selected: view.selected, drums: view.drums, startIndex: view.startIndex, steps: view.steps };
  outlet(0, ["ruleedit", view.selected, JSON.stringify(rule)]);
}

function clickList(x, y) {
  if (x >= LIST_W || y < LIST_TOP) return false;
  var i = listOffset(view.selected, view.rules.length) + Math.floor((y - LIST_TOP) / ROW);
  if (i >= view.rules.length || Math.floor((y - LIST_TOP) / ROW) >= VISIBLE_ROWS) return false;
  outlet(0, ["selectrule", i]);
  view = { rules: view.rules, selected: i, drums: view.drums, startIndex: view.startIndex, steps: view.steps };
  return true;
}

function clickButtons(x, y) {
  if (inRect(BUTTONS.add, x, y)) outlet(0, ["ruleadd"]);
  else if (inRect(BUTTONS["delete"], x, y)) outlet(0, ["removerule"]);
  else if (inRect(BUTTONS.clear, x, y)) outlet(0, ["clearrules"]);
  else return false;
  return true;
}

function nextDrum(rule, dir) {
  var n = view.drums.length;
  if (!n) return rule;
  var i = drumIndex(view.drums, rule.state);
  var j = ((i < 0 ? 0 : i) + dir + n) % n;
  return copyRule(rule, { state: view.drums[j].name });
}

function clickEditor(x, y, rule) {
  var e = EDITOR;
  if (inRect(e.drumPrev, x, y)) sendEdit(nextDrum(rule, -1));
  else if (inRect(e.drumNext, x, y)) sendEdit(nextDrum(rule, 1));
  else if (inRect(e.every, x, y)) {
    if (rule.type !== "mod") sendEdit(asEvery(rule));
  } else if (inRect(e.stepsMode, x, y)) {
    if (rule.type === "mod") sendEdit(asList(rule, view.steps));
  } else if (inRect(e.strip, x, y)) {
    var cell = Math.floor((x - e.strip[0]) / (cellWidth() + 1));
    var step = stripPage * STRIP_CELLS + Math.min(STRIP_CELLS - 1, cell);
    if (step > 0 && step < view.steps) sendEdit(toggleStep(rule, step, view.steps));
  } else if (inRect(e.stripPage, x, y) && view.steps > STRIP_CELLS) {
    stripPage = (stripPage + 1) % Math.ceil(view.steps / STRIP_CELLS);
  } else if (rule.type === "mod" && inRect(e.n, x, y)) drag = { kind: "n", startY: y, start: rule.n, rule: rule };
  else if (rule.type === "mod" && inRect(e.k, x, y)) drag = { kind: "k", startY: y, start: rule.k, rule: rule };
  else if (inRect([e.strength[0], e.strength[1] - 4, e.strength[2], e.strength[3] + 8], x, y)) {
    drag = { kind: "strength", startY: y, start: rule.multiplier, rule: rule, original: rule };
    dragTo(x, y);
  }
}

function onclick(x, y, but) {
  drag = null;
  if (!clickButtons(x, y) && !clickList(x, y)) {
    var rule = view.rules[view.selected];
    if (rule) clickEditor(x, y, rule);
  }
  mgraphics.redraw();
}

function dragTo(x, y) {
  var base = view.rules[view.selected];
  if (drag.kind === "strength") {
    var s = EDITOR.strength;
    drag.rule = copyRule(base, { multiplier: posToWeight((x - s[0]) / s[2]) });
  } else {
    var steps = Math.round((drag.startY - y) / NUM_PX);
    if (drag.kind === "n") {
      var n = Math.max(1, Math.min(MAX_N, drag.start + steps));
      drag.rule = copyRule(base, { n: n, k: Math.min(base.k, n - 1) });
    } else drag.rule = copyRule(base, { k: Math.max(0, Math.min(base.n - 1, drag.start + steps)) });
  }
}

function ondrag(x, y, but) {
  if (!drag) return;
  dragTo(x, y);
  if (!but) {
    var edited = drag.rule;
    drag = null;
    if (JSON.stringify(edited) !== JSON.stringify(view.rules[view.selected])) sendEdit(edited);
  }
  mgraphics.redraw();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    describe: describe,
    listText: listText,
    posToWeight: posToWeight,
    weightToPos: weightToPos,
    strengthText: strengthText,
    ruleSteps: ruleSteps,
    toggleStep: toggleStep,
    asList: asList,
    asEvery: asEvery,
    listOffset: listOffset,
    draw: draw,
    LIST_TOP: LIST_TOP,
    ROW: ROW,
    BUTTONS: BUTTONS,
    EDITOR: EDITOR
  };
}
