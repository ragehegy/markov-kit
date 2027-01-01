/*
 * map_view.js  --  the Map page's table, drawn in a [jsui] (Max 8, ES5) behind the note
 * boxes, the selected row's name box and the (invisible) Roll number boxes.
 * One row per note: colour, name, note name, roll knob and number, Rest dot, Start dot.
 *
 * Messages in:
 *   model <json>   { rows: [{ name, noteName, color, roll, rest, start }], selected, rowHeight }
 *   roll <i> <0..100>   one note's roll changed
 * Out (into markov.js):
 *   selectnote <i>       a row was clicked
 *   staterest <i> <0|1>  its Rest dot was clicked
 *   startslot <i>        its Start dot was clicked
 */

inlets = 1;
outlets = 1;

// Same numbers as MAP_COLUMNS in ui-layout.mjs (a test keeps them equal): [x, width].
var COLUMNS = { color: [0, 8], name: [12, 65], note: [81, 42], roll: [127, 42], rest: [173, 20], start: [197, 20] };
var HEADER = 10; // the column titles above the rows
var ROWS_RIGHT = 217;
var LINE_X = 223; // between the table and the Rolls knobs
var NOTE_NUMBER_WIDTH = 22; // the number box covers this part of the note field
var DOT = 8;
var FONT = "Arial";

var COLORS = {
  field: [0.161, 0.161, 0.161, 1],
  text: [0.824, 0.824, 0.824, 1],
  dim: [0.64, 0.64, 0.64, 1],
  selected: [0.459, 0.459, 0.459, 1],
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

function dot(g, column, middle, on) {
  var x = column[0] + (column[1] - DOT) / 2;
  var y = middle - DOT / 2;
  if (on) {
    setColor(g, COLORS.accent);
    g.ellipse(x, y, DOT, DOT);
    g.fill();
    return;
  }
  setColor(g, COLORS.dim);
  g.set_line_width(1);
  g.ellipse(x + 0.5, y + 0.5, DOT - 1, DOT - 1);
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
  var isSelected = r === v.selected;
  if (isSelected) box(g, COLORS.selected, 0, top, ROWS_RIGHT, v.rowHeight);
  box(g, row.color, COLUMNS.color[0], middle - DOT / 2, DOT, DOT);
  box(g, COLORS.field, COLUMNS.name[0], y, COLUMNS.name[1], h);
  if (!isSelected) label(g, COLORS.text, COLUMNS.name[0] + 3, middle, row.name); // else its name box is there
  box(g, COLORS.field, COLUMNS.note[0], y, COLUMNS.note[1], h);
  label(g, COLORS.dim, COLUMNS.note[0] + NOTE_NUMBER_WIDTH, middle, row.noteName);
  if (!row.rest) knob(g, middle, v.rowHeight, row.roll || 0); // the rest never rolls
  dot(g, COLUMNS.rest, middle, row.rest);
  dot(g, COLUMNS.start, middle, row.start);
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

var view = { rows: [], selected: -1, rowHeight: 20 };

function paint() {
  var size = mgraphics.size;
  draw(mgraphics, view, size[0], size[1]);
}

function model(json) {
  try {
    var v = JSON.parse(arrayfromargs(arguments).join(" "));
    view = { rows: v.rows || [], selected: v.selected === undefined ? -1 : v.selected, rowHeight: v.rowHeight || 20 };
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
    return { name: row.name, noteName: row.noteName, color: row.color, roll: percent, rest: row.rest, start: row.start };
  });
  view = { rows: rows, selected: view.selected, rowHeight: view.rowHeight };
  mgraphics.redraw();
}

/** Is x over a column, counting half the gap on each side? */
function over(column, x) {
  return x >= column[0] - 2 && x < column[0] + column[1] + 2;
}

function onclick(x, y) {
  var r = Math.floor((y - HEADER) / view.rowHeight);
  if (r < 0 || r >= view.rows.length || x < 0 || x >= ROWS_RIGHT + 2) return;
  var wasRest = view.rows[r].rest; // the first message below can change the view
  outlet(0, "selectnote", r);
  if (over(COLUMNS.rest, x)) outlet(0, "staterest", r, wasRest ? 0 : 1);
  else if (over(COLUMNS.start, x)) outlet(0, "startslot", r);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { draw: draw, view: function () { return view; }, COLUMNS: COLUMNS, HEADER: HEADER };
}
