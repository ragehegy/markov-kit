/*
 * markov_ui_builder.js  --  OPTIONAL one-shot patch scripting helper.
 *
 * Builds the repetitive, non-automatable UI that would be tedious to wire by
 * hand: the 8x8 matrix grid (flonum), the 8 state rows (name / note / rest),
 * row-sum readouts and pattern lane readouts. Every object gets the scripting
 * name markov.js looks up (cell_r_c, name_i, note_i, rest_i, sum_i, lane_i)
 * and, where it sends data, a [prepend ...] wired into the [js markov.js]
 * object whose Scripting Name must be "markov".
 *
 * Usage (in the Max editor, device unlocked):
 *   [message "build"] -> [js markov_ui_builder.js]     click once
 *   [message "clean"] -> same                          removes what it built
 * Then save the device. You can delete the builder afterwards; the objects it
 * created are ordinary patch objects.
 *
 * ES5 only (Max 8 classic js). Box attributes are set with setboxattr and
 * object attributes with setattr; both are wrapped in try/catch so a name
 * mismatch in your Max version only skips that cosmetic attribute.
 */

inlets = 1;
outlets = 0;

// Capture the js object once. Inside nested function calls `this` is not
// guaranteed to be the jsthis in every Max version, so never rely on it there.
var self = this;

var N = 8; // UI slots, must equal LIMITS.uiStates in markov.js
var ROW_H = 17;
var TOP = 16; // presentation y of first row (leaves room for headers)
var PREFIX = "mkvb_"; // varname prefix of helper objects ([prepend], headers)

// Presentation x positions (device view is 169 px tall; everything fits in 8 rows)
var X_STATES = 4; // name 62 | note 30 | rest 15
var X_MATRIX = 120; // 8 cols x 36
var X_SUMS = 412;
var X_LANES = 470;

// Patching-view origin for created objects (keep them out of your way)
var PX = 900;
var PY = 40;

function safe(fn) {
  try {
    fn();
  } catch (e) {
    post("builder: skipped attribute (" + e.message + ")\n");
  }
}

function place(obj, x, y, w, h) {
  safe(function () {
    obj.setboxattr("presentation", 1);
  });
  safe(function () {
    obj.setboxattr("presentation_rect", [x, y, w, h]);
  });
}

function make(name, x, y, cls, args) {
  var obj = self.patcher.newdefault.apply(self.patcher, [x, y, cls].concat(args || []));
  obj.varname = name;
  return obj;
}

function smallFont(obj) {
  safe(function () {
    obj.setattr("fontsize", 9);
  });
}

function target() {
  var js = self.patcher.getnamed("markov");
  if (!js) post("builder: no object with Scripting Name 'markov' found; data wires skipped\n");
  return js;
}

/** obj -> [prepend args...] -> markov inlet 0 */
function wire(obj, outletIndex, prependArgs, x, y, js) {
  if (!js) return;
  var p = make(PREFIX + prependArgs.join("_") + "_" + obj.varname, x, y, "prepend", prependArgs);
  self.patcher.connect(obj, outletIndex, p, 0);
  self.patcher.connect(p, 0, js, 0);
}

function header(name, text, x, w) {
  var c = make(PREFIX + name, PX, PY - 30, "comment");
  c.message("set", text);
  smallFont(c);
  place(c, x, 0, w, 15);
}

function buildMatrix(js) {
  for (var r = 0; r < N; r++) {
    for (var c = 0; c < N; c++) {
      var px = PX + 260 + c * 120;
      var py = PY + r * 60;
      var cell = make("cell_" + r + "_" + c, px, py, "flonum");
      safe(function () {
        cell.setattr("minimum", 0);
      });
      safe(function () {
        cell.setattr("numdecimalplaces", 2);
      });
      smallFont(cell);
      place(cell, X_MATRIX + c * 36, TOP + r * ROW_H, 35, 16);
      wire(cell, 0, ["cell", r, c], px, py + 24, js);
    }
    var sum = make("sum_" + r, PX + 1240, PY + r * 60, "comment");
    smallFont(sum);
    place(sum, X_SUMS, TOP + r * ROW_H, 56, 16);
  }
}

function buildStates(js) {
  for (var i = 0; i < N; i++) {
    var py = PY + i * 60;
    var name = make("name_" + i, PX, py, "textedit");
    safe(function () {
      name.setattr("lines", 1);
    });
    safe(function () {
      name.setattr("keymode", 1); // Enter sends
    });
    smallFont(name);
    place(name, X_STATES, TOP + i * ROW_H, 60, 16);
    wire(name, 0, ["statename", i], PX, py + 24, js);

    var note = make("note_" + i, PX + 90, py, "number");
    safe(function () {
      note.setattr("minimum", -1);
    });
    safe(function () {
      note.setattr("maximum", 127);
    });
    smallFont(note);
    place(note, X_STATES + 62, TOP + i * ROW_H, 30, 16);
    wire(note, 0, ["statenote", i], PX + 90, py + 24, js);

    var rest = make("rest_" + i, PX + 180, py, "toggle");
    place(rest, X_STATES + 94, TOP + i * ROW_H, 15, 15);
    wire(rest, 0, ["staterest", i], PX + 180, py + 24, js);

    var lane = make("lane_" + i, PX + 1320, py, "comment");
    smallFont(lane);
    safe(function () {
      lane.setattr("fontname", "Courier");
    });
    place(lane, X_LANES, TOP + i * ROW_H, 380, 16);
  }
}

function build() {
  clean();
  var js = target();
  header("h_states", "State      note  rest", X_STATES, 112);
  header("h_matrix", "Transition matrix (row = from, col = to)", X_MATRIX, 290);
  header("h_sums", "row sum", X_SUMS, 56);
  header("h_lanes", "Pattern (x hit, r hit+roll)", X_LANES, 380);
  buildStates(js);
  buildMatrix(js);
  if (js) js.message("refreshui");
  post("builder: done. Save the device (Cmd-S).\n");
}

function isOurs(obj) {
  var v = obj.varname || "";
  return (
    v.indexOf(PREFIX) === 0 ||
    /^cell_\d+_\d+$/.test(v) ||
    /^(name|note|rest|sum|lane)_\d+$/.test(v)
  );
}

function clean() {
  var doomed = [];
  var obj = self.patcher.firstobject;
  while (obj) {
    if (isOurs(obj)) doomed.push(obj);
    obj = obj.nextobject;
  }
  for (var i = 0; i < doomed.length; i++) self.patcher.remove(doomed[i]);
  post("builder: removed " + doomed.length + " objects\n");
}
