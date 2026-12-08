// v0.2.0 spike: answers the Live API questions in docs/build/V0_2_0_PLAN.md from the
// device's own JavaScript (Max 8.1.11 / Live 11.0.12). Not part of the device.
// It replaces markov.js inside a throwaway copy of the device (scripts/spike-device.mjs);
// On load, with a Drum Rack after it on its track (harness "spike" command), it reads the
// pads and watches for pad changes; without one (harness "golden" command) it writes into
// slot 1 of its own track and undoes once. Findings go to OUT as JSON.
autowatch = 0;
inlets = 1;
outlets = 1;

var OUT = "/private/tmp/seedrunner-spike.json";
var R = { steps: [] };
var trackPath = "";
var clipPath = "";

function log(name, value) { R.steps.push({ step: name, value: value }); }
function attempt(name, fn) {
  try { var v = fn(); log(name, v === undefined ? "ok" : v); return v; }
  catch (e) { log(name, "ERROR: " + e.message); return null; }
}
function save() {
  try {
    var f = new File(OUT, "write", "TEXT");
    f.eof = 0;
    f.writestring(JSON.stringify(R));
    f.close();
  } catch (e) { post("spike: write failed " + e.message + "\n"); }
}
function api(path) { return new LiveAPI(path); }
function notesNow() {
  var raw = api(clipPath).call("get_notes_extended", 0, 128, 0, 16);
  var text = typeof raw === "string" ? raw : String(raw);
  var parsed = JSON.parse(text);
  var list = parsed.notes || [];
  var out = [];
  for (var i = 0; i < list.length; i++) out.push([list[i].pitch, list[i].start_time, list[i].note_id]);
  return out;
}
function loopNow() {
  var c = api(clipPath);
  return { length: Number(c.get("length")), loop_end: Number(c.get("loop_end")), end_marker: Number(c.get("end_marker")), start_marker: Number(c.get("start_marker")), loop_start: Number(c.get("loop_start")) };
}
function later(fn, ms) { var t = new Task(fn, this); t.schedule(ms); }

function loaded() {
  var rack = ownDrumRack();
  if (rack) { R.mode = "drum rack"; later(function () { drumSpike(rack); }, 100); }
  else { R.mode = "clip"; later(tick1, 100); }
}

function ownDrumRack() {
  var tp = "this_device canonical_parent";
  var n = api(tp).getcount("devices");
  for (var d = 0; d < n; d++) {
    var dp = api(tp + " devices " + d);
    if (Number(dp.get("can_have_drum_pads")) === 1) return dp.unquotedpath;
  }
  return null;
}

function filledPads(rackPath) {
  var pads = [];
  for (var p = 0; p < 128; p++) {
    var pad = api(rackPath + " drum_pads " + p);
    if (pad.getcount("chains") > 0) pads.push([Number(pad.get("note")), String(pad.get("name")), p]);
  }
  return pads;
}

var watchers = [];
function watch(label, path, property) {
  var o = new LiveAPI(function (args) {
    var a = arrayfromargs(arguments);
    log("event " + label, { ms: new Date().getTime() - R.t0, args: String(a[0]).slice(0, 120) });
    save();
  }, path);
  o.property = property;
  watchers.push(o);
}

function drumSpike(rack) {
  R.t0 = new Date().getTime();
  log("rack", rack);
  log("rack name", String(api(rack).get("name")));
  var pads = attempt("filled pads", function () { return filledPads(rack); }) || [];
  log("pad scan ms", new Date().getTime() - R.t0);
  attempt("watch rack chains", function () { watch("rack chains", rack, "chains"); });
  for (var i = 0; i < pads.length && i < 3; i++) {
    (function (pad) {
      attempt("watch pad " + pad[0] + " chains", function () { watch("pad " + pad[0] + " chains", rack + " drum_pads " + pad[2], "chains"); });
      attempt("watch pad " + pad[0] + " name", function () { watch("pad " + pad[0] + " name", rack + " drum_pads " + pad[2], "name"); });
    })(pads[i]);
  }
  idSpike(rack);
  save();
  later(function () { attempt("filled pads at end", function () { return filledPads(rack); }); log("done", true); save(); }, 5000);
}
// By id (what markov.js uses since the PR 6 review): drum_pads ids, "id N" paths, and
// whether Live calls an observer back while it is set up or later.
function idSpike(rack) {
  var rackId = attempt("rack id", function () { return Number(api(rack).id); });
  var ids = attempt("drum_pads by id", function () {
    var raw = api("id " + rackId).get("drum_pads");
    var out = [];
    for (var i = 0; i + 1 < raw.length; i += 2) if (raw[i] === "id") out.push(Number(raw[i + 1]));
    return out;
  }) || [];
  log("drum_pads count", ids.length);
  var firstFilled = 0;
  for (var k = 0; k < ids.length && !firstFilled; k++) if (api("id " + ids[k]).getcount("chains") > 0) firstFilled = ids[k];
  attempt("first filled pad by id", function () { var pd = api("id " + firstFilled); return [firstFilled, Number(pd.get("note")), String(pd.get("name"))]; });
  timedWatch("id rack chains", "id " + rackId, "chains");
  if (firstFilled) timedWatch("id pad name", "id " + firstFilled, "name");
}

