/*
 * markov_layout.js  --  one-shot Presentation layout + checklist for the device.
 *
 * Finds every hand-made control from Step 6 (6.1, 6.3-6.6), adds it to the
 * Presentation view at the rectangle from docs/build/LAYOUT.md, creates the
 * small labels and section headers, and prints a checklist to the Max Console.
 * The objects made by markov_ui_builder.js are left alone (already placed).
 *
 * Usage (device unlocked):
 *   [message "check"]  -> [js markov_layout.js]   only prints the checklist
 *   [message "layout"] -> same                    places everything + checklist
 *   [message "tidy"]   -> same                    removes wiring objects
 *                                                 (prepend, t, route, ...) from
 *                                                 Presentation
 *   [message "clean"]  -> same                    deletes the labels/headers/
 *                                                 panels this script made
 *
 * How controls are found:
 *   live.* objects by their Long Name (Inspector "Long Name"), e.g. "Roll 3".
 *   status / start_name / rules_menu by Scripting Name.
 *   The step number box and the rule textedit by Scripting Name "step_num" and
 *   "rule_entry"; if those are not set, the script picks the only plain
 *   [number] / [textedit] that the builder did not make, and names it.
 *
 * ES5 only (Max 8 classic js).
 */

inlets = 1;
outlets = 0;

var self = this;

var PREFIX = "mkvl_"; // varname prefix of objects this script creates
var BUILDER_NAME = /^(cell_\d+_\d+|(name|note|rest|sum|lane)_\d+|mkvb_.*)$/;

// [key, group, x, y, w, h]. key = Long Name (live.*) or Scripting Name.
var CONTROLS = [
  ["status", "Status strip", 4, 153, 300, 15],
  ["step_num", "Status strip", 340, 153, 40, 15],

  ["Steps", "Core", 860, 30, 44, 15],
  ["Seed", "Core", 908, 30, 92, 15],
  ["New Seed", "Core", 860, 50, 15, 15],
  ["Regenerate", "Core", 944, 50, 15, 15],
  ["Seeded", "Core", 860, 70, 15, 15],
  ["Auto Regen", "Core", 944, 70, 15, 15],
  ["States", "Core", 860, 104, 44, 15],
  ["Start", "Core", 908, 104, 30, 15],
  ["start_name", "Core", 940, 104, 64, 15],
  ["Rate", "Core", 860, 126, 60, 15],
  ["Velocity", "Core", 924, 126, 40, 15],
  ["Normalize", "Core", 860, 148, 15, 15],
  ["Reset", "Core", 944, 148, 15, 15],

  ["Density", "Macros", 1010, 16, 44, 48],
  ["Stickiness", "Macros", 1010, 66, 44, 48],
  ["Gate", "Macros", 1010, 116, 44, 48],

  ["Roll 1", "Rolls", 1140, 16, 44, 48],
  ["Roll 2", "Rolls", 1186, 16, 44, 48],
  ["Roll 3", "Rolls", 1232, 16, 44, 48],
  ["Roll 4", "Rolls", 1278, 16, 44, 48],
  ["Roll 5", "Rolls", 1140, 66, 44, 48],
  ["Roll 6", "Rolls", 1186, 66, 44, 48],
  ["Roll 7", "Rolls", 1232, 66, 44, 48],
  ["Roll 8", "Rolls", 1278, 66, 44, 48],
  ["Roll Offset", "Rolls", 1140, 116, 44, 48],
  ["Roll Velocity", "Rolls", 1186, 116, 44, 48],
  ["Roll Count", "Rolls", 1232, 134, 40, 15],

  ["rule_entry", "Step weights", 1340, 16, 256, 32],
  ["rules_menu", "Step weights", 1340, 54, 256, 18],
  ["Remove Rule", "Step weights", 1340, 78, 15, 15],
  ["Clear Rules", "Step weights", 1440, 78, 15, 15]
];

