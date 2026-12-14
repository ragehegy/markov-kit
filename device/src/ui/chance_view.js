/*
 * chance_view.js  --  the Chance page: one stacked bar per drum showing the chances of
 * each next drum, drawn in a [jsui] (Max 8, ES5). Drag to edit.
 *
 * Messages in:
 *   model <json>   { rows: [{ name, color: [r,g,b], isRest, weights: [..] }], readout? } from markov.js;
 *                  readout { text, accent } replaces the footer line (Copy / Paste results)
 *   mode 0|1       0 = Size (drag a segment, the row rebalances), 1 = Edge (drag a border)
 *   <int>          same as mode (straight from the Size | Edge tab)
 * Out:
 *   setrow <r> <w0> <w1> ...   the edited row, sent once when the mouse is released
 *
 * Design: docs/build/UI_V2_PLAN.md (milestone 4). Selection is view state, kept here.
 */

inlets = 1;
outlets = 1;

var SIDES_H = 11; // "Playing now ↓ · Plays next →" line (v0.2.0 design, 1a)
var PLAYS_NEXT_X = 72; // after "Playing now ↓" (about 55 px at 8 px), so the two never touch
var TOP = SIDES_H + 2;
var NAME_W = 34; // room for six-letter names like "KickTL", bold too
var BAR_X = NAME_W + 4;
var GAP = 2;
var MAX_ROW = 16;
var ROWS_AREA = 95;
var MIN_LABEL_SHARE = 0.12; // initial shown inside segments at least this wide
var PX_PER_ROW_SUM = 160; // Size mode: one row sum per 160 px of drag
var FONT = "Arial";
var FONT_BOLD = "Arial Bold";

var COLORS = {
  bg: [0.184, 0.184, 0.184, 1],
  text: [0.824, 0.824, 0.824, 1],
  dim: [0.549, 0.549, 0.549, 1],
  selected: [1, 1, 1, 1],
  accent: [1, 0.612, 0.227, 1],
  letter: [0.1, 0.1, 0.1, 1]
};

var view = { rows: [], readout: null };
var selected = 0;
var dragMode = 0;
var drag = null; // { row, seg, startX, start: [..], current: [..] }

// ---------------------------------------------------------------------------
// MATHS (pure)
// ---------------------------------------------------------------------------

function rowHeight(n) {
  if (n <= 0) return 0;
  return Math.min(MAX_ROW, Math.floor((ROWS_AREA - GAP * (n - 1)) / n));
}

function sum(ws) {
  var t = 0;
  for (var i = 0; i < ws.length; i++) t += ws[i];
  return t;
}

/** Segment x and width for each weight, filling barW. An all-zero row splits evenly. */
function segments(ws, barW) {
  var total = sum(ws);
  var out = [];
  var x = 0;
  for (var i = 0; i < ws.length; i++) {
    var w = total > 0 ? (ws[i] / total) * barW : barW / ws.length;
    out.push({ x: x, w: w });
    x += w;
  }
  return out;
}

function segmentAt(segs, x) {
  for (var i = 0; i < segs.length; i++) if (x < segs[i].x + segs[i].w) return i;
  return segs.length - 1;
}

/** Size mode: weight j grows by dx * rowSum / 160, never below 0. Returns a new row. */
function sizeDrag(ws, j, dx) {
  var out = ws.slice();
  var total = sum(ws) || 1;
  out[j] = Math.max(0, ws[j] + (dx * total) / PX_PER_ROW_SUM);
  return out;
}

/**
 * Edge mode: move the border right of segment j (left border for the last segment).
 * Only j and that neighbour change; their total stays the same; both stay >= 0.
 */
function edgeDrag(ws, j, dx, barW) {
  var out = ws.slice();
  var total = sum(ws) || 1;
  var delta = (dx / barW) * total;
  var left = j < ws.length - 1 ? j : j - 1;
  var right = left + 1;
  if (left < 0) return out;
  delta = Math.max(-ws[left], Math.min(ws[right], delta));
  out[left] = ws[left] + delta;
  out[right] = ws[right] - delta;
  return out;
}