function timedWatch(label, path, property) {
  var settingUp = true;
  var o = new LiveAPI(function () {
    var a = arrayfromargs(arguments);
    log("event " + label, { during_setup: settingUp, ms: new Date().getTime() - R.t0, args: String(a[0]).slice(0, 80) });
    save();
  }, path);
  o.property = property;
  settingUp = false;
  watchers.push(o);
  log("watching " + label, String(o.property));
}
function bang() {}
var THEME_NAMES = ["surface_bg", "surface_frame", "control_bg", "control_fg", "control_fg_on", "control_fg_off", "control_selection", "control_text_bg", "control_zombie", "lcd_bg", "lcd_frame", "lcd_control_fg", "lcd_control_fg_alt", "lcd_control_fg_zombie", "selection", "value_arc", "value_bar", "contrast_frame", "led_bg", "meter_bg", "accent", "bogus_name"];
function themecolor() { var a = arrayfromargs(arguments); log("theme " + a[0], a.slice(1)); save(); }
function themechanged() { log("theme changed", true); save(); }
function anything() { log("message " + messagename, arrayfromargs(arguments)); save(); }
function askTheme() {
  var lc = this.patcher.getnamed("theme_colors");
  log("live.colors found", !!lc);
  if (lc) for (var i = 0; i < THEME_NAMES.length; i++) lc.message(THEME_NAMES[i]);
}

// 1. an existing clip with "someone's" notes (kick, snare and a synth note)
function tick1() {
  attempt("ask theme", function () { askTheme(); });
  var started = new Date().getTime();
  var dev = api("this_device");
  trackPath = attempt("track path", function () { return api("this_device canonical_parent").unquotedpath; });
  attempt("live version", function () { var a = api("live_app"); return a.call("get_major_version") + "." + a.call("get_minor_version") + "." + a.call("get_bugfix_version"); });
  attempt("song has begin_undo_step", function () { return String(api("live_set").info).indexOf("begin_undo_step") >= 0; });
  attempt("push banks", function () {
    var d = api("this_device"), n = Number(d.call("get_bank_count")), out = [];
    for (var b = 0; b < n; b++) out.push([String(d.call("get_bank_name", b)), String(d.call("get_bank_parameters", b))]);
    return { count: n, banks: out };
  });
  attempt("highlighted_clip_slot", function () { return api("live_set view highlighted_clip_slot").unquotedpath; });
  attempt("create_clip 4 beats", function () { api(trackPath + " clip_slots 0").call("create_clip", 4); });
  clipPath = trackPath + " clip_slots 0 clip";
  attempt("type of this_device canonical_parent", function () { return String(api("this_device canonical_parent").type); });
  attempt("type of this_device", function () { return String(api("this_device").type); });
  attempt("watch selected_scene and selected_track", function () {
    var a1 = new LiveAPI(function () { log("event selected_scene", String(arrayfromargs(arguments)).slice(0, 60)); save(); }, "live_set view");
    a1.property = "selected_scene";
    var a2 = new LiveAPI(function () { log("event selected_track", String(arrayfromargs(arguments)).slice(0, 60)); save(); }, "live_set view");
    a2.property = "selected_track";
    watchers.push(a1, a2);
    return "ok";
  });
  attempt("watch live_set view highlighted_clip_slot", function () {
    var o = new LiveAPI(function (args) { log("event highlighted_clip_slot", String(arrayfromargs(arguments)).slice(0, 80)); save(); }, "live_set view");
    o.property = "highlighted_clip_slot";
    watchers.push(o);
    return String(o.property);
  });
  attempt("select slot 1 by id, then read highlighted", function () {
    var slot1 = api(trackPath + " clip_slots 1");
    api("live_set view").set("highlighted_clip_slot", "id", Number(slot1.id));
    return [Number(slot1.id), Number(api("live_set view highlighted_clip_slot").id), api("live_set view highlighted_clip_slot").unquotedpath];
  });
  attempt("select slot 2 (observer should fire)", function () {
    api("live_set view").set("highlighted_clip_slot", "id", Number(api(trackPath + " clip_slots 2").id));
    return Number(api("live_set view highlighted_clip_slot").id);
  });
  attempt("clip id after create", function () { return Number(api(clipPath).id); });
  attempt("clip id of empty slot 2", function () { return Number(api(trackPath + " clip_slots 2 clip").id); });
  attempt("shrink a 4-beat clip to 2 (loop_end, then end_marker)", function () {
    api(trackPath + " clip_slots 3").call("create_clip", 4);
    var c = api(trackPath + " clip_slots 3 clip");
    c.set("loop_end", 2);
    c.set("end_marker", 2);
    var r = { loop_end: Number(c.get("loop_end")), end_marker: Number(c.get("end_marker")), length: Number(c.get("length")) };
    api(trackPath + " clip_slots 3").call("delete_clip");
    return r;
  });
  attempt("add_new_notes (JS object)", function () {
    api(clipPath).call("add_new_notes", { notes: [
      { pitch: 36, start_time: 0, duration: 0.25, velocity: 100 },
      { pitch: 38, start_time: 1, duration: 0.25, velocity: 100 },
      { pitch: 60, start_time: 2, duration: 0.5, velocity: 90 } ] });
  });
  attempt("get_notes_extended raw type", function () { return typeof api(clipPath).call("get_notes_extended", 0, 128, 0, 16); });
  attempt("notes after setup", notesNow);
  attempt("loop after setup", loopNow);
  log("tick1 ms", new Date().getTime() - started);
  save();
  later(tick2, 300);
}

