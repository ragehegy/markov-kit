/*
 * pattern_view.js  --  the Pattern panel's step grid, drawn in a [jsui] (Max 8, ES5).
 *
 * Messages in:
 *   model <json>   whole view from markov.js: { steps, dirty, behind, rows: [{ name, color, cells }] }
 *                  behind: Clip mode and the clip lags the pattern: a 1 px accent frame
 *                  cells = one char per step: "x" hit, "r" hit with roll, "." none.
 *                  color = index into DRUM_COLORS. The rest drum is not sent.
 *                  rule (optional, Rules page only) = { row, steps: [0-based], strong }: the
 *                  selected rule, drawn as inner rings (accent = boost, red = weaken/never).
 *   <int>          playhead step (0-based), straight from the clock.
 * Out:
 *   patternclick <drum name> <step>   a click on a step while a rule is shown (step 1 never).
 *
 * Design: docs/build/UI_V2_PLAN.md (milestone 2). Step numbers show 1-based.
 */

inlets = 1;
outlets = 1;

// Drum hues from the design: oklch(0.74 0.13 H), H = 35, 90, 150, 205, 255, 305, 350.
var DRUM_COLORS = [
  [0.944, 0.545, 0.445],
  [0.795, 0.653, 0.227],
  [0.411, 0.759, 0.495],
  [0, 0.759, 0.822],
  [0.44, 0.68, 0.985],
  [0.745, 0.584, 0.927],
  [0.908, 0.53, 0.715]
];

var COLORS = {
  bg: [0.098, 0.098, 0.098, 1],
  empty: [0.165, 0.165, 0.165, 1],
  beat: [0.2, 0.2, 0.2, 1],
  playhead: [0.29, 0.29, 0.29, 1],
  text: [0.549, 0.549, 0.549, 1],
  accent: [1, 0.612, 0.227, 1],
  ring: [1, 1, 1, 1],
  notch: [0, 0, 0, 0.45],
  weaken: [0.878, 0.376, 0.306, 1]
};

var PAD = 4;
var HEADER = 9;
var LABEL_W = 34; // room for six-letter names like "KickTL"
var GAP = 1;
var MAX_ROW = 18;
var MAX_SHOWN = 32;
var DIM = 0.5; // whole view at 50 % while edits wait
var FONT = "Arial";
var FONT_SIZE = 9;

var view = { steps: 0, dirty: false, behind: false, rows: [] };
var playhead = -1;

// ---------------------------------------------------------------------------
// LAYOUT (pure)
// ---------------------------------------------------------------------------

/** Which 32-step page to show: the one holding the playhead. */
function pageFor(steps, head) {
  if (steps <= MAX_SHOWN) return { start: 0, shown: steps };
  var start = head >= 0 ? Math.floor(head / MAX_SHOWN) * MAX_SHOWN : 0;
  return { start: start, shown: Math.min(MAX_SHOWN, steps - start) };
}

function rowHeight(rows, gridH) {
  if (rows <= 0) return 0;
  return Math.min(MAX_ROW, Math.floor((gridH - (rows - 1) * GAP) / rows));
}

/** Everything paint() needs, in pixels, for a view of size w x h. */
function layout(v, head, w, h) {
  var page = pageFor(v.steps, head);
  var gridX = PAD + LABEL_W;
  var gridY = PAD + HEADER + 2;
  var gridW = w - gridX - PAD;
  var gridH = h - gridY - PAD;
  var shown = Math.max(page.shown, 1);
  var cellW = (gridW - (shown - 1) * GAP) / shown;
  var every = shown > 16 ? 8 : 4;
  var labels = [];
  var local = head - page.start;
  for (var i = 0; i < page.shown; i++) {
    var isHead = i === local;
    if (!isHead && (page.start + i) % every !== 0) continue;
    if (!isHead && local >= 0 && Math.abs(i - local) * (cellW + GAP) < 12) continue; // keep the playhead number readable
    labels.push({ x: gridX + i * (cellW + GAP), text: String(page.start + i + 1), accent: isHead });
  }
  return {
    page: page,
    gridX: gridX,
    gridY: gridY,
    cellW: cellW,
    rowH: rowHeight(v.rows.length, gridH),
    labels: labels,
    pageLabel: v.steps > MAX_SHOWN ? page.start + 1 + "–" + (page.start + page.shown) : ""
  };
}

// ---------------------------------------------------------------------------
// DRAWING (g = mgraphics, or a test double with the same methods)
// ---------------------------------------------------------------------------

function fade(c, alpha) {
  return [c[0], c[1], c[2], (c.length > 3 ? c[3] : 1) * alpha];
}

function fillRect(g, c, alpha, x, y, w, h) {
  var f = fade(c, alpha);
  g.set_source_rgba(f[0], f[1], f[2], f[3]);
  g.rectangle(x, y, w, h);
  g.fill();
}

function text(g, c, alpha, x, y, s) {
  var f = fade(c, alpha);
  g.set_source_rgba(f[0], f[1], f[2], f[3]);
  g.move_to(x, y);
  g.show_text(s);
}

