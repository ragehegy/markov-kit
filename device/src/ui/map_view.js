/*
 * map_view.js  --  the Map page's table, drawn in a [jsui] (Max 8, ES5) behind the name boxes
 * and the (invisible) note and Roll number boxes.
 * One row per note: colour, name field, note number and name, roll knob and number, type
 * (normal, Rest or Start) and a remove icon.
 *
 * Messages in:
 *   model <json>   { rows: [{ note, noteName, color, roll, rest, start }], canRemove, rowHeight }
 *   roll <i> <0..100>   one note's roll changed
 * Out (into markov.js):
 *   nexttype <i>     its type was clicked
 *   removenote <i>   its remove icon was clicked
 */

inlets = 1;
outlets = 1;

// Same numbers as MAP_COLUMNS in ui-layout.mjs (a test keeps them equal): [x, width].
var COLUMNS = { color: [0, 8], name: [12, 67], note: [82, 42], roll: [127, 42], type: [172, 30], remove: [205, 12] };
var HEADER = 10; // the column titles above the rows
var LINE_X = 223; // between the table and the Rolls knobs
var NOTE_NUMBER_WIDTH = 22; // then the note name
var DOT = 8;
var ICON = 6; // the remove icon's size
var FONT = "Arial";

var COLORS = {
  field: [0.161, 0.161, 0.161, 1],
  text: [0.824, 0.824, 0.824, 1],
  dim: [0.64, 0.64, 0.64, 1],
  dark: [0.1, 0.1, 0.1, 1],
  icon: [0.2, 0.2, 0.2, 1],
  blue: [0.286, 0.776, 0.867, 1],
  accent: [1, 0.612, 0.227, 1],
  track: [0.16, 0.16, 0.16, 1],
  dial: [0.286, 0.776, 0.867, 1],
  needle: [1, 1, 1, 1],
  line: [0.22, 0.22, 0.22, 1]
};

function setColor(g, c) {
  g.set_source_rgba(c[0], c[1], c[2], 1);
}

function box(g, color, x, y, w, h) {
  setColor(g, color);
  g.rectangle(x, y, w, h);
  g.fill();
}

function fieldHeight(rowHeight) {
  return Math.min(16, rowHeight - 2);
}

function label(g, color, x, middle, s) {
  setColor(g, color);
  g.move_to(x, middle + 3);
  g.show_text(s);
}

/** Text in the middle of a column (show_text starts at the left). */
function centred(g, color, column, middle, s, width) {
  label(g, color, column[0] + (column[1] - width) / 2, middle, s);
}

/** What the row is: Rest and Start stand out, normal does not. */
function typeOf(row) {
  if (row.rest && row.start) return { text: "Rest+", width: 22, fill: COLORS.blue, color: COLORS.dark };
  if (row.rest) return { text: "Rest", width: 18, fill: COLORS.blue, color: COLORS.dark };
  if (row.start) return { text: "Start", width: 20, fill: COLORS.accent, color: COLORS.dark };
  return { text: "Normal", width: 28, fill: COLORS.field, color: COLORS.dim };
}

function typeSwitch(g, row, middle, y, h) {
  var type = typeOf(row);
  box(g, type.fill, COLUMNS.type[0], y, COLUMNS.type[1], h);
  g.set_font_size(8);
  centred(g, type.color, COLUMNS.type, middle, type.text, type.width);
  g.set_font_size(9);
}

function canRemove(v, r) {
  return v.canRemove && !v.rows[r].rest;
}

/** The remove icon, brighter under the mouse; a row that can't go has none. */
function removeIcon(g, middle, hover) {
  var x = COLUMNS.remove[0] + (COLUMNS.remove[1] - ICON) / 2;
  var y = middle - ICON / 2;
  setColor(g, hover ? COLORS.needle : COLORS.icon);
  g.set_line_width(1.5);
  g.move_to(x, y);
  g.line_to(x + ICON, y + ICON);
  g.stroke();
  g.move_to(x + ICON, y);
  g.line_to(x, y + ICON);
  g.stroke();
}

var KNOB_MAX = 18;
var KNOB_FROM = Math.PI * 0.75; // bottom left, clockwise to bottom right
var KNOB_SWEEP = Math.PI * 1.5;

function arc(g, color, x, y, radius, from, to) {
  setColor(g, color);
  g.set_line_width(2);
  g.arc(x, y, radius, from, to);
  g.stroke();
}