// 2. one "Write": replace drum pitches 36/38 only and lengthen the clip to 8 beats
function tick2() {
  var started = new Date().getTime();
  var ids = attempt("ids on drum pitches", function () {
    var n = notesNow(), out = [];
    for (var i = 0; i < n.length; i++) if (n[i][0] === 36 || n[i][0] === 38) out.push(n[i][2]);
    return out;
  }) || [];
  attempt("remove_notes_by_id", function () { var c = api(clipPath); c.call.apply(c, ["remove_notes_by_id"].concat(ids)); });
  attempt("lengthen: loop_end/end_marker 8", function () { var c = api(clipPath); c.set("loop_end", 8); c.set("end_marker", 8); });
  attempt("add pattern notes", function () {
    api(clipPath).call("add_new_notes", { notes: [
      { pitch: 36, start_time: 0.5, duration: 0.25, velocity: 110 },
      { pitch: 38, start_time: 1.5, duration: 0.25, velocity: 80 },
      { pitch: 36, start_time: 6, duration: 0.25, velocity: 64 } ] });
  });
  attempt("clip name", function () { api(clipPath).set("name", "Runner 1234"); return String(api(clipPath).get("name")); });
  attempt("notes after write", notesNow);
  attempt("loop after write", loopNow);
  log("write ms", new Date().getTime() - started);
  save();
  later(tick3, 300);
}

// 3. one undo: does it take back the whole Write (notes, length, name) and only that?
function tick3() {
  attempt("can_undo", function () { return Number(api("live_set").get("can_undo")); });
  attempt("undo", function () { api("live_set").call("undo"); });
  save();
  later(tick4, 300);
}

function tick4() {
  attempt("clip still there", function () { return Number(api(trackPath + " clip_slots 0").get("has_clip")); });
  attempt("notes after undo", notesNow);
  attempt("loop after undo", loopNow);
  attempt("name after undo", function () { return String(api(clipPath).get("name")); });
  drumRacks();
  log("done", true);
  save();
}

// 4. Drum Racks anywhere in the Set (read only): pad notes and names, and an observer
function drumRacks() {
  var started = new Date().getTime();
  var racks = [];
  var set = api("live_set");
  var tracks = set.getcount("tracks");
  for (var t = 0; t < tracks && racks.length < 2; t++) {
    var tp = "live_set tracks " + t;
    var devs = api(tp).getcount("devices");
    for (var d = 0; d < devs; d++) {
      var dp = tp + " devices " + d;
      if (Number(api(dp).get("can_have_drum_pads")) !== 1) continue;
      var pads = [];
      for (var p = 0; p < 128; p++) {
        var pad = api(dp + " drum_pads " + p);
        if (pad.getcount("chains") > 0) pads.push([Number(pad.get("note")), String(pad.get("name"))]);
      }
      racks.push({ path: dp, name: String(api(dp).get("name")), pads: pads });
      attempt("observe drum_pads on " + dp, function () { var o = new LiveAPI(function () {}, dp); o.property = "drum_pads"; return o.property; });
      attempt("observe chains on " + dp, function () { var o = new LiveAPI(function () {}, dp); o.property = "chains"; return o.property; });
    }
  }
  log("drum racks", racks);
  log("drum rack scan ms", new Date().getTime() - started);
}