/** Text width: mgraphics measures it in Max; elsewhere about 5 px a character at 9 px. */
function textWidth(g, s) {
  var m = g.text_measure ? g.text_measure(s) : null;
  return m && typeof m[0] === "number" && isFinite(m[0]) ? m[0] : s.length * 5;
}

/** The longest start of the name that fits maxW pixels (at least one letter). */
function fitName(g, name, maxW) {
  var s = String(name);
  while (s.length > 1 && textWidth(g, s) > maxW) s = s.slice(0, -1);
  return s;
}

function cellBase(step, head) {
  if (step === head) return COLORS.playhead;
  return step % 4 === 0 ? COLORS.beat : COLORS.empty;
}

function drawRow(g, L, row, r, head, alpha) {
  var y = L.gridY + r * (L.rowH + GAP);
  var color = DRUM_COLORS[row.color % DRUM_COLORS.length];
  text(g, color, alpha, PAD, y + Math.min(L.rowH, 12) - 2, fitName(g, row.name, LABEL_W - 3));
  for (var i = 0; i < L.page.shown; i++) {
    var step = L.page.start + i;
    var x = L.gridX + i * (L.cellW + GAP);
    var mark = row.cells.charAt(step);
    var hit = mark === "x" || mark === "r";
    fillRect(g, hit ? color : cellBase(step, head), alpha, x, y, L.cellW, L.rowH);
    if (hit && step === head) {
      var ring = fade(COLORS.ring, alpha);
      g.set_source_rgba(ring[0], ring[1], ring[2], ring[3]);
      g.set_line_width(1);
      g.rectangle(x + 0.5, y + 0.5, L.cellW - 1, L.rowH - 1);
      g.stroke();
    }
    if (mark === "r") fillRect(g, COLORS.notch, alpha, x + L.cellW - 2, y, 2, L.rowH);
  }
}

/** The selected rule's steps as inner rings on its drum's row. */
function drawRule(g, L, rule) {
  if (!rule || rule.row < 0) return;
  var y = L.gridY + rule.row * (L.rowH + GAP);
  var c = rule.strong ? COLORS.accent : COLORS.weaken;
  g.set_source_rgba(c[0], c[1], c[2], c[3]);
  g.set_line_width(1);
  for (var i = 0; i < rule.steps.length; i++) {
    var local = rule.steps[i] - L.page.start;
    if (local < 0 || local >= L.page.shown) continue;
    var x = L.gridX + local * (L.cellW + GAP);
    g.rectangle(x + 1.5, y + 1.5, L.cellW - 3, L.rowH - 3);
    g.stroke();
  }
}

/** The { row, step } under a point, or null. */
function cellAt(L, rows, x, y) {
  if (x < L.gridX || y < L.gridY || L.rowH <= 0) return null;
  var i = Math.floor((x - L.gridX) / (L.cellW + GAP));
  var r = Math.floor((y - L.gridY) / (L.rowH + GAP));
  if (i >= L.page.shown || r >= rows) return null;
  return { row: r, step: L.page.start + i };
}

function draw(g, v, head, w, h) {
  var alpha = v.dirty ? DIM : 1;
  var L = layout(v, head, w, h);
  fillRect(g, COLORS.bg, 1, 0, 0, w, h);
  g.select_font_face(FONT);
  g.set_font_size(FONT_SIZE);
  if (L.pageLabel) text(g, COLORS.text, alpha, PAD, PAD + HEADER - 1, L.pageLabel);
  for (var k = 0; k < L.labels.length; k++) {
    var lab = L.labels[k];
    text(g, lab.accent ? COLORS.accent : COLORS.text, alpha, lab.x, PAD + HEADER - 1, lab.text);
  }
  for (var r = 0; r < v.rows.length; r++) drawRow(g, L, v.rows[r], r, head, alpha);
  drawRule(g, L, v.rule);
  if (v.behind) {
    g.set_source_rgba(COLORS.accent[0], COLORS.accent[1], COLORS.accent[2], 1);
    g.set_line_width(1);
    g.rectangle(0.5, 0.5, w - 1, h - 1);
    g.stroke();
  }
}

// ---------------------------------------------------------------------------
// MAX GLUE
// ---------------------------------------------------------------------------

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, view, playhead, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = { steps: v.steps || 0, dirty: !!v.dirty, behind: !!v.behind, rows: v.rows || [], rule: v.rule || null };
  } catch (e) {
    post("pattern_view: bad model (" + e.message + ")\n");
    return;
  }
  mgraphics.redraw();
}

function onclick(x, y, but) {
  if (!view.rule) return;
  var size = mgraphics.size;
  var hit = cellAt(layout(view, playhead, size[0], size[1]), view.rows.length, x, y);
  if (hit && hit.step > 0) outlet(0, ["patternclick", view.rows[hit.row].name, hit.step]);
}

function msg_int(i) {
  if (i === playhead) return;
  playhead = i;
  mgraphics.redraw();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { fitName: fitName, layout: layout, pageFor: pageFor, cellAt: cellAt, draw: draw, DRUM_COLORS: DRUM_COLORS, COLORS: COLORS };
}