/** The roll knob with its number (0 to 100) beside it. */
function knob(g, middle, rowHeight, percent) {
  var size = Math.min(KNOB_MAX, rowHeight - 1);
  var x = COLUMNS.roll[0] + size / 2;
  var radius = size / 2 - 1.5;
  var angle = KNOB_FROM + (KNOB_SWEEP * percent) / 100;
  arc(g, COLORS.track, x, middle, radius, KNOB_FROM, KNOB_FROM + KNOB_SWEEP);
  if (percent > 0) arc(g, COLORS.dial, x, middle, radius, KNOB_FROM, angle);
  setColor(g, COLORS.needle);
  g.set_line_width(1.5);
  g.move_to(x, middle);
  g.line_to(x + Math.cos(angle) * radius, middle + Math.sin(angle) * radius);
  g.stroke();
  label(g, COLORS.text, COLUMNS.roll[0] + KNOB_MAX + 4, middle, String(percent));
}

function drawRow(g, v, r) {
  var row = v.rows[r];
  var top = HEADER + r * v.rowHeight;
  var middle = top + v.rowHeight / 2;
  var h = fieldHeight(v.rowHeight);
  var y = top + Math.floor((v.rowHeight - h) / 2);
  box(g, row.color, COLUMNS.color[0], middle - DOT / 2, DOT, DOT);
  box(g, COLORS.field, COLUMNS.name[0], y, COLUMNS.name[1], h); // the name box is on it
  if (!row.rest) { // the rest plays no note and never rolls
    box(g, COLORS.field, COLUMNS.note[0], y, COLUMNS.note[1], h);
    label(g, row.dim ? COLORS.dim : COLORS.text, COLUMNS.note[0] + 3, middle, String(row.note));
    label(g, COLORS.dim, COLUMNS.note[0] + NOTE_NUMBER_WIDTH, middle, row.noteName);
    knob(g, middle, v.rowHeight, row.roll || 0);
  }
  typeSwitch(g, row, middle, y, h);
  if (canRemove(v, r)) removeIcon(g, middle, v.hover === r);
}

// No background: the device's own shows through, in any Live theme.
function draw(g, v, w, h) {
  g.select_font_face(FONT);
  g.set_font_size(9);
  for (var r = 0; r < v.rows.length; r++) drawRow(g, v, r);
  box(g, COLORS.line, LINE_X, 0, 1, h);
}

if (typeof mgraphics !== "undefined") {
  mgraphics.init();
  mgraphics.relative_coords = 0;
  mgraphics.autofill = 0;
}

var view = { rows: [], canRemove: false, rowHeight: 20, hover: -1 };

/** Pure: the view with one thing changed. */
function viewWith(name, value) {
  var next = { rows: view.rows, canRemove: view.canRemove, rowHeight: view.rowHeight, hover: view.hover };
  next[name] = value;
  return next;
}

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, view, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = { rows: v.rows || [], canRemove: !!v.canRemove, rowHeight: v.rowHeight || 20, hover: -1 };
  } catch (e) {
    post("map_view: bad model (" + e.message + ")\n");
    return;
  }
  mgraphics.redraw();
}

/** roll <i> <percent>: one knob moved. */
function roll(i, percent) {
  if (!view.rows[i]) return;
  var rows = view.rows.map(function (row, r) {
    if (r !== i) return row;
    return { note: row.note, noteName: row.noteName, dim: row.dim, color: row.color, roll: percent, rest: row.rest, start: row.start };
  });
  view = viewWith("rows", rows);
  mgraphics.redraw();
}

/** Is x over a column, counting part of the gap on each side? */
function over(column, x) {
  return x >= column[0] - 1 && x < column[0] + column[1] + 2;
}

function rowAt(y) {
  var r = Math.floor((y - HEADER) / view.rowHeight);
  return r >= 0 && r < view.rows.length ? r : -1;
}

function onclick(x, y) {
  var r = rowAt(y);
  if (r < 0) return;
  if (over(COLUMNS.type, x)) outlet(0, "nexttype", r);
  else if (over(COLUMNS.remove, x) && canRemove(view, r)) outlet(0, "removenote", r);
}

function setHover(r) {
  if (r === view.hover) return;
  view = viewWith("hover", r);
  mgraphics.redraw();
}

function onidle(x, y) {
  var r = rowAt(y);
  setHover(r >= 0 && over(COLUMNS.remove, x) && canRemove(view, r) ? r : -1);
}

function onidleout() {
  setHover(-1);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { draw: draw, view: function () { return view; }, COLUMNS: COLUMNS, HEADER: HEADER };
}