// [text, x, y, w, h]  small labels for objects that don't show their own name
var LABELS = [
  ["step", 310, 153, 30, 14],
  ["Steps", 860, 16, 44, 14],
  ["Seed", 908, 16, 60, 14],
  ["New Seed", 877, 50, 64, 14],
  ["Regen", 961, 50, 44, 14],
  ["Seeded", 877, 70, 64, 14],
  ["Auto", 961, 70, 44, 14],
  ["States", 860, 90, 44, 14],
  ["Start", 908, 90, 30, 14],
  ["Vel", 966, 126, 30, 14],
  ["Normalize", 877, 148, 60, 14],
  ["Reset", 961, 148, 44, 14],
  ["Count", 1232, 118, 40, 14],
  ["Remove", 1357, 78, 50, 14],
  ["Clear", 1457, 78, 50, 14],
  ["CORE", 860, 0, 60, 14],
  ["MACROS", 1010, 0, 60, 14],
  ["ROLLS", 1140, 0, 60, 14],
  ["STEP WEIGHTS", 1340, 0, 100, 14]
];

// live.dial Long Names whose range is 0..1: show the value as a plain number
// (Unit Style "Percent" expects 0..100 and would show 1.00 % for full).
var FLOAT_STYLE = ["Roll 1", "Roll 2", "Roll 3", "Roll 4", "Roll 5", "Roll 6", "Roll 7", "Roll 8", "Roll Offset", "Roll Velocity"];
var UNITSTYLE_FLOAT = 1; // live.* _parameter_unitstyle enum: 0 Int, 1 Float, ... 5 Percent

// [x, y, w, h] background panels (behind Rolls and Step weights)
var PANELS = [
  [1136, 0, 190, 169],
  [1336, 0, 264, 169]
];

// classes that are pure wiring and never belong in Presentation
var WIRING = /^(prepend|t|trigger|route|deferlow|defer|i|int|f|float|pack|unpack|pipe|message|js|pattr|metro|transport|makenote|midiformat|midiin|midiout|live\.thisdevice|print|s|r|send|receive|gate|sel|select)$/;

// ---- helpers ----------------------------------------------------------------

function safe(fn) {
  try {
    return fn();
  } catch (e) {
    post("layout: skipped (" + e.message + ")\n");
    return undefined;
  }
}

function allObjects() {
  var list = [];
  var obj = self.patcher.firstobject;
  while (obj) {
    list.push(obj);
    obj = obj.nextobject;
  }
  return list;
}

function isLive(obj) {
  return String(obj.maxclass).indexOf("live.") === 0;
}

function longName(obj) {
  var v = safe(function () {
    return obj.getattr("_parameter_longname");
  });
  if (v === undefined || v === null) return "";
  return String(v instanceof Array ? v.join(" ") : v);
}

function isBuilderObject(obj) {
  return BUILDER_NAME.test(obj.varname || "");
}

/** The only object of `cls` the builder did not make, or null (0 or 2+). */
function soleCandidate(objects, cls) {
  var found = objects.filter(function (o) {
    return o.maxclass === cls && !isBuilderObject(o) && (o.varname || "").indexOf(PREFIX) !== 0;
  });
  return found.length === 1 ? found[0] : null;
}

/** Map of key -> object for every control in CONTROLS that exists. */
function findControls(objects) {
  var found = {};
  objects.forEach(function (o) {
    if (isLive(o)) {
      var ln = longName(o);
      if (ln) found[ln] = o;
      if (o.varname && !found[o.varname]) found[o.varname] = o;
    } else if (o.varname) {
      found[o.varname] = o;
    }
  });
  var fallbacks = [
    ["step_num", "number"],
    ["rule_entry", "textedit"]
  ];
  fallbacks.forEach(function (f) {
    if (found[f[0]]) return;
    var o = soleCandidate(objects, f[1]);
    if (o) {
      o.varname = f[0];
      found[f[0]] = o;
      post("layout: named the only [" + f[1] + "] '" + f[0] + "'\n");
    }
  });
  return found;
}