/** A segment's label: the initial and its chance in percent, "K(20)". */
function segmentLabel(row, weights, k) {
  var total = sum(weights) || 1;
  return initial(row) + "(" + Math.round((weights[k] / total) * 100) + ")";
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

function initial(row) {
  return row.isRest ? "–" : String(row.name).charAt(0);
}

/** "After Kick:  K5  S20  H25  P20  –30" for the selected row. */
function footerText(rows, sel) {
  if (!rows.length) return "";
  var row = rows[sel] || rows[0];
  var total = sum(row.weights) || 1;
  var parts = [];
  for (var i = 0; i < rows.length; i++) parts.push(initial(rows[i]) + Math.round((row.weights[i] / total) * 100));
  return "After " + row.name + ":  " + parts.join("  ");
}

// ---------------------------------------------------------------------------
// DRAWING
// ---------------------------------------------------------------------------

function setColor(g, c) {
  g.set_source_rgba(c[0], c[1], c[2], c.length > 3 ? c[3] : 1);
}

function draw(g, v, sel, w, h) {
  setColor(g, COLORS.bg);
  g.rectangle(0, 0, w, h);
  g.fill();
  var n = v.rows.length;
  var rh = rowHeight(n);
  var barW = w - BAR_X;
  g.set_font_size(9);
  for (var r = 0; r < n; r++) {
    var row = v.rows[r];
    var y = TOP + r * (rh + GAP);
    var baseline = y + Math.min(rh, MAX_ROW) - 5;
    g.select_font_face(r === sel ? FONT_BOLD : FONT);
    setColor(g, r === sel ? COLORS.selected : COLORS.text);
    g.move_to(2, baseline);
    g.show_text(fitName(g, row.name, BAR_X - 4));
    g.select_font_face(FONT);
    var segs = segments(row.weights, barW);
    for (var j = 0; j < segs.length; j++) {
      setColor(g, v.rows[j] ? v.rows[j].color : COLORS.dim);
      g.rectangle(BAR_X + segs[j].x, y, segs[j].w, rh);
      g.fill();
    }
    for (var k = 0; k < segs.length; k++) {
      if (!v.rows[k]) continue;
      var full = segmentLabel(v.rows[k], row.weights, k);
      var text = textWidth(g, full) + 5 <= segs[k].w ? full : segs[k].w / barW >= MIN_LABEL_SHARE ? initial(v.rows[k]) : "";
      if (!text) continue;
      setColor(g, COLORS.letter);
      g.move_to(BAR_X + segs[k].x + 3, baseline);
      g.show_text(text);
    }
  }
  g.set_font_size(8);
  setColor(g, COLORS.dim);
  g.move_to(2, SIDES_H - 2);
  g.show_text("Playing now \u2193");
  g.move_to(PLAYS_NEXT_X, SIDES_H - 2);
  g.show_text("Plays next \u2192");
  g.set_font_size(9);
  var readout = v.readout && v.readout.text;
  setColor(g, readout && v.readout.accent ? COLORS.accent : readout ? COLORS.text : COLORS.dim);
  g.move_to(2, h - 3);
  g.show_text(readout ? String(v.readout.text) : footerText(v.rows, sel));
}

// ---------------------------------------------------------------------------
// MAX GLUE
// ---------------------------------------------------------------------------

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

function shown() {
  if (!drag) return view;
  var rows = view.rows.slice();
  rows[drag.row] = { name: rows[drag.row].name, color: rows[drag.row].color, isRest: rows[drag.row].isRest, weights: drag.current };
  return { rows: rows, readout: view.readout };
}

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, shown(), selected, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = { rows: v.rows || [], readout: v.readout || null };
  } catch (e) {
    post("chance_view: bad model (" + e.message + ")\n");
    return;
  }
  if (selected >= view.rows.length) selected = Math.max(0, view.rows.length - 1);
  mgraphics.redraw();
}

function mode(v) {
  dragMode = v ? 1 : 0;
}

function msg_int(v) {
  mode(v);
}

function getSelected() {
  return selected;
}

function rowAt(y) {
  var rh = rowHeight(view.rows.length);
  var r = Math.floor((y - TOP) / (rh + GAP));
  return r >= 0 && r < view.rows.length ? r : -1;
}

function onclick(x, y, but) {
  var r = rowAt(y);
  if (r < 0) return;
  selected = r;
  drag = null;
  var barW = mgraphics.size[0] - BAR_X;
  if (x >= BAR_X) {
    var ws = view.rows[r].weights;
    drag = { row: r, seg: segmentAt(segments(ws, barW), x - BAR_X), startX: x, start: ws.slice(), current: ws.slice() };
  }
  mgraphics.redraw();
}

function ondrag(x, y, but) {
  if (!drag) return;
  var barW = mgraphics.size[0] - BAR_X;
  var dx = x - drag.startX;
  drag.current = dragMode === 1 ? edgeDrag(drag.start, drag.seg, dx, barW) : sizeDrag(drag.start, drag.seg, dx);
  if (!but) {
    var changed = false;
    for (var i = 0; i < drag.current.length; i++) if (drag.current[i] !== drag.start[i]) changed = true;
    if (changed) {
      view.readout = null; // the next change clears a Copy / Paste result
      outlet(0, ["setrow", drag.row].concat(drag.current));
      view.rows[drag.row] = { name: view.rows[drag.row].name, color: view.rows[drag.row].color, isRest: view.rows[drag.row].isRest, weights: drag.current };
    }
    drag = null;
  }
  mgraphics.redraw();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    fitName: fitName,
    rowHeight: rowHeight,
    segments: segments,
    segmentAt: segmentAt,
    sizeDrag: sizeDrag,
    edgeDrag: edgeDrag,
    footerText: footerText,
    segmentLabel: segmentLabel,
    PLAYS_NEXT_X: PLAYS_NEXT_X,
    draw: draw,
    TOP: TOP,
    BAR_X: BAR_X
  };
}