function present(obj, rect) {
  safe(function () {
    obj.setboxattr("presentation", 1);
  });
  safe(function () {
    obj.setboxattr("presentation_rect", rect);
  });
}

function makeComment(name, text, rect, size) {
  var c = self.patcher.newdefault(20, 700 + rect[1], "comment");
  c.varname = name;
  c.message("set", text);
  safe(function () {
    c.setattr("fontsize", size);
  });
  present(c, rect);
  return c;
}

function makePanel(name, rect) {
  var p = self.patcher.newdefault(20, 900 + rect[0] / 10, "panel");
  p.varname = name;
  safe(function () {
    p.setattr("bgcolor", [0.2, 0.2, 0.2, 0.35]);
  });
  safe(function () {
    p.setboxattr("background", 1); // stays behind controls
  });
  safe(function () {
    p.setboxattr("ignoreclick", 1);
  });
  present(p, rect);
  return p;
}

// ---- checklist --------------------------------------------------------------

function report(found) {
  var groups = [];
  var byGroup = {};
  CONTROLS.forEach(function (c) {
    if (!byGroup[c[1]]) {
      byGroup[c[1]] = [];
      groups.push(c[1]);
    }
    byGroup[c[1]].push(c[0]);
  });
  var total = 0;
  var missing = [];
  post("---- markov layout checklist ----\n");
  groups.forEach(function (g) {
    var names = byGroup[g];
    var ok = names.filter(function (n) {
      return !!found[n];
    });
    total += ok.length;
    post(g + ": " + ok.length + "/" + names.length + "\n");
    names.forEach(function (n) {
      if (!found[n]) {
        missing.push(n);
        post("   MISSING  " + n + "\n");
      }
    });
  });
  post("total: " + total + "/" + CONTROLS.length + " controls\n");
  if (missing.length)
    post("Missing ones: check the Long Name (live.*) or Scripting Name in the Inspector.\n");
  return missing;
}

// ---- messages -----------------------------------------------------------------

function check() {
  report(findControls(allObjects()));
}

function layout() {
  clean();
  var found = findControls(allObjects());
  CONTROLS.forEach(function (c) {
    if (found[c[0]]) present(found[c[0]], c.slice(2));
  });
  FLOAT_STYLE.forEach(function (name) {
    if (!found[name]) return;
    safe(function () {
      found[name].setattr("_parameter_unitstyle", UNITSTYLE_FLOAT);
    });
  });
  PANELS.forEach(function (r, i) {
    makePanel(PREFIX + "panel_" + i, r);
  });
  LABELS.forEach(function (l, i) {
    var bold = l[0] === l[0].toUpperCase() && l[0].length > 3;
    makeComment(PREFIX + "label_" + i, l[0], l.slice(1), bold ? 10 : 9);
  });
  report(found);
  post("layout: done. Cmd-Opt-E to check, then save (Cmd-S).\n");
}

function tidy() {
  var n = 0;
  allObjects().forEach(function (o) {
    if (!WIRING.test(String(o.maxclass))) return;
    var inPres = safe(function () {
      return o.getboxattr("presentation");
    });
    if (inPres && Number(inPres) !== 0) {
      safe(function () {
        o.setboxattr("presentation", 0);
      });
      n++;
      post("tidy: removed [" + o.maxclass + "] from Presentation\n");
    }
  });
  post("tidy: " + n + " wiring objects removed from Presentation\n");
}

function clean() {
  var doomed = allObjects().filter(function (o) {
    return (o.varname || "").indexOf(PREFIX) === 0;
  });
  doomed.forEach(function (o) {
    self.patcher.remove(o);
  });
  post("layout: removed " + doomed.length + " labels/panels\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { CONTROLS: CONTROLS, LABELS: LABELS };
}
