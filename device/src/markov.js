/*
 * markov.js  --  Seed Runner engine for a Max for Live MIDI Effect.
 * Target: Ableton Live 11 Suite (bundled Max 8.x, classic [js] object).
 *
 * LANGUAGE NOTE: Max 8's [js] runs an old SpiderMonkey (ES5-era). This file
 * therefore uses only ES5: `var`, `function`, no arrow functions, no
 * template strings, no let/const, no Array.prototype.fill, no Object.assign.
 * Math.imul is polyfilled. Do not "modernize" it unless you move to [v8]
 * (Max 9 / Live 12 only).
 *
 * Ported 1:1 from the web prototype (src/engine/*.ts):
 *   prng.ts     -> mulberry32
 *   matrix.ts   -> normalizeRow, addState, removeState, applyStickiness,
 *                  applyDensity, effectiveMatrix
 *   sampler.ts  -> sampleIndex, generate (step 0 = start state)
 * New layers (sit ON TOP of the engine, never mutate the base matrix):
 *   - step-weight rules: bias the draw for step t, read-only on the matrix
 *   - roll pass: grace notes computed from the finished sequence, read-only
 *
 * Layer order for one draw at step t from state i:
 *   base[i] -> stickiness -> density   (effective matrix, computed once)
 *           -> x rule multipliers(t)   (per-step copy, then renormalized)
 *           -> CDF walk with one PRNG draw
 *
 * Inlets
 *   0  all control messages (see "MESSAGE HANDLERS" below)
 *   1  persistence restore: connect [pattr] left outlet here
 * Outlets
 *   0  main hits        list: pitch velocity duration_ms      -> [makenote]
 *   1  grace (roll) hits list: pitch velocity duration_ms delay_ms -> [unpack]->[pipe]
 *   2  display          "step <i>", "refresh", "seedui <n>"
 *   3  clock control    "interval <nv>", "quantize <nv>"     -> [metro]
 *   4  persistence      flat list                             -> [pattr]
 */

inlets = 2;
outlets = 5;
autowatch = 1; // reload when the file is saved (handy while developing)

// Capture the js object once. Inside nested function calls `this` is not
// guaranteed to be the jsthis in every Max version, so never rely on it there.
var self = this;

var VERSION = "0.2.1";

var OUT_NOTE = 0;
var OUT_GRACE = 1;
var OUT_DISPLAY = 2;
var OUT_CLOCK = 3;
var OUT_STORE = 4;

// ---------------------------------------------------------------------------
// CONSTANTS
// ---------------------------------------------------------------------------

var LIMITS = {
  minStates: 2,
  maxStates: 16, // engine limit (same as web prototype)
  uiStates: 8, // UI slots built in the patch; engine still supports 16
  minSteps: 1,
  maxSteps: 512,
  maxSeed: 16777215, // 2^24-1: largest int a Live (float32) parameter holds exactly
  maxRules: 32,
  maxMultiplier: 16,
  maxRollCount: 4
};

var MACRO_OCTAVES = 3; // macro at +-1 scales a weight by 2^+-3 = 8x (prototype)
var ROLL_SEED_SALT = 0x9e3779b9; // roll layer gets its own PRNG stream
var SERIAL_VERSION = 1;
var DEFAULT_TEMPO = 120;
var DIVISIONS = { 4: "4n", 8: "8n", 16: "16n", 32: "32n" };

var DEFAULT_NAMES = ["Kick", "Snare", "Hats", "Perc", "Rest", "Tom", "Ride", "Clap"];
// GM / Drum Rack default pads. -1 = no note (rest).
var DEFAULT_NOTES = [36, 38, 42, 37, -1, 45, 51, 39];
var DEFAULT_NOTE_FALLBACK = 36;

var DEFAULT_MATRIX = [
  [0.05, 0.2, 0.25, 0.2, 0.3],
  [0.25, 0.05, 0.3, 0.15, 0.25],
  [0.1, 0.15, 0.35, 0.15, 0.25],
  [0.2, 0.2, 0.2, 0.2, 0.2],
  [0.3, 0.25, 0.15, 0.15, 0.15]
];

// ---------------------------------------------------------------------------
// SMALL PURE HELPERS (no mutation of inputs anywhere in this section)
// ---------------------------------------------------------------------------

/** Shallow copy of `obj` with `changes` applied. Replaces Object.assign. */
function withChanges(obj, changes) {
  var out = {};
  var k;
  for (k in obj) if (obj.hasOwnProperty(k)) out[k] = obj[k];
  for (k in changes) if (changes.hasOwnProperty(k)) out[k] = changes[k];
  return out;
}

function filled(n, v) {
  var a = [];
  for (var i = 0; i < n; i++) a.push(v);
  return a;
}

/** Copy of `arr` with index i replaced by v. */
function replaceAt(arr, i, v) {
  var out = arr.slice();
  out[i] = v;
  return out;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function toNum(v, fallback) {
  var n = typeof v === "number" ? v : parseFloat(v);
  return isFinite(n) ? n : fallback;
}

function toInt(v, fallback) {
  return Math.round(toNum(v, fallback));
}

/** State names key the rules, so keep them one Max atom: no spaces/commas. */
var MAX_NAME_LENGTH = 10; // note names fit the Map page (pad names like "ClosedHat" too)

function sanitizeName(raw) {
  var s = String(raw === undefined ? "" : raw).replace(/[\s,;]+/g, "_");
  return s.length ? s : "State";
}

// ---------------------------------------------------------------------------
// PRNG: mulberry32, exact port of src/engine/prng.ts
// ---------------------------------------------------------------------------

/** MDN polyfill. Max 8's engine predates Math.imul. */
function imulPolyfill(a, b) {
  var ah = (a >>> 16) & 0xffff;
  var al = a & 0xffff;
  var bh = (b >>> 16) & 0xffff;
  var bl = b & 0xffff;
  return (al * bl + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
}
var imul = typeof Math.imul === "function" ? Math.imul : imulPolyfill;

/** Returns a function yielding floats in [0, 1). Seed coerced to uint32. */
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    var t = a;
    t = imul(t ^ (t >>> 15), t | 1);
    t ^= t + imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// MATRIX: port of src/engine/matrix.ts (every function returns new arrays)
// ---------------------------------------------------------------------------

function rowSum(row) {
  var s = 0;
  for (var j = 0; j < row.length; j++) s += row[j];
  return s;
}

/** Scale row to sum 1. Sum <= 0 or non-finite gives uniform (prototype rule). */
function normalizeRow(row) {
  var sum = rowSum(row);
  var out = [];
  var j;
  if (!(sum > 0) || !isFinite(sum)) {
    for (j = 0; j < row.length; j++) out.push(1 / row.length);
    return out;
  }
  for (j = 0; j < row.length; j++) out.push(row[j] / sum);
  return out;
}

function normalizeMatrix(m) {
  return m.map(normalizeRow);
}

/** Append a state: new row uniform 1/N; new column 1/N in old rows, renormalized. */
function addStateToMatrix(m) {
  var n = m.length + 1;
  var u = 1 / n;
  var rows = m.map(function (row) {
    return normalizeRow(normalizeRow(row).concat([u]));
  });
  return rows.concat([filled(n, u)]);
}

/** Drop row k and column k, renormalize rows. */
function removeStateFromMatrix(m, k) {
  return m
    .filter(function (_, i) {
      return i !== k;
    })
    .map(function (row) {
      return normalizeRow(
        row.filter(function (_, j) {
          return j !== k;
        })
      );
    });
}

/** Multiply one column entry per row by `factor`, renormalize. */
function scaleColumn(m, colOf, factor) {
  return m.map(function (row, i) {
    var target = colOf(i);
    var scaled = normalizeRow(row).map(function (v, j) {
      return j === target ? v * factor : v;
    });
    return normalizeRow(scaled);
  });
}

/** Stickiness s in [-1, 1]: self weight * 2^(3s), others keep their ratios. */
function applyStickiness(m, s) {
  return scaleColumn(
    m,
    function (i) {
      return i;
    },
    Math.pow(2, s * MACRO_OCTAVES)
  );
}

/** Density d in [-1, 1]: rest column * 2^(-3d). No rest state: identity. */
function applyDensity(m, d, restIndex) {
  if (restIndex < 0 || restIndex >= m.length) return normalizeMatrix(m);
  return scaleColumn(
    m,
    function () {
      return restIndex;
    },
    Math.pow(2, -d * MACRO_OCTAVES)
  );
}

/** base -> stickiness -> density. The base matrix is never modified. */
function effectiveMatrix(base, density, stickiness, restIndex) {
  return applyDensity(applyStickiness(base, stickiness), density, restIndex);
}

// ---------------------------------------------------------------------------
// SAMPLER: port of src/engine/sampler.ts
// ---------------------------------------------------------------------------

/**
 * CDF walk: draw r in [0,1), walk the row's cumulative sum until it exceeds r.
 * Row is normalized on read. Float round-off falls back to last non-zero entry.
 */
function sampleIndex(row, r) {
  var p = normalizeRow(row);
  var acc = 0;
  var lastNonZero = 0;
  for (var j = 0; j < p.length; j++) {
    if (p[j] <= 0) continue;
    lastNonZero = j;
    acc += p[j];
    if (r < acc) return j;
  }
  return lastNonZero;
}

// ---------------------------------------------------------------------------
// LAYER 2: STEP-WEIGHT RULES (bias the draw, never the stored matrix)
// Rule: { state: "Snare", type: "mod", n: 3, k: 0, multiplier: 2 }
//       { state: "Snare", type: "list", steps: [3, 7, 19], multiplier: 2 }
// "step" = 0-based index of the step being drawn. Step 0 is the start state
// (never drawn), so rules can only affect steps >= 1.
// FUTURE EXTENSION (out of scope): continuous accent-curve editor.
// ---------------------------------------------------------------------------

var RULE_MOD_RE = /^(\S+)\s+step\s*%\s*(\d+)\s*==?\s*(\d+)\s*(?:x|\*|:|->)?\s*(\d*\.?\d+)\s*$/i;
var RULE_LIST_RE = /^(\S+)\s+step\s+in\s*\[?\s*([\d\s]+?)\s*\]?\s*(?:x|\*|:|->)?\s*(\d*\.?\d+)\s*$/i;

/**
 * Parse "Snare step % 3 == 0 x2" or "Snare step in [3, 7, 19] x2".
 * Returns { ok: true, rule } or { ok: false, error }.
 */
function parseRuleText(text) {
  var s = String(text).replace(/,/g, " ").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
  var m = RULE_MOD_RE.exec(s);
  if (m) {
    var n = parseInt(m[2], 10);
    var k = parseInt(m[3], 10);
    if (n < 1) return { ok: false, error: "modulo N must be >= 1" };
    if (k >= n) return { ok: false, error: "k must be < N in step % N == k" };
    return validateRule({ state: sanitizeName(m[1]), type: "mod", n: n, k: k, multiplier: parseFloat(m[4]) });
  }
  m = RULE_LIST_RE.exec(s);
  if (m) {
    var steps = m[2]
      .split(" ")
      .filter(function (x) {
        return x.length > 0;
      })
      .map(function (x) {
        return parseInt(x, 10);
      });
    return validateRule({ state: sanitizeName(m[1]), type: "list", steps: steps, multiplier: parseFloat(m[3]) });
  }
  return {
    ok: false,
    error: 'cannot parse "' + s + '". Use: Snare step % 3 == 0 x2   or   Snare step in [3 7 19] x2'
  };
}

function validateRule(rule) {
  if (!isFinite(rule.multiplier) || rule.multiplier < 0 || rule.multiplier > LIMITS.maxMultiplier)
    return { ok: false, error: "multiplier must be 0.." + LIMITS.maxMultiplier };
  if (rule.type === "list" && rule.steps.length === 0) return { ok: false, error: "step list is empty" };
  return { ok: true, rule: rule };
}

function ruleToText(rule) {
  var cond = rule.type === "mod" ? "step % " + rule.n + " == " + rule.k : "step in [" + rule.steps.join(", ") + "]";
  return rule.state + "  " + cond + "  x" + rule.multiplier;
}

function ruleMatchesStep(rule, t) {
  if (rule.type === "mod") return t % rule.n === rule.k;
  return rule.steps.indexOf(t) >= 0;
}

/** The 0-based steps (< steps) a rule fires on. */
function ruleStepList(rule, steps) {
  if (rule.type !== "mod") return rule.steps.slice();
  var out = [];
  for (var t = 0; t < steps; t++) if (t % rule.n === rule.k) out.push(t);
  return out;
}

/** Toggle one step (> 0) of a rule; the result is a step list. Returns a new rule. */
function toggleRuleStep(rule, step, steps) {
  var list = ruleStepList(rule, steps).filter(function (s) {
    return s !== 0;
  });
  var at = list.indexOf(step);
  var next = at >= 0 ? list.filter(function (s) {
    return s !== step;
  }) : list.concat([step]);
  next.sort(function (a, b) {
    return a - b;
  });
  return { state: rule.state, type: "list", steps: next, multiplier: rule.multiplier };
}

/**
 * A rule sent by the Rules view (untrusted JSON): checks every field and returns
 * { ok: true, rule } with a clean copy, or { ok: false, error }.
 */
function ruleFromInput(raw) {
  if (!raw || typeof raw !== "object") return { ok: false, error: "rule must be an object" };
  if (typeof raw.state !== "string" || !/\S/.test(raw.state)) return { ok: false, error: "rule needs a note name" };
  var state = sanitizeName(raw.state);
  var multiplier = Number(raw.multiplier);
  if (raw.type === "mod") {
    var n = Number(raw.n);
    var k = Number(raw.k);
    if (Math.floor(n) !== n || n < 1 || n > LIMITS.maxSteps) return { ok: false, error: "every N must be 1.." + LIMITS.maxSteps };
    if (Math.floor(k) !== k || k < 0 || k >= n) return { ok: false, error: "from must be 1..N" };
    return validateRule({ state: state, type: "mod", n: n, k: k, multiplier: multiplier });
  }
  if (raw.type === "list" && raw.steps instanceof Array) {
    var steps = [];
    for (var i = 0; i < raw.steps.length; i++) {
      var t = Number(raw.steps[i]);
      if (Math.floor(t) !== t || t < 0 || t >= LIMITS.maxSteps) return { ok: false, error: "steps must be 1.." + LIMITS.maxSteps };
      if (steps.indexOf(t) < 0) steps.push(t);
    }
    steps.sort(function (a, b) {
      return a - b;
    });
    return validateRule({ state: state, type: "list", steps: steps, multiplier: multiplier });
  }
  return { ok: false, error: "rule type must be mod or list" };
}

/** Map rules to state indices by (case-insensitive) name. Unknown names dropped. */
function resolveRules(rules, states) {
  var out = [];
  for (var r = 0; r < rules.length; r++) {
    for (var i = 0; i < states.length; i++) {
      if (states[i].name.toLowerCase() === rules[r].state.toLowerCase()) {
        out.push({ index: i, rule: rules[r] });
        break;
      }
    }
  }
  return out;
}

/**
 * Read-only on `row`. If no rule matches step t, returns `row` itself (so the
 * no-rules path is bit-identical to the web prototype). Otherwise returns a
 * NEW row with matching entries multiplied (several rules on one state
 * multiply together), renormalized to sum 1. If that leaves nothing to play:
 * the rules applied to a flat row (pick among the notes not "never"), or, when
 * every note is "never", `row` itself (the chance table decides).
 */
function applyStepRules(row, resolved, t) {
  var adjusted = rulesOnStep(row, resolved, t);
  if (adjusted === null) return row;
  if (rowSum(adjusted) > 0) return normalizeRow(adjusted);
  // The chances after this note lead only to notes that are "never" here: keep the rules and
  // pick among the notes they allow. If they allow none (every note "never", e.g. the note
  // that owned the step was removed), the rules are ignored on this step: the chance table
  // decides, not a uniform coin toss.
  var allowed = rulesOnStep(row.map(function () { return 1; }), resolved, t);
  return rowSum(allowed) > 0 ? normalizeRow(allowed) : row;
}

/** A copy of `row` with the multipliers of the rules on step t, or null if none matches. */
function rulesOnStep(row, resolved, t) {
  var adjusted = null;
  for (var r = 0; r < resolved.length; r++) {
    if (!ruleMatchesStep(resolved[r].rule, t)) continue;
    if (adjusted === null) adjusted = row.slice();
    adjusted[resolved[r].index] = adjusted[resolved[r].index] * resolved[r].rule.multiplier;
  }
  return adjusted;
}

/**
 * Generate `steps` state indices. Step 0 IS the start state; each later step
 * is drawn from the previous step's (rule-adjusted) effective row. Exactly one
 * PRNG draw per step, so rules change probabilities but never shift the
 * random stream.
 */
function generateSequence(matrix, startIndex, steps, seed, resolvedRules) {
  var rand = mulberry32(seed);
  var out = [];
  var cur = startIndex;
  for (var t = 0; t < steps; t++) {
    if (t > 0) cur = sampleIndex(applyStepRules(matrix[cur], resolvedRules, t), rand());
    out.push(cur);
  }
  return out;
}

// ---------------------------------------------------------------------------
// LAYER 1: ROLL PASS (grace notes; reads the sequence, never writes it)
// ---------------------------------------------------------------------------

function rollSeedFor(seed) {
  return ((seed >>> 0) ^ ROLL_SEED_SALT) >>> 0;
}

/**
 * Returns a NEW array, one entry per step: [] or a list of grace events
 * { delayFrac, velScale } (delayFrac = fraction of the step length).
 * One draw per step from its own PRNG stream, always, so changing one state's
 * chance never reshuffles the others. Rest steps never roll.
 *
 * Grace k of `count` sits at offset + (1 - offset) * (k - 1) / count, i.e.
 * count=1 -> exactly at `offset`, more hits spread from offset to step end.
 */
function computeRolls(sequence, states, chances, roll, seed) {
  var rand = mulberry32(rollSeedFor(seed));
  var out = [];
  for (var i = 0; i < sequence.length; i++) {
    var s = sequence[i];
    var r = rand();
    var chance = chances[s] === undefined ? 0 : chances[s];
    var events = [];
    if (!states[s].isRest && r < chance) {
      for (var k = 1; k <= roll.count; k++) {
        events.push({
          delayFrac: roll.offset + ((1 - roll.offset) * (k - 1)) / roll.count,
          velScale: roll.velScale
        });
      }
    }
    out.push(events);
  }
  return out;
}

// ---------------------------------------------------------------------------
// DEVICE STATE (single object, replaced, never edited in place)
// ---------------------------------------------------------------------------

function defaultStates(n) {
  var out = [];
  for (var i = 0; i < n; i++) out.push(defaultStateAt(i));
  return out;
}

function defaultStateAt(i) {
  var name = i < DEFAULT_NAMES.length ? DEFAULT_NAMES[i] : "State" + (i + 1);
  var note = i < DEFAULT_NOTES.length ? DEFAULT_NOTES[i] : DEFAULT_NOTE_FALLBACK + i;
  return { name: name, note: note, isRest: name === "Rest" };
}

/** Factory state. `init` and a fresh device both start from this. */
function defaultDev() {
  return {
    // structure: persisted in the [pattr] blob
    states: defaultStates(5),
    matrix: DEFAULT_MATRIX.map(function (r) {
      return r.slice();
    }),
    rules: [],
    ruleSel: 0, // index selected in rules_menu (owned here, not by [umenu]/[i])
    // scalars: persisted by their live.* objects
    steps: 16,
    seed: 1234,
    seeded: true,
    startSlot: 0, // the Start parameter: a slot
    startIndex: 0, // its row (see withSlots)
    density: 0,
    stickiness: 0,
    velocity: 100,
    gate: 0.5,
    division: 16,
    clipMode: false,
    notesMapped: false,
    followRack: true, // auto-map from the Drum Rack (the Follow Rack switch, saved by it)
    unmatched: [], // notes that found no pad by name in the last mapping (their Note shows dim)
    autoRegen: false,
    slots: identitySlots(), // per row: which Roll parameter is this note's (saved with the notes)
    rollParams: filled(LIMITS.maxStates, 0), // the Roll parameters, by slot
    rollChance: filled(LIMITS.maxStates, 0), // the same by row (see withSlots)
    roll: { count: 1, offset: 0.5, velScale: 0.55 },
    // derived
    sequence: [],
    rolls: [],
    activeSeed: 1234, // seed that produced `sequence` (differs from `seed` when unseeded)
    dirty: false,
    // playback
    tempo: DEFAULT_TEMPO,
    lastAbsStep: -1,
    lastTicks: -1, // song position (ticks) of the last clock tick; -1 = stopped
    originTicks: 0, // song position (ticks) of the bar where playback started
    playMs: -1, // clock time of Live's Play, until the first tick
    playAt: null, // Live's position at the Play callback: [bar, beat, sixteenth, ticks, beats since Play], or null
    playGapMs: 0, // time from Play to the first step at or after it (Play mid-step)
    playLoopBeats: null, // beats from Play to the loop end; -1: loop off or Play past it; null: unknown
    frameBar: 0, // Live's bar number of the last tick
    frameBarStart: 0, // where that bar starts in the clock's frame (ticks)
    frameBarTicks: 0, // and its length
    lastTickMs: -1, // clock time of the last tick
    lastStepTicks: 0, // step size (ticks) the last tick was counted in; 0 = the Rate's
    lastLead: 0, // ticks the last tick came before its nearest grid point (0 if on time or late)
    lastEarly: false, // the last tick was taken as the step it was about to be
    tickCount: -1,
    playedSinceRegen: false,
    ready: false,
    showPattern: false, // fold-out panels (saved by their toggles, not the blob)
    showEdit: false,
    page: 0 // right-hand panel: 0 Drums, 1 Rolls, 2 Rules (saved by the Page tab, not the blob)
  };
}

var dev = defaultDev();

/**
 * Default value of every live.* control, by Long Name, in Live parameter units.
 * Must match defaultDev() (a test checks this). `init` pushes these to the UI.
 */
var LIVE_DEFAULTS = [
  ["Steps", 16], ["Seed", 1234], ["Seeded", 1], ["Auto Regen", 0],
  ["States", 5], ["Start", 1], ["Rate", 2], ["Velocity", 100], ["Gate", 0.5],
  ["Density", 0], ["Stickiness", 0],
  ["Roll 1", 0], ["Roll 2", 0], ["Roll 3", 0], ["Roll 4", 0],
  ["Roll 5", 0], ["Roll 6", 0], ["Roll 7", 0], ["Roll 8", 0],
  ["Roll Count", 1], ["Roll Offset", 0.5], ["Roll Velocity", 0.55], ["Follow Rack", 1]
];

function setDev(changes) {
  dev = withChanges(dev, changes);
  for (var i = 0; i < CLIP_FIELDS.length; i++) if (CLIP_FIELDS[i] in changes) return patternTouched();
}

/** What clipNotes() reads: a change to one of these may change the clip being written. */
var CLIP_FIELDS = ["sequence", "rolls", "states", "division", "velocity", "gate"];

function restIndexOf(states) {
  for (var i = 0; i < states.length; i++) if (states[i].isRest) return i;
  return -1;
}

function identitySlots() {
  return filled(LIMITS.maxStates, 0).map(function (_, i) { return i; });
}

/**
 * Pure: `changes` with the rolls and the start row that follow from them. The Roll and Start
 * parameters belong to a note, not to a row: when a note is removed, the others keep their own
 * parameters and only dev.slots changes. Moving the values instead would be a Live Undo step
 * per knob, and until the last of them is undone the rolls would sit on the wrong notes.
 */
function withSlots(changes) {
  var d = withChanges(dev, changes);
  return withChanges(changes, {
    rollChance: d.slots.map(function (slot) { return d.rollParams[slot]; }),
    startIndex: startRow(d)
  });
}

/** Pure: the row Start stands for. Where its note was removed, the first note starts. */
function startRow(d) {
  var row = d.slots.indexOf(d.startSlot);
  return row >= d.states.length && d.startSlot < d.states.length ? 0 : row;
}

/** Full regeneration from current params. `seedOverride` used by unseeded mode. */
function regenerateWith(seed) {
  var eff = effectiveMatrix(dev.matrix, dev.density, dev.stickiness, restIndexOf(dev.states));
  var start = clamp(dev.startIndex, 0, dev.states.length - 1);
  var seq = generateSequence(eff, start, dev.steps, seed, resolveRules(dev.rules, dev.states));
  setDev({
    sequence: seq,
    rolls: computeRolls(seq, dev.states, dev.rollChance, dev.roll, seed),
    activeSeed: seed,
    dirty: false,
    playedSinceRegen: false
  });
}

function randomSeed() {
  return Math.floor(Math.random() * (LIMITS.maxSeed + 1)); // live randomness only picks seeds
}

/** Roll params changed: recompute ONLY the roll layer. Sequence untouched. */
function recomputeRolls() {
  setDev({ rolls: computeRolls(dev.sequence, dev.states, dev.rollChance, dev.roll, dev.activeSeed) });
}

/** Params that affect the sequence changed: regenerate or flag as dirty. */
function paramsChanged() {
  if (!dev.ready) return;
  if (dev.autoRegen) regenerateWith(dev.seeded ? dev.seed : randomSeed());
  else setDev({ dirty: true });
  refreshUI();
}

function structureChanged() {
  storeWhenRested();
  paramsChanged();
}

// ---------------------------------------------------------------------------
// PERSISTENCE: flat list for [pattr] (Live saves it with the set)
// [version, N, (name, note, isRest) x N, matrix N*N row-major,
//  R, per rule: name, type(0=mod,1=list), multiplier, mod: n k | list: count idx...]
// ---------------------------------------------------------------------------

var lastStored = "";
var hadData = false; // saved data has arrived: what comes later is a preset or Undo, not the Set

function serialize() {
  var out = [SERIAL_VERSION, dev.states.length];
  var i;
  for (i = 0; i < dev.states.length; i++) out.push(dev.states[i].name, dev.states[i].note, dev.states[i].isRest ? 1 : 0);
  for (i = 0; i < dev.matrix.length; i++) out = out.concat(dev.matrix[i]);
  out.push(dev.rules.length);
  for (i = 0; i < dev.rules.length; i++) {
    var r = dev.rules[i];
    if (r.type === "mod") out.push(r.state, 0, r.multiplier, r.n, r.k);
    else out = out.concat([r.state, 1, r.multiplier, r.steps.length], r.steps);
  }
  out.push(dev.notesMapped ? 1 : 0); // added in v0.2.0; older data ends before it
  out = out.concat(serializeClipMemory(clipOut.slots)); // v0.2.0: what Write put in each slot
  // Only after a removal, so other data stays as v0.2 wrote it.
  return dev.slots.join() === identitySlots().join() ? out : out.concat(dev.slots);
}

/**
 * [-count, per slot, newest first: key, hash, length, start, device span, created, note count,
 * pitch, time, length, velocity, ...]. Only numbers, all below 2^24 or plain times, so a float
 * list keeps them. A count below 0 marks notes saved with a length and velocity; v0.2 reads it
 * as no record. A Write with more than CLIP_MEMORY_NOTES notes is not saved.
 */
function serializeClipMemory(slots) {
  var keys = [];
  for (var k in slots) if (slots[k].notes.length <= CLIP_MEMORY_NOTES && !slots[k].old) keys.push(k);
  keys.sort(function (a, b) { return slots[b].at - slots[a].at; });
  var out = [keys.length ? -keys.length : 0];
  for (var j = 0; j < keys.length; j++) {
    var e = slots[keys[j]];
    out.push(Number(keys[j]), e.hash, e.length, e.start, e.deviceSpan, e.created ? 1 : 0, e.notes.length);
    for (var i = 0; i < e.notes.length; i++) out.push(e.notes[i][0], e.notes[i][1], e.notes[i][2], e.notes[i][3]);
  }
  return out;
}

/**
 * Reads what serializeClipMemory wrote, with `next` giving each item. Saved newest first, so
 * the first entry gets the highest `at`. v0.2 saved a pitch and time per note (`old`, see
 * completeOldRecords). Bad data gives no record (the rest of the data stands).
 */
function readClipMemory(next) {
  try {
    var slots = {};
    var first = toInt(next(), 0);
    var old = first > 0;
    var count = Math.min(Math.abs(first), CLIP_MEMORY_SLOTS);
    for (var s = 0; s < count; s++) {
      var key = String(clamp(toInt(next(), 0), 0, 9999));
      var entry = {
        hash: toInt(next(), 0) & 0xffffff, length: Math.max(0, toNum(next(), 0)), start: toNum(next(), 0),
        deviceSpan: Math.max(0, toNum(next(), 0)), created: toInt(next(), 0) === 1, clipId: 0, notes: [], at: count - s, old: old
      };
      var n = clamp(toInt(next(), 0), 0, CLIP_MEMORY_NOTES);
      for (var i = 0; i < n; i++) {
        var note = [clamp(toInt(next(), 0), 0, 127), toNum(next(), 0)];
        entry.notes.push(old ? note : note.concat([toNum(next(), 0), toNum(next(), 0)]));
      }
      slots[key] = entry;
    }
    return slots;
  } catch (e) {
    return {};
  }
}

/** Parse untrusted list. Returns { ok, states, matrix, rules } or { ok:false, error }. */
function deserialize(list) {
  var p = 0;
  function next() {
    if (p >= list.length) throw new Error("data truncated at item " + p);
    return list[p++];
  }
  try {
    if (toInt(next(), -1) !== SERIAL_VERSION) return { ok: false, error: "unknown data version" };
    var n = toInt(next(), 0);
    if (n < LIMITS.minStates || n > LIMITS.maxStates) return { ok: false, error: "bad state count " + n };
    var states = [];
    var i, j;
    for (i = 0; i < n; i++) {
      states.push({ name: sanitizeName(next()), note: clamp(toInt(next(), -1), -1, 127), isRest: toInt(next(), 0) === 1 });
    }
    var matrix = [];
    for (i = 0; i < n; i++) {
      var row = [];
      for (j = 0; j < n; j++) row.push(Math.max(0, toNum(next(), 0)));
      matrix.push(row);
    }
    var count = clamp(toInt(next(), 0), 0, LIMITS.maxRules);
    var rules = [];
    for (i = 0; i < count; i++) {
      var name = sanitizeName(next());
      var type = toInt(next(), 0);
      var mult = toNum(next(), 1);
      var res;
      if (type === 0) {
        res = validateRule({ state: name, type: "mod", n: Math.max(1, toInt(next(), 1)), k: Math.max(0, toInt(next(), 0)), multiplier: mult });
      } else {
        var len = clamp(toInt(next(), 0), 0, LIMITS.maxSteps);
        var steps = [];
        for (j = 0; j < len; j++) steps.push(toInt(next(), 0));
        res = validateRule({ state: name, type: "list", steps: steps, multiplier: mult });
      }
      if (res.ok) rules.push(res.rule);
    }
    // Notes mapped from a Drum Rack yet? Data saved before v0.2.0 has no flag: treat it as
    // mapped, so a saved Set keeps its notes.
    var legacy = p >= list.length;
    var mapped = legacy ? true : toInt(next(), 0) === 1;
    var memory = p < list.length ? readClipMemory(next) : {};
    return { ok: true, states: enforceOneRest(states), matrix: matrix, rules: rules, notesMapped: mapped, legacy: legacy, clipMemory: memory, slots: readSlots(list.slice(p)) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** Pure: the slots at the end of the saved data, or the plain order if there are none or they are bad. */
function readSlots(items) {
  var plain = identitySlots();
  var slots = items.map(function (v) { return toInt(v, -1); });
  var sorted = slots.slice().sort(function (a, b) { return a - b; });
  return sorted.join() === plain.join() ? slots : plain;
}

function enforceOneRest(states) {
  var seen = false;
  return states.map(function (s) {
    if (!s.isRest) return s;
    if (seen) return withChanges(s, { isRest: false });
    seen = true;
    return s;
  });
}

var echoPending = false; // our own data sent to [pattr]; it comes back once (now or a bit later)

var movedNotes = {}; // row -> pitch set by hand since the last save

/**
 * Names the notes moved by hand after their new pads, from the pads as last read (reading them
 * again stops Live for a moment). Part of the save, so a drag names a note once, where it
 * stops, and note and name are one Undo step. True if a name changed.
 */
function nameMovedNotes() {
  var moved = movedNotes;
  movedNotes = {};
  if (!kit.signature || !followRackOn()) return false;
  var named = false;
  for (var k = 0; k < dev.states.length; k++) {
    if (moved[k] !== dev.states[k].note) continue;
    var renames = movedRename(dev.states, k, kit.pads);
    if (!renames.length) continue;
    setDev(withRenames(dev.states, dev.rules, renames));
    named = true;
  }
  if (named) setDev({ unmatched: unmatchedNotes(dev.states, kit.pads) });
  return named;
}

function store() {
  cancelSoon(restBox);
  var named = nameMovedNotes();
  var data = serialize();
  lastStored = data.join(" ");
  dataLegacy = false;
  echoPending = true;
  if (kit.signature && dev.notesMapped) heldNotes = withHeld(heldNotes, notesKey(), "kept");
  outlet(OUT_STORE, data);
  if (named) refreshUI();
}

var REST_STORE_MS = 250; // an edit is saved once the mouse rests
var restBox = {};

/**
 * Saves an edit made with the mouse or by typing. Every save is a step in Live's Undo history,
 * so a drag over twelve values is saved once, when it rests.
 */
function storeWhenRested() {
  if (typeof Task === "undefined") return store();
  cancelSoon(restBox);
  runSoon(restBox, store, REST_STORE_MS);
}

var HELD_MAX = 500;
var heldNotes = { size: 0, by: {} }; // what became of each set of notes with each kit, see mapRestored

/** The notes and their names, with the pads they are mapped to (not the Rack's id: Undo may change it). */
function notesKey() {
  var notes = dev.states.map(function (s) { return s.name + ":" + s.note + ":" + (s.isRest ? 1 : 0); });
  return [dev.notesMapped ? 1 : 0].concat(notes, kit.signature.split("|").slice(1)).join("|");
}

/** Pure: the list with one more entry; it starts again when full. */
function withHeld(held, key, what) {
  var known = held.by[key] !== undefined;
  var full = !known && held.size >= HELD_MAX;
  var by = full ? {} : withChanges(held.by, {});
  by[key] = what;
  return { size: full ? 1 : known ? held.size : held.size + 1, by: by };
}

// ---------------------------------------------------------------------------
// PLAYBACK (runs in Max's scheduler thread: see .immediate below)
// ---------------------------------------------------------------------------

function stepMs() {
  return (60000 / dev.tempo) * (4 / dev.division);
}

/** Play pattern step for absolute step counter `abs`. */
function playAbsStep(abs) {
  if (abs === dev.lastAbsStep) return; // duplicate tick (rounding / double bang)
  setDev({ lastAbsStep: abs });
  if (dev.sequence.length === 0) return;
  var idx = abs % dev.sequence.length;
  // Unlocked: a fresh pattern every cycle, but not in Clip mode, where the device is silent
  // and Write takes the pattern showing: it stays put until New.
  if (idx === 0 && !dev.seeded && dev.playedSinceRegen && !dev.clipMode) {
    regenerateWith(randomSeed()); // unseeded: fresh pattern every cycle
    outlet(OUT_DISPLAY, "refresh"); // UI update deferred to low priority
  }
  setDev({ playedSinceRegen: true });
  outlet(OUT_DISPLAY, "step", idx);
  emitStep(idx);
}

function emitStep(idx) {
  if (dev.clipMode) return; // Clip mode: the clip plays the notes
  var st = dev.states[dev.sequence[idx]];
  if (!st || st.isRest || st.note < 0) return;
  var len = stepMs();
  var hits = rollHits(dev.rolls[idx] || [], len);
  // Hits of the same drum never touch: a note-off and the next note-on in the same millisecond
  // can arrive in either order, and a late note-off kills the new note. Each hit ends NOTE_GAP_MS
  // before the next one (or the next step, which may be the same drum).
  var gateDur = Math.max(1, Math.round(len * dev.gate));
  var limit = Math.floor(len) - NOTE_GAP_MS;
  var firstNext = hits.length ? hits[0].delay : limit + NOTE_GAP_MS;
  outlet(OUT_NOTE, [st.note, dev.velocity, Math.max(1, Math.min(gateDur, firstNext - NOTE_GAP_MS))]);
  for (var g = 0; g < hits.length; g++) {
    var next = g + 1 < hits.length ? hits[g + 1].delay : limit + NOTE_GAP_MS;
    var gdur = Math.max(1, Math.min(gateDur, next - NOTE_GAP_MS - hits[g].delay));
    outlet(OUT_GRACE, [st.note, hits[g].velocity, gdur, hits[g].delay]);
  }
}

var NOTE_GAP_MS = 2;

/**
 * The roll hits of one step, in ms from the step start: hits too close to the previous one
 * (less than NOTE_GAP_MS + 1 apart) or too late to end inside the step are dropped, since
 * they can't sound as separate notes.
 */
function rollHits(graces, len) {
  var out = [];
  var prev = 0;
  var latest = Math.floor(len) - NOTE_GAP_MS - 1;
  for (var g = 0; g < graces.length; g++) {
    var delay = Math.round(len * graces[g].delayFrac);
    if (delay < prev + NOTE_GAP_MS + 1 || delay > latest) continue;
    out.push({ delay: delay, velocity: clamp(Math.round(dev.velocity * graces[g].velScale), 1, 127) });
    prev = delay;
  }
  return out;
}

// ---------------------------------------------------------------------------
// UI SYNC (low priority only: patcher scripting is unsafe in the scheduler)
// UI objects are found by scripting name (Inspector > Scripting Name).
// ---------------------------------------------------------------------------

var warnedMissing = {};

function ui(name) {
  var obj = self.patcher ? self.patcher.getnamed(name) : null;
  if (!obj && !warnedMissing[name]) {
    warnedMissing[name] = true;
    post("markov.js: no UI object named '" + name + "' (ok if you skipped that UI)\n");
  }
  return obj;
}

function uiSet(name) {
  var obj = ui(name);
  if (!obj) return;
  var args = arrayfromargs(arguments).slice(1);
  obj.message.apply(obj, ["set"].concat(args));
}

var LANE_NAME_WIDTH = 6; // characters reserved for the drum name in a pattern lane
var LANE_STEPS = 24; // steps shown per lane in the 200 px Pattern panel; longer patterns end with "..."

function padName(name, width) {
  var s = String(name).slice(0, width);
  while (s.length < width) s += " ";
  return s;
}

function lanePattern(stateIndex) {
  var shown = Math.min(dev.sequence.length, LANE_STEPS);
  var s = "";
  for (var i = 0; i < shown; i++) s += dev.sequence[i] === stateIndex ? (dev.rolls[i].length ? "r" : "x") : ".";
  return dev.sequence.length > shown ? s + "..." : s;
}

/** "Kick  x...x..." : drum name, then the pattern (or "(rest)" for the rest state). */
function laneText(stateIndex) {
  var st = dev.states[stateIndex];
  return padName(st.name, LANE_NAME_WIDTH) + (st.isRest ? "(rest)" : lanePattern(stateIndex));
}

// ---------------------------------------------------------------------------
// PAGES: the right-hand panel shows one of Drums / Rolls / Rules at a time.
// An object belongs to a page by Scripting Name (pattern or "pg_<page>_" prefix)
// or, for live.* controls, by Long Name. Everything else is always visible.
// ---------------------------------------------------------------------------

var PAGE_NAMES = ["chance", "rules", "map"];
var PAGE_VARNAMES = [
  /^(cell_\d+_\d+|chance_view|chance_mode|chance_copy|chance_paste|face_chance_\w+)$/,
  /^(rules_view|rule_n|rule_k)$/,
  /^((name|note|rest)_\d+|map_view|face_map_\w+|note_count|version_label|start_name)$/
];
var PAGE_LONGNAMES = [
  ["Normalize", "Chance Mode"],
  [],
  ["States", "Start", "Reset", "Follow Rack", "Roll 1", "Roll 2", "Roll 3", "Roll 4", "Roll 5", "Roll 6", "Roll 7", "Roll 8", "Roll Count", "Roll Offset", "Roll Velocity"]
];

function pageOf(obj, longName) {
  var v = obj.varname || "";
  for (var p = 0; p < PAGE_NAMES.length; p++) {
    if (v.indexOf("pg_" + PAGE_NAMES[p] + "_") === 0) return p;
    if (PAGE_VARNAMES[p].test(v)) return p;
    if (longName && PAGE_LONGNAMES[p].indexOf(longName) >= 0) return p;
  }
  return -1;
}

/** Drum slot an object belongs to (hidden when that slot has no state), or -1. */
function slotOf(obj, longName) {
  var v = obj.varname || "";
  var cell = /^cell_(\d+)_(\d+)$/.exec(v);
  if (cell) return Math.max(parseInt(cell[1], 10), parseInt(cell[2], 10));
  var slot = /^(name|note|rest)_(\d+)$/.exec(v);
  if (slot) return parseInt(slot[2], 10);
  var roll = /^Roll (\d)$/.exec(longName || "");
  return roll ? parseInt(roll[1], 10) - 1 : -1;
}

// ---------------------------------------------------------------------------
// FOLD-OUT PANELS: the device is a 176 px core strip; Pattern and Edit fold out to
// the right. Widths mirror PANEL_WIDTHS in ui-layout.mjs (a test keeps them equal).
// The editor is laid out as if Pattern were open and slides left when it isn't.
// ---------------------------------------------------------------------------

var PANEL_WIDTHS = { core: 176, pattern: 213, edit: 281 };
var boxRects = {}; // where each editor object was put last, by Scripting Name
var homeRects = {}; // editor objects' laid-out positions, by Scripting Name

function panelOf(obj, page) {
  var v = obj.varname || "";
  if (/^lane_\d+$/.test(v) || v === "step_num" || v === "ui_lbl_pattern" || v === "ui_lbl_step" || v === "pattern_view")
    return "pattern";
  if (page >= 0 || v === "page_tab") return "edit";
  return "";
}

function deviceWidth() {
  return (
    PANEL_WIDTHS.core + (dev.showPattern ? PANEL_WIDTHS.pattern : 0) + (dev.showEdit ? PANEL_WIDTHS.edit : 0)
  );
}

// Map page rows: each gets min(20, 106 / notes) px, so 2 to 8 notes fit above the footer.
var MAP_TOP = 36; // MAP_TOP in ui-layout.mjs (a test keeps them equal)
var MAP_AREA = 106;
var MAP_ROW_MAX = 20;
var MAP_FIELD_MAX = 13; // the height Max gives a number box; the name text sits at the top of its box

function mapRowHeight(notes) {
  return Math.min(MAP_ROW_MAX, Math.floor(MAP_AREA / notes));
}

/** Top and height of a field in Map row `row`. */
function mapField(row) {
  var pitch = mapRowHeight(dev.states.length);
  var h = Math.min(MAP_FIELD_MAX, pitch - 2);
  return { y: MAP_TOP + row * pitch + Math.floor((pitch - h) / 2), h: h };
}

/** Puts an editor object in its place: left when Pattern is closed, and in its Map row (row -1 = none). */
function slideEditor(obj, row) {
  var v = obj.varname || "";
  if (!v || !obj.getboxattr || !obj.setboxattr) return;
  if (!homeRects[v]) {
    var r = obj.getboxattr("presentation_rect");
    if (!r || r.length < 4) return;
    homeRects[v] = [r[0], r[1], r[2], r[3]];
  }
  var home = homeRects[v];
  var dx = dev.showPattern ? 0 : -PANEL_WIDTHS.pattern;
  var field = row < 0 ? { y: home[1], h: home[3] } : mapField(row);
  var place = [home[0] + dx, field.y, home[2], field.h].join(" ");
  if (boxRects[v] === place) return;
  boxRects[v] = place;
  obj.setboxattr("presentation_rect", [home[0] + dx, field.y, home[2], field.h]);
  if (row < 0) return;
  // Max keeps some boxes taller than a low row (17 px for a number box): centre those on it.
  var extra = Math.floor((obj.getboxattr("presentation_rect")[3] - field.h) / 2);
  if (extra > 0) obj.setboxattr("presentation_rect", [home[0] + dx, field.y - extra, home[2], field.h]);
}

function applyVisibility() {
  if (!self.patcher) return;
  var n = dev.states.length;
  var parts = foldingObjects();
  for (var i = 0; i < parts.length; i++) {
    var o = parts[i];
    if (o.panel === "pattern") {
      setHidden(o.obj, !dev.showPattern);
      continue;
    }
    var s = o.isRoll ? dev.slots.indexOf(o.slot) : o.slot; // a Roll knob sits in its note's row
    var restRoll = s >= 0 && s < n && dev.states[s].isRest && o.isRoll; // the rest never rolls
    setHidden(o.obj, !dev.showEdit || (o.page >= 0 && o.page !== dev.page) || (s >= 0 && s >= n) || restRoll || hiddenByState(o.obj.varname || ""));
    slideEditor(o.obj, PAGE_NAMES[o.page] === "map" ? s : -1);
  }
}

var foldingParts = null;

/** The objects of the two panels, looked up once: Live sends every control again on each Undo. */
function foldingObjects() {
  if (foldingParts) return foldingParts;
  foldingParts = [];
  for (var obj = self.patcher.firstobject; obj; obj = obj.nextobject) {
    var longName = String(obj.maxclass).indexOf("live.") === 0 ? liveLongName(obj) : "";
    var p = pageOf(obj, longName);
    var panel = panelOf(obj, p);
    if (panel) foldingParts.push({ obj: obj, page: p, panel: panel, slot: slotOf(obj, longName), isRoll: /^Roll \d$/.test(longName) });
  }
  return foldingParts;
}

function setHidden(obj, hidden) {
  if (!!obj.hidden !== hidden) obj.hidden = hidden;
}

/**
 * Editor objects hidden by what is going on, not by page: the rest plays no note, so it has no
 * note box, and Every / from show only for an Every rule.
 */
function hiddenByState(v) {
  var row = /^note_(\d+)$/.exec(v);
  if (row) return !!dev.states[row[1]] && dev.states[row[1]].isRest;
  if (v === "rule_n" || v === "rule_k") {
    var rule = dev.rules[clampRuleSel(dev.ruleSel, dev.rules.length)];
    return !rule || rule.type !== "mod";
  }
  return false;
}

/** pattern 0|1 and edit 0|1: from the Pattern and Edit toggles. */
function pattern(v) {
  setDev({ showPattern: toInt(v, 0) !== 0 });
  panelsChanged();
}

function edit(v) {
  setDev({ showEdit: toInt(v, 0) !== 0 });
  panelsChanged();
  sendPatternView();
}

function panelsChanged() {
  applyVisibility();
  outlet(OUT_DISPLAY, "width", deviceWidth());
}

// ---------------------------------------------------------------------------
// CONTROL STATES: Apply lights up while edits wait; Seed turns accent while unlocked.
// ---------------------------------------------------------------------------

// Drum hues from the design: oklch(0.74 0.13 H), H = 35, 90, 150, 205, 255, 305, 350.
// Same table as ui/pattern_view.js (a test keeps them equal). The rest drum is grey.
var DRUM_COLORS = [
  [0.944, 0.545, 0.445],
  [0.795, 0.653, 0.227],
  [0.411, 0.759, 0.495],
  [0, 0.759, 0.822],
  [0.44, 0.68, 0.985],
  [0.745, 0.584, 0.927],
  [0.908, 0.53, 0.715]
];
var REST_COLOR = [0.361, 0.361, 0.361];

/** Colour of each drum, in state order: non-rest drums take the hues in turn. */
function drumColors() {
  var out = [];
  var k = 0;
  for (var i = 0; i < dev.states.length; i++) {
    out.push(dev.states[i].isRest ? REST_COLOR : DRUM_COLORS[k++ % DRUM_COLORS.length]);
  }
  return out;
}

var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** Live's note names: 36 = C1, 60 = C3; below 0 = "off". */
function noteName(n) {
  if (n < 0) return "off";
  return NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 2);
}

var COLOR_ACCENT = [1, 0.612, 0.227, 1];
var COLOR_TEXT = [0.824, 0.824, 0.824, 1];
var COLOR_DIM = [0.549, 0.549, 0.549, 1];
var COLOR_IDLE = [0.682, 0.682, 0.682, 1]; // Apply with nothing waiting
var COLOR_NONE = [0, 0, 0, 0];
var liveByName = null;

function findLive(name) {
  if (!self.patcher) return null;
  if (!liveByName) {
    liveByName = {};
    var obj = self.patcher.firstobject;
    while (obj) {
      if (String(obj.maxclass).indexOf("live.") === 0) {
        var ln = liveLongName(obj);
        if (ln) liveByName[ln] = obj;
      }
      obj = obj.nextobject;
    }
  }
  return liveByName[name] || null;
}

function setColor(obj, attr, rgba) {
  try {
    obj.message(attr, rgba[0], rgba[1], rgba[2], rgba[3]);
  } catch (e) {
    // attribute missing on this Max version: leave the control as it is
  }
}

/** A button's text colour (live.text has one for each of its states). */
function setButtonText(button, rgba) {
  setColor(button, "textcolor", rgba);
  setColor(button, "activetextcolor", rgba);
}

/** The orange outline of a button, drawn by the square face behind it. */
function setOutline(face, on) {
  var obj = ui(face);
  if (!obj) return;
  setColor(obj, "bordercolor", on ? COLOR_ACCENT : COLOR_NONE);
  setColor(obj, "focusbordercolor", on ? COLOR_ACCENT : COLOR_NONE);
}

/** Dims a button and its face when it has nothing to do. */
function setButtonActive(name, on) {
  var parts = [ui(name), ui("face_" + name)];
  for (var i = 0; i < parts.length; i++) if (parts[i]) parts[i].message("active", on ? 1 : 0);
}

/**
 * The Pattern panel's view model: one row per non-rest drum (colour = its order among them),
 * one char per step ("x" hit, "r" hit with roll, "." none), and whether edits are waiting.
 */
function patternModel() {
  var rows = [];
  for (var s = 0; s < dev.states.length; s++) {
    if (dev.states[s].isRest) continue;
    var cells = "";
    for (var i = 0; i < dev.sequence.length; i++) {
      cells += dev.sequence[i] === s ? (dev.rolls[i] && dev.rolls[i].length ? "r" : "x") : ".";
    }
    rows.push({ name: dev.states[s].name, color: rows.length, cells: cells });
  }
  var model = { steps: dev.sequence.length, dirty: dev.dirty && !dev.autoRegen, rows: rows };
  var overlay = ruleOverlay(rows);
  if (overlay) model.rule = overlay;
  return model;
}

/** Rules page open: the selected rule's row and steps, for rings on the Pattern grid. */
function ruleOverlay(rows) {
  if (!dev.showEdit || PAGE_NAMES[dev.page] !== "rules" || !dev.rules.length) return null;
  var r = dev.rules[clampRuleSel(dev.ruleSel, dev.rules.length)];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].name.toLowerCase() !== r.state.toLowerCase()) continue;
    var steps = ruleStepList(r, dev.sequence.length).filter(function (t) {
      return t > 0 && t < dev.sequence.length;
    });
    return { row: i, steps: steps, strong: r.multiplier >= 1 };
  }
  return null;
}

/** The Rules page's model: the rules, the selection, and every drum with its colour. */
function rulesModel() {
  var colors = drumColors();
  var drums = [];
  for (var i = 0; i < dev.states.length; i++) drums.push({ name: dev.states[i].name, color: colors[i] });
  return {
    rules: dev.rules,
    selected: clampRuleSel(dev.ruleSel, dev.rules.length),
    drums: drums,
    startIndex: dev.startIndex,
    steps: dev.steps
  };
}

function sendRulesView() {
  var view = self.patcher ? self.patcher.getnamed("rules_view") : null;
  if (view) view.message("model", JSON.stringify(rulesModel()));
  var rule = dev.rules[clampRuleSel(dev.ruleSel, dev.rules.length)];
  if (rule && rule.type === "mod") {
    uiSet("rule_n", rule.n);
    uiSet("rule_k", rule.k + 1);
  }
}

/** The Chance page's model: every drum with its colour and its raw row of weights. */
function chanceModel() {
  var colors = drumColors();
  var rows = [];
  for (var i = 0; i < dev.states.length; i++) {
    rows.push({ name: dev.states[i].name, color: colors[i], isRest: dev.states[i].isRest, weights: dev.matrix[i].slice() });
  }
  return { rows: rows, readout: chanceReadout };
}

function sendChanceView() {
  var view = self.patcher ? self.patcher.getnamed("chance_view") : null;
  if (view) view.message("model", JSON.stringify(chanceModel()));
}

function sendPatternView() {
  var view = self.patcher ? self.patcher.getnamed("pattern_view") : null;
  if (view) view.message("model", JSON.stringify(patternModel()));
}

function applyStates() {
  var apply = findLive("Regenerate");
  if (apply) {
    var waiting = dev.dirty && !dev.autoRegen;
    setButtonText(apply, waiting ? COLOR_ACCENT : COLOR_IDLE);
    setOutline("face_apply", waiting);
  }
  var seedBox = findLive("Seed");
  if (seedBox) {
    setColor(seedBox, "textcolor", dev.seeded ? COLOR_TEXT : COLOR_ACCENT);
    if (!dev.seeded) seedBox.message("set", dev.activeSeed); // show the playing seed (no output)
  }
}

/** page <0..2>: from the Chance / Rules / Map tab. */
function page(v) {
  setDev({ page: clamp(toInt(v, 0), 0, PAGE_NAMES.length - 1) });
  applyVisibility();
  sendPatternView(); // rule rings show only on the Rules page
}

function refreshUI() {
  var n = dev.states.length;
  var r, c;
  for (r = 0; r < LIMITS.uiStates; r++) {
    var active = r < n;
    for (c = 0; c < LIMITS.uiStates; c++) {
      var cell = ui("cell_" + r + "_" + c);
      if (cell && active && c < n) cell.message("set", dev.matrix[r][c]);
    }
    if (active) {
      uiSet("name_" + r, dev.states[r].name);
      uiSet("note_" + r, dev.states[r].note);
      uiSet("rest_" + r, dev.states[r].isRest ? 1 : 0);
      uiSet("sum_" + r, "sum " + rowSum(dev.matrix[r]).toFixed(3));
      uiSet("lane_" + r, laneText(r));
    } else {
      uiSet("name_" + r, "-");
      uiSet("sum_" + r, "");
      uiSet("lane_" + r, "");
    }
  }
  uiSet("version_label", "v" + VERSION);
  // Follow the note list. Not the "States" parameter: Live would count that as a new Undo step.
  uiSet("note_count", n);
  applyVisibility();
  applyStates();
  applyClipUI();
  sendPatternView();
  sendChanceView();
  sendRulesView();
  sendMapView();
  applyPasteState();
  var start = dev.states[clamp(dev.startIndex, 0, n - 1)];
  uiSet("start_name", start ? start.name : "?");
  uiSet("status", "v" + VERSION + "  " + (dev.dirty ? "changed: click Apply" : "ok") + "  seed " + dev.activeSeed);
  var menu = ui("rules_menu");
  if (menu) {
    menu.message("clear");
    for (var i = 0; i < dev.rules.length; i++) menu.message("append", ruleToText(dev.rules[i]));
    // "clear" resets the menu display to item 0; put it back on the selected
    // rule. "set" changes the display without output, so there is no loop.
    if (dev.rules.length) menu.message("set", dev.ruleSel);
  }
}

// ---------------------------------------------------------------------------
// AUTO-MAP NOTES: each note's pitch from the pad names of a Drum Rack after the device
// ---------------------------------------------------------------------------

/**
 * How pad names are read for each default note (lower case). words: names that match;
 * "bass drum" = two words in a row. worse: words that make a pad a poorer fit (an
 * open hat for Hats, a rim for Snare). Other note names match themselves.
 */
var NOTE_ALIASES = {
  kick: { words: ["kick", "kickdrum", "bassdrum", "bass drum", "bd", "kd"], worse: [] },
  snare: { words: ["snare", "snaredrum", "sn", "sd"], worse: ["rim", "side", "ghost", "roll", "flam"] },
  hats: { words: ["closed hat", "closed hihat", "ch", "hihat", "hat", "hats", "hh", "oh"], worse: ["open", "oh", "pedal"] },
  clap: { words: ["clap", "handclap", "cp"], worse: [] },
  tom: { words: ["tom"], worse: [] },
  ride: { words: ["ride"], worse: ["bell"] },
  perc: { words: ["perc", "rim", "rimshot", "conga", "bongo", "shaker", "cowbell", "tambourine", "timbale"], worse: [] }
};

function nameWords(text) {
  return String(text).toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 0; });
}

/** A whole word, or the word followed by a number ("kick2"). Never part of a longer word. */
function wordMatches(word, alias) {
  return word === alias || (word.indexOf(alias) === 0 && /^[0-9]+$/.test(word.slice(alias.length)));
}

/** Does the pad name hold the alias as whole words in a row ("Bass Drum 1", "KD 1")? */
function padNameMatches(padName, alias) {
  var words = nameWords(padName);
  var want = nameWords(alias);
  if (!want.length) return false;
  for (var i = 0; i + want.length <= words.length; i++) {
    var ok = true;
    for (var j = 0; j < want.length && ok; j++) ok = wordMatches(words[i + j], want[j]);
    if (ok) return true;
  }
  return false;
}

/**
 * The names a note matches: its group's (Kick, Snare...), or for a name taken from a pad
 * ("BD909", "ClosedHat") the group whose words it holds, so the next kit still maps it.
 */
function aliasesOf(name) {
  var key = String(name).toLowerCase();
  if (NOTE_ALIASES.hasOwnProperty(key)) return NOTE_ALIASES[key];
  var spaced = splitCamel(name);
  var own = nameWords(spaced).filter(function (w) { return !/^[0-9]+$/.test(w); });
  for (var g in NOTE_ALIASES) {
    if (!NOTE_ALIASES.hasOwnProperty(g)) continue;
    var group = NOTE_ALIASES[g];
    for (var w = 0; w < group.words.length; w++) {
      if (!padNameMatches(spaced, group.words[w])) continue;
      // The name's own words make a pad a better fit, and stop counting against it.
      var worse = group.worse.filter(function (x) { return !padNameMatches(spaced, x); });
      return { words: group.words, worse: worse, prefer: own };
    }
  }
  return { words: [key], worse: [] };
}

/** "ClosedHat909" -> "Closed Hat 909" (names taken from pads join their words). */
function splitCamel(name) {
  return String(name).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])([0-9])/g, "$1 $2");
}

/**
 * A note name from a pad name: its words joined ("Kick 808" -> "Kick808", "Closed Hat 909"
 * -> "ClosedHat"), whole words only, up to MAX_NAME_LENGTH characters.
 */
function nameFromPad(padName) {
  var words = String(padName).split(/[^A-Za-z0-9#]+/).filter(function (w) { return w.length > 0; });
  var out = "";
  for (var i = 0; i < words.length; i++) {
    var word = words[i].charAt(0).toUpperCase() + words[i].slice(1);
    if ((out + word).length > MAX_NAME_LENGTH) break;
    out += word;
  }
  if (!out && words.length) out = words[0].slice(0, MAX_NAME_LENGTH);
  return out;
}

/** `base`, or with a number ("Clap2") while another note than k has that name. */
function uniqueName(names, k, base) {
  var name = base;
  var n = 2;
  while (names.some(function (other, j) { return j !== k && other.toLowerCase() === name.toLowerCase(); })) {
    name = base.slice(0, MAX_NAME_LENGTH - String(n).length) + n++;
  }
  return name;
}

/** Is `name` what the device makes of `base` (see uniqueName)? */
function madeFrom(name, base) {
  var number = /[0-9]*$/.exec(name)[0];
  return name === base || (number !== "" && name === base.slice(0, MAX_NAME_LENGTH - number.length) + number);
}

/** A default name or one of a pad: nobody typed it. */
function isAutoName(name, pads) {
  return DEFAULT_NAMES.some(function (d) { return madeFrom(name, d); }) ||
    pads.some(function (pad) { return madeFrom(name, nameFromPad(pad.name)); });
}

/**
 * Pure: the {from, to} rename for note k after its pitch was set by hand: it takes the name of
 * its new pad. A typed name stays, unless the pad is of its kind (a "MySnare" on "Snare Room").
 */
function movedRename(states, k, pads) {
  var s = states[k];
  var pad = pads.filter(function (p) { return p.note === s.note; })[0];
  if (s.isRest || !pad) return [];
  if (!isAutoName(s.name, pads) && padScore(pad.name, aliasesOf(s.name)) === null) return [];
  var base = nameFromPad(pad.name);
  if (!base || madeFrom(s.name, base)) return [];
  return [{ index: k, from: s.name, to: uniqueName(states.map(function (o) { return o.name; }), k, base) }];
}

/**
 * Pure: each mapped note takes its pad's name when the pad matches it ({from, to} pairs to
 * rename; Rest never). Names stay different from each other.
 */
function padRenames(states, pads) {
  var byNote = {};
  for (var p = 0; p < pads.length; p++) byNote[pads[p].note] = pads[p];
  var names = states.map(function (s) { return s.name; });
  var out = [];
  states.forEach(function (s, k) {
    var pad = byNote[s.note];
    if (s.isRest || !pad || padScore(pad.name, aliasesOf(s.name)) === null) return;
    var base = nameFromPad(pad.name);
    if (!base || base === s.name) return;
    var name = uniqueName(names, k, base);
    names[k] = name;
    out.push({ index: k, from: s.name, to: name });
  });
  return out;
}

/** Pure: states and rules with the renames applied (rules follow their note). */
function withRenames(states, rules, renames) {
  var next = states.slice();
  var nextRules = rules.slice();
  renames.forEach(function (r) {
    next[r.index] = withChanges(next[r.index], { name: r.to });
    nextRules = nextRules.map(function (rule) {
      return rule.state.toLowerCase() === r.from.toLowerCase() ? withChanges(rule, { state: r.to }) : rule;
    });
  });
  return { states: next, rules: nextRules };
}

/** How well a pad fits a note: null = no match, else the number of poorer-fit words (lower is better). */
function padScore(padName, aliases) {
  var hit = false;
  for (var a = 0; a < aliases.words.length && !hit; a++) hit = padNameMatches(padName, aliases.words[a]);
  if (!hit) return null;
  var worse = 0;
  for (var w = 0; w < aliases.worse.length; w++) if (padNameMatches(padName, aliases.worse[w])) worse++;
  var prefer = aliases.prefer || [];
  for (var p = 0; p < prefer.length; p++) if (padNameMatches(padName, prefer[p])) worse--;
  return worse;
}

/** The free pad that fits a note best (ties: the lower note), or null. */
function bestPad(name, pads, used) {
  var aliases = aliasesOf(name);
  var best = null;
  var bestScore = 0;
  for (var i = 0; i < pads.length; i++) {
    if (used[pads[i].note]) continue;
    var score = padScore(pads[i].name, aliases);
    if (score !== null && (best === null || score < bestScore)) { best = pads[i]; bestScore = score; }
  }
  return best;
}

/**
 * Pure: new states with each note's pitch taken from the filled pads ({note, name}) of a
 * Drum Rack. mode "load": a note keeps its pitch while that pad is filled (saved Sets don't
 * change), the rest are mapped by name. mode "change" (kit or pads changed): all are mapped
 * by name, to the pad that fits best. Rest is never mapped. Two notes never share a pad: a
 * note with no match keeps its pitch unless another note took it, then it moves to the
 * lowest free filled pad (if there is one).
 */
function mapNotesToPads(states, pads, mode) {
  var sorted = pads.slice().sort(function (a, b) { return a.note - b.note; });
  var filled = {};
  for (var f = 0; f < sorted.length; f++) filled[sorted[f].note] = true;
  var used = {};
  var notes = states.map(function () { return null; });
  states.forEach(function (s, k) {
    if (!s.isRest && mode === "load" && filled[s.note] && !used[s.note]) { used[s.note] = true; notes[k] = s.note; }
  });
  states.forEach(function (s, k) {
    if (s.isRest || notes[k] !== null) return;
    var pad = bestPad(s.name, sorted, used);
    if (pad) { used[pad.note] = true; notes[k] = pad.note; }
  });
  if (sorted.length) {
    states.forEach(function (s, k) {
      if (s.isRest || notes[k] !== null) return;
      if (!used[s.note]) { used[s.note] = true; notes[k] = s.note; return; }
      for (var i = 0; i < sorted.length; i++) {
        if (!used[sorted[i].note]) { used[sorted[i].note] = true; notes[k] = sorted[i].note; return; }
      }
    });
  }
  return states.map(function (s, k) { return withChanges(s, notes[k] === null ? {} : { note: notes[k] }); });
}

// ---- auto-map: watching the Drum Rack after the device (Live only) --------------------

var THIS_TRACK = "this_device canonical_parent";
var KIT_SETTLE_MS = 150; // a kit load fires many changes; map once they settle
// The load window: from load until the first mapping that finds filled pads, a mapped device
// keeps its saved notes (the Rack, its pads or the data can arrive late in a heavy Set). It
// closes on that mapping; the timeout is only a backstop.
var LOAD_WINDOW_MS = 10000;
var kit = { trackId: 0, rackId: 0, signature: "", pads: [], loadWindow: false, windowTask: null, watchers: [], rackWatchers: [], padWatchers: [], settling: false, pending: {} };

function liveApi(path) { return new LiveAPI(path); }

/** Ids from a Live list reply such as ["id", 4, "id", 7]. */
function idsOf(reply) {
  var ids = [];
  for (var i = 0; i + 1 < reply.length; i += 2) if (reply[i] === "id" && Number(reply[i + 1]) > 0) ids.push(Number(reply[i + 1]));
  return ids;
}

/** Id of the first Drum Rack after this device on its track, or 0. */
function findDrumRack() {
  var self = liveApi("this_device");
  var n = liveApi(THIS_TRACK).getcount("devices");
  var seenSelf = false;
  for (var d = 0; d < n; d++) {
    var device = liveApi(THIS_TRACK + " devices " + d);
    if (Number(device.id) === Number(self.id)) { seenSelf = true; continue; }
    if (seenSelf && Number(device.get("can_have_drum_pads")) === 1) return Number(device.id);
  }
  return 0;
}

/**
 * The filled pads of a Drum Rack, read by the Rack's id (devices moving on the track don't
 * matter): [{note, name, id}] (pad index = its note). About 70 ms.
 */
function readPads(rackId) {
  var pads = [];
  var ids = idsOf(liveApi("id " + rackId).get("drum_pads"));
  for (var p = 0; p < ids.length; p++) {
    var pad = liveApi("id " + ids[p]);
    if (pad.getcount("chains") > 0) pads.push({ note: Number(pad.get("note")), name: String(pad.get("name")), id: ids[p] });
  }
  return pads;
}

/** What the mapping depends on: the Rack and each filled pad's note and name. */
function padSignature(rackId, pads) {
  var parts = [rackId];
  for (var i = 0; i < pads.length; i++) parts.push(pads[i].note + ":" + pads[i].name);
  return parts.join("|");
}

/**
 * Maps the notes from the Rack's pads (mode "load" or "change"); no Rack or no filled pad,
 * no change. A change that leaves the pads as they were (Live calling back while observers
 * are set up, whenever it does so) maps nothing. Afterwards the notes count as mapped, and
 * each filled pad's name is watched (a new sample on a pad renames it).
 * cause: "restored" = saved data came in, "kit" = the Rack or its pads changed. In both, notes
 * the device already held with these pads stay (an Undo); only the first maps without saving.
 */
function automap(mode, cause) {
  if (!kit.rackId || !followRackOn()) return;
  var pads = readPads(kit.rackId);
  var signature = padSignature(kit.rackId, pads);
  if (mode === "change" && signature === kit.signature && dev.notesMapped) return;
  // In the load window a mapped device keeps its saved notes; after it, a kit change maps by name.
  if (mode === "change" && kit.loadWindow && dev.notesMapped) mode = "load";
  kit.signature = signature;
  kit.pads = pads;
  watchPadNames(pads);
  if (!pads.length) return;
  closeLoadWindow(); // pads found and mapped: loading is over
  var key = notesKey();
  var before = cause ? heldNotes.by[key] : "";
  setDev({ unmatched: unmatchedNotes(dev.states, pads) });
  if (before === "kept") return sendMapView();
  var mapped = mapNotesToPads(dev.states, pads, mode);
  var renamed = withRenames(mapped, dev.rules, padRenames(mapped, pads));
  var states = renamed.states;
  var changed = !dev.notesMapped;
  for (var i = 0; i < states.length; i++) if (states[i].note !== dev.states[i].note || states[i].name !== dev.states[i].name) changed = true;
  heldNotes = withHeld(heldNotes, key, changed ? "mapped" : "kept");
  if (!changed) return sendMapView();
  setDev({ states: states, rules: renamed.rules, notesMapped: true });
  if (cause !== "restored" || before !== "mapped") store(); // notes don't change the sequence
  refreshUI();
}

/** Pure: for each note, true when no pad's name matches it (Rest never counts). */
function unmatchedNotes(states, pads) {
  return states.map(function (s) { return !s.isRest && !bestPad(s.name, pads, {}); });
}

/** Calls fn once changes of this kind settle (a Task per kind in Max; right away without Task). */
function afterKitSettles(kind, fn) {
  if (typeof Task === "undefined") return fn();
  if (kit.pending[kind]) kit.pending[kind].cancel();
  kit.pending[kind] = new Task(fn, this);
  kit.pending[kind].schedule(KIT_SETTLE_MS);
}

function watch(path, property, kind, onChange) {
  kit.settling = true; // Live may call back while an observer is set up: not a change
  var o = new LiveAPI(function () { if (!kit.settling) afterKitSettles(kind, onChange); }, path);
  o.property = property;
  kit.settling = false;
  return o;
}

function unwatch(list) {
  for (var i = 0; i < list.length; i++) list[i].property = "";
  return [];
}

function padsChanged() { automap("change", "kit"); }

function watchPadNames(pads) {
  kit.padWatchers = unwatch(kit.padWatchers);
  for (var i = 0; i < pads.length; i++) kit.padWatchers.push(watch("id " + pads[i].id, "name", "pads", padsChanged));
}

/** Watches the Rack's pads being filled or emptied (nothing without a Rack). */
function watchRack() {
  kit.rackWatchers = unwatch(kit.rackWatchers);
  kit.padWatchers = unwatch(kit.padWatchers);
  if (kit.rackId) kit.rackWatchers = [watch("id " + kit.rackId, "chains", "pads", padsChanged)];
}

/** Devices on the track changed: map again only if the Drum Rack itself changed. */
function devicesChanged() {
  var rackId = findDrumRack();
  if (rackId === kit.rackId) return;
  kit.rackId = rackId;
  kit.signature = "";
  watchRack();
  automap("change", "kit");
}

/** Stops every observer and wait (the device was deleted). */
function stopAutomap() {
  kit.watchers = unwatch(kit.watchers);
  kit.rackWatchers = unwatch(kit.rackWatchers);
  kit.padWatchers = unwatch(kit.padWatchers);
  for (var kind in kit.pending) if (kit.pending[kind]) kit.pending[kind].cancel();
  kit.pending = {};
  if (kit.windowTask) kit.windowTask.cancel();
  kit.loadWindow = false;
}

/** Opens the load window; the first mapping with filled pads closes it, or LOAD_WINDOW_MS. */
function openLoadWindow() {
  if (typeof Task === "undefined") return; // nothing could close it
  kit.loadWindow = true;
  if (!kit.windowTask) kit.windowTask = new Task(closeLoadWindow, this);
  kit.windowTask.schedule(LOAD_WINDOW_MS);
}

function closeLoadWindow() {
  kit.loadWindow = false;
  if (kit.windowTask) kit.windowTask.cancel();
}

/** Is the device still loading (not ready yet, or in the load window)? */
function loading() {
  return !dev.ready || kit.loadWindow;
}

/**
 * Saved data restored (a Set or preset loading, Hot-Swap, Undo): map its notes to the Rack
 * once things settle. Mapped data keeps notes whose pads are filled; data never mapped (a
 * preset meant for any kit) maps every note by name.
 * Undo and Redo bring back what the device had with this very kit: notes it kept stay as they
 * are, and notes it mapped are mapped again without saving. Saving here would put a new step
 * on top of Live's Undo history, and the next Undo would only take that one back.
 */
function mapRestored() {
  if (!dev.ready || !kit.rackId || typeof LiveAPI === "undefined") return;
  afterKitSettles("restore", function () {
    // The pads are watched, so they are as last read. Reading all 128 again stops Live for a moment.
    if (kit.signature && followRackOn() && heldNotes.by[notesKey()] === "kept") {
      setDev({ unmatched: unmatchedNotes(dev.states, kit.pads) });
      return sendMapView();
    }
    kit.signature = "";
    automap(dev.notesMapped ? "load" : "change", "restored");
  });
}

function trackId() { return Number(liveApi(THIS_TRACK).id); }

/**
 * Is this very kit read and watched already? Live reports the device as loaded again after
 * every Undo and Redo: starting over would read the whole kit, map the restored notes again
 * and save them, on top of the Undo history (see mapRestored).
 */
function alreadyFollowing() {
  return kit.signature !== "" && kit.watchers.length > 0 && kit.trackId === trackId() && kit.rackId === findDrumRack();
}

/** On load: map from the Rack, keeping saved notes whose pads are filled, then watch. */
function startAutomap() {
  if (typeof LiveAPI === "undefined") return; // not in Live (tests without a fake Live)
  try {
    if (alreadyFollowing()) return;
    stopAutomap();
    kit.trackId = trackId();
    kit.rackId = findDrumRack();
    kit.signature = "";
    openLoadWindow();
    kit.watchers = [watch(THIS_TRACK, "devices", "devices", devicesChanged)];
    watchRack();
    automap(dev.notesMapped ? "load" : "change"); // a fresh device maps by name
  } catch (e) {
    post("Seed Runner: auto-map off: " + e.message + "\n");
  }
}

/** Max calls this when the device is deleted. */
function notifydeleted() {
  stopClipTasks();
  cancelLegacyRolls(); // no slider is sent a value, nothing is stored
  leaveCopyRegistry();
  if (typeof LiveAPI === "undefined") return;
  stopAutomap();
  unwatchSelection();
  unwatchTransport();
}


// ---------------------------------------------------------------------------
// CLIP OUTPUT: the pattern as clip notes, and Write into the selected clip slot
// ---------------------------------------------------------------------------

/**
 * Pure: the pattern of `d` as Live clip notes, in beats from the clip start.
 * { length, pitches (the notes it owns: not Rest, not off), notes: [{pitch, start_time,
 * duration, velocity}] }. Rolls become extra notes inside their step; each note ends where
 * the next hit of the step starts.
 */
function clipNotes(d) {
  var stepBeats = 4 / d.division;
  var notes = [];
  var pitches = [];
  for (var s = 0; s < d.states.length; s++) {
    var st = d.states[s];
    if (!st.isRest && st.note >= 0 && pitches.indexOf(st.note) < 0) pitches.push(st.note);
  }
  for (var i = 0; i < d.sequence.length; i++) {
    var state = d.states[d.sequence[i]];
    if (!state || state.isRest || state.note < 0) continue;
    var hits = [{ frac: 0, velocity: d.velocity }];
    var graces = d.rolls[i] || [];
    for (var g = 0; g < graces.length; g++) {
      var frac = graces[g].delayFrac;
      if (frac > hits[hits.length - 1].frac && frac < 1) hits.push({ frac: frac, velocity: clamp(Math.round(d.velocity * graces[g].velScale), 1, 127) });
    }
    for (var h = 0; h < hits.length; h++) {
      var end = h + 1 < hits.length ? hits[h + 1].frac : 1;
      notes.push({
        pitch: state.note,
        start_time: (i + hits[h].frac) * stepBeats,
        duration: Math.min(d.gate, end - hits[h].frac) * stepBeats,
        velocity: hits[h].velocity
      });
    }
  }
  return { length: d.sequence.length * stepBeats, pitches: pitches, notes: notes };
}


// Live writing: with Clip on, a press of Write puts the pattern in a clip, and from then on
// every change to the playing pattern goes into that clip, until Clip goes off. The device only
// ever removes notes it wrote. This session it knows them by Live's note id (Undo and Redo keep
// ids) plus unchanged values: a note moved, resized or given a new velocity is the user's.
// After a Set loads, ids are new, and the saved record (pitch, time, length, velocity) is
// matched against the clip once.
//
// clipOut: `slots`, the record per clip slot on this track (keyed by slot index), saved with the
// Set: { hash of the pattern written, length (of the pattern), start (the clip's start marker
// then), deviceSpan (the loop and end length the device left, 0 = not the device's), created
// (the device made the clip), clipId (this session only), notes [[pitch, time in the clip,
// length, velocity], ...], at }. `target`: the slot Write would go to now ("" = none),
// `targetClip`: the id of the clip there (0 = empty), `targetError`: why there is no target.
// `live`: the clip being written { id, name, key, print (the pattern last written) } or null.
// `error`: what went wrong with the last write, until a write works or the target changes.
var clipOut = { slots: {}, target: "", targetClip: 0, targetError: "", live: null, error: "" };
var clipClaims = {}; // clip id -> { notes: { note id: [pitch, time, length, velocity] }, spans: { clip lengths the device set } }
var clipBusy = false; // the device is changing a clip: Live's callbacks about it are its own
var NOTE_TIME_EPSILON = 1e-3; // beats: note times saved with a Set may come back rounded
var NOTE_VELOCITY_EPSILON = 0.01;
var CLIP_MEMORY_SLOTS = 8; // slots remembered (the most recent Writes)
var CLIP_MEMORY_NOTES = 1024; // a Write with more notes is remembered this session only
var CLIP_CLAIMS_MAX = 20000; // note ids remembered per clip, for Undo
var CLIP_REACH = 100000; // beats either side of 1.1.1 read from a clip (all of it)
var CLIP_NAME_CHARS = 16; // what fits on the message line
var LIVE_WRITE_MS = 60; // changes closer together than this are written at once
var CLIP_SETTLE_MS = 50; // Live's callbacks come in bunches
var CLIP_STORE_MS = 500; // the record is saved once a drag rests

/**
 * A short number for a pattern print (djb2), to save with the Set instead of the print. Below
 * 2^24, so it survives being stored as a 32-bit float.
 */
function printHash(text) {
  var h = 5381;
  for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h & 0xffffff;
}

/** The pattern showing, as a comparable string (what Write would write). */
function clipPrint() {
  return JSON.stringify(clipNotes(dev));
}

/** Would a press of Write start live writing, or move it to another clip? */
function clipWaiting() {
  if (!clipOut.live) return true;
  return clipOut.target !== "" && clipOut.targetClip !== clipOut.live.id;
}

/** The message line, at most two lines: {text, kind: dim | normal | accent}. */
function clipStatus() {
  if (clipOut.error) return { text: twoLines(clipOut.error), kind: "accent" };
  if (clipOut.live) return { text: "Live in\n" + liveClipName(), kind: "normal" };
  if (clipOut.targetError) return { text: twoLines(clipOut.targetError), kind: "dim" };
  return { text: "Press Write\nto start", kind: "normal" };
}

function liveClipName() {
  var name = clipOut.live.name || "slot " + (Number(clipOut.live.key) + 1);
  return name.length > CLIP_NAME_CHARS ? name.slice(0, CLIP_NAME_CHARS - 1) + "\u2026" : name;
}

/** A message split at the space nearest its middle. */
function twoLines(text) {
  var best = -1;
  for (var i = 0; i < text.length; i++) {
    if (text.charAt(i) === " " && (best < 0 || Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2))) best = i;
  }
  return best < 0 || text.length <= CLIP_NAME_CHARS ? text : text.slice(0, best) + "\n" + text.slice(best + 1);
}

/** Runs `fn` after `ms` with the Task kept in `box` (Max may drop an unreferenced Task). */
function runSoon(box, fn, ms) {
  if (typeof Task === "undefined") return fn();
  if (box.waiting) return;
  if (!box.task) box.task = new Task(function () { box.waiting = false; fn(); }, this);
  box.waiting = true;
  box.task.schedule(ms);
}

function cancelSoon(box) {
  if (box.task) box.task.cancel();
  box.waiting = false;
}

// ---- which notes are the device's ------------------------------------------

function near(a, b) { return Math.abs(a - b) < NOTE_TIME_EPSILON; }

function claimsOf(id) {
  if (!clipClaims[id]) clipClaims[id] = { notes: {}, spans: {} };
  return clipClaims[id];
}

/** A clip note's values as the device keeps them. */
function noteValues(n) { return [n.pitch, n.start_time, n.duration, n.velocity]; }

/** Are two notes' values [pitch, time, length, velocity] the same? */
function sameValues(a, b) {
  return a[0] === b[0] && near(a[1], b[1]) && near(a[2], b[2]) && Math.abs(a[3] - b[3]) < NOTE_VELOCITY_EPSILON;
}

/** Is the clip note `n` as the device writes them (on, always playing, no velocity range)? */
function plainNote(n) {
  return !Number(n.mute) && (n.probability === undefined || Number(n.probability) === 1) && !Number(n.velocity_deviation);
}

/** Is the clip note `n` one the device wrote, unchanged since? */
function isOwnNote(n, claims) {
  var claim = claims.notes[n.note_id];
  return !!claim && plainNote(n) && sameValues(claim, noteValues(n));
}

/**
 * For each of a clip's notes `found`: is it the device's? Also one Live cut short because the
 * user drew a note of the same pitch over its end (it now ends where theirs starts).
 */
function ownFlags(found, claims) {
  var starts = {};
  for (var i = 0; i < found.length; i++) starts[timeKey(found[i].pitch, found[i].start_time)] = true;
  return found.map(function (n) {
    if (isOwnNote(n, claims)) return true;
    var claim = claims.notes[n.note_id];
    if (!claim || !(n.duration < claim[2]) || !isOwnNote(withChanges(n, { duration: claim[2] }), claims)) return false;
    var end = n.start_time + n.duration;
    for (var d = -1; d <= 1; d++) if (starts[timeKey(n.pitch, end + d * NOTE_TIME_EPSILON)]) return true;
    return false;
  });
}

function timeKey(pitch, t) { return pitch + "@" + Math.round(t / NOTE_TIME_EPSILON); }

/** Notes ([pitch, time, length, velocity] lists) by pitch and time, for findValues. */
function indexValues(list) {
  var index = {};
  for (var i = 0; i < list.length; i++) index[timeKey(list[i][0], list[i][1])] = i;
  return index;
}

/** Position in `list` (indexed by indexValues) of a note with these values, or -1. */
function findValues(list, index, values) {
  for (var d = -1; d <= 1; d++) { // a time may round to the slot next door
    var i = index[timeKey(values[0], values[1] + d * NOTE_TIME_EPSILON)];
    if (i !== undefined && sameValues(list[i], values)) return i;
  }
  return -1;
}

/** Every note in `clip`. */
function readNotes(clip, from, span) {
  return JSON.parse(String(clip.call("get_notes_extended", 0, 128, from, span))).notes || [];
}

function readAllNotes(clip) { return readNotes(clip, -CLIP_REACH, 2 * CLIP_REACH); }

/** Claims the notes of `found` whose values are in `values`; `known`: note ids to leave out. */
function claimNotes(claims, found, values, known) {
  var index = indexValues(values);
  var claimed = [];
  for (var i = 0; i < found.length; i++) {
    var v = noteValues(found[i]);
    if ((known && known[found[i].note_id]) || !plainNote(found[i]) || findValues(values, index, v) < 0) continue;
    claims.notes[found[i].note_id] = v;
    claimed.push(v);
  }
  return claimed;
}

/** Forgets the oldest note ids (lowest first) when there are too many, never one in `inClip`. */
function trimClaims(claims, inClip) {
  var ids = [];
  for (var id in claims.notes) ids.push(Number(id));
  if (ids.length <= CLIP_CLAIMS_MAX) return;
  ids.sort(function (a, b) { return b - a; });
  var kept = {};
  for (var i = 0; i < CLIP_CLAIMS_MAX / 2; i++) kept[ids[i]] = claims.notes[ids[i]];
  for (var j = 0; j < inClip.length; j++) if (claims.notes[inClip[j]]) kept[inClip[j]] = claims.notes[inClip[j]];
  claims.notes = kept;
}

/**
 * Notes saved before v0.3 have a pitch and time only. While the pattern is still the one
 * written, their length and velocity are known from it; otherwise the record can't tell an
 * edited note from the device's, and is not used.
 */
function completeOldRecords() {
  var out = clipNotes(dev);
  var hash = printHash(JSON.stringify(out));
  var slots = {};
  for (var k in clipOut.slots) {
    var e = clipOut.slots[k];
    if (!e.old) slots[k] = e;
    else if (e.hash === hash && e.notes.length === out.notes.length) {
      slots[k] = withChanges(e, { old: false, notes: e.notes.map(function (n, i) { return [n[0], n[1], out.notes[i].duration, out.notes[i].velocity]; }) });
    }
  }
  clipOut = withChanges(clipOut, { slots: slots });
}

/**
 * After a Set loads: finds the clip of every saved record now, while each is still in the slot
 * it was saved under (later a scene inserted above would hide it). A record that fits no clip
 * stays, unused.
 */
function adoptRecords() {
  completeOldRecords();
  if (typeof LiveAPI === "undefined") return;
  try {
    var slots = {};
    var tp = "";
    for (var k in clipOut.slots) {
      var e = clipOut.slots[k];
      if (!e.clipId && !tp) tp = trackPath();
      slots[k] = e.clipId || !tp ? e : entryFor(tp + " clip_slots " + k, e) || e;
    }
    clipOut = withChanges(clipOut, { slots: slots });
  } catch (err) {
    post("Seed Runner: couldn't read this track's clips: " + err.message + "\n");
  }
}

// ---- where Write goes ------------------------------------------------------

/**
 * Path of the track the device is on, also from inside a rack (a chain's parent is a rack,
 * whose parent is a chain or the track). "" if none.
 */
function trackPath() {
  var path = THIS_TRACK;
  for (var depth = 0; depth < 12; depth++) {
    var o = liveApi(path);
    if (Number(o.id) === 0) return "";
    if (String(o.type) === "Track") return String(o.unquotedpath);
    path += " canonical_parent";
  }
  return "";
}

/**
 * The slot Write goes to: the selected one if it's on this track; with none selected, the clip
 * being written, else the first empty slot here.
 */
function clipTarget() {
  var tp = trackPath();
  if (!tp) return { error: "Select a clip on this track" };
  var track = liveApi(tp);
  var selected = liveApi("live_set view highlighted_clip_slot");
  if (Number(selected.id) !== 0) {
    var path = String(selected.unquotedpath);
    if (Number(liveApi(path + " canonical_parent").id) !== Number(track.id)) return { error: "Select a clip on this track" };
    return { path: path };
  }
  if (clipOut.live) {
    var now = liveApi("id " + clipOut.live.id);
    if (Number(now.id) !== 0) return { path: String(now.unquotedpath).replace(/ clip$/, "") };
  }
  var n = track.getcount("clip_slots");
  for (var i = 0; i < n; i++) {
    var slot = tp + " clip_slots " + i;
    if (Number(liveApi(slot).get("has_clip")) === 0) return { path: liveApi(slot).unquotedpath };
  }
  return { error: "No empty slot on this track" };
}

/** Slot index in a clip slot path ("live_set tracks 2 clip_slots 5" gives "5"). */
function slotKey(path) {
  var m = /clip_slots (\d+)/.exec(String(path));
  return m ? m[1] : "";
}

/**
 * Does `clip` hold what `entry` says was written there (at least half of the notes, with their
 * values unchanged)? If so those notes are claimed: the device's from here on.
 */
function claimSaved(clip, entry) {
  if (entry.old || !entry.notes.length) return false; // nothing to know the clip by
  var found = readAllNotes(clip);
  var index = indexValues(entry.notes);
  var hits = 0;
  for (var i = 0; i < found.length; i++) if (findValues(entry.notes, index, noteValues(found[i])) >= 0) hits++;
  if (hits * 2 < entry.notes.length) return false;
  var claims = claimsOf(Number(clip.id));
  claimNotes(claims, found, entry.notes, null);
  if (entry.deviceSpan > 0) claims.spans[entry.deviceSpan] = true;
  return true;
}

/**
 * The record `entry` if the slot at `path` holds the clip it describes, else null. This session
 * the clip's id tells. With no id yet (a Set or preset loaded), or when that clip is gone
 * (deleted and brought back by Undo), the clip must hold the notes written.
 */
function entryFor(path, entry) {
  if (!entry || Number(liveApi(path).get("has_clip")) === 0) return null;
  var clip = liveApi(path + " clip");
  var id = Number(clip.id);
  if (entry.clipId === id) return entry;
  if (entry.clipId && Number(liveApi("id " + entry.clipId).id) !== 0) return null;
  return claimSaved(clip, entry) ? withChanges(entry, { clipId: id }) : null;
}

/**
 * The record of the clip in the slot at `path` (slot `key`): {entry, from (the slot it was
 * kept under)}. A clip moved to another slot this session (a scene inserted above it) is found
 * by its id.
 */
function memoryAt(path, key, slots) {
  if (Number(liveApi(path).get("has_clip")) === 0) return { entry: null, from: "" };
  var id = Number(liveApi(path + " clip").id);
  for (var k in slots) if (slots[k].clipId === id) return { entry: slots[k], from: k };
  var direct = entryFor(path, slots[key] || null);
  return direct ? { entry: direct, from: key } : { entry: null, from: "" };
}

/** `slots` with the record found by memoryAt kept under `key` (where its clip is now). */
function movedTo(slots, key, found) {
  if (!found.entry || (found.from === key && slots[key] === found.entry)) return slots;
  var out = displaced(withoutSlot(slots, found.from), key);
  out[key] = found.entry;
  return out;
}

/**
 * `slots` without `key`: a record still kept there for a clip that has moved (a scene inserted
 * above it) follows its clip to the slot it is in now.
 */
function displaced(slots, key) {
  var e = slots[key];
  var out = withoutSlot(slots, key);
  if (!e || !e.clipId) return out;
  var clip = liveApi("id " + e.clipId);
  var now = Number(clip.id) === 0 ? "" : slotKey(clip.unquotedpath);
  if (now && now !== key && !out[now]) out[now] = e;
  return out;
}

/** Slots without `key`. */
function withoutSlot(slots, key) {
  var out = {};
  for (var k in slots) if (k !== key) out[k] = slots[k];
  return out;
}

/**
 * Files every record under the slot its clip is in now: a scene inserted or deleted above moves
 * clips, and a saved Set knows a clip only by its slot. A deleted clip's record stays where it
 * was (Undo may bring the clip back), as does one now on another track, unless another clip moved there.
 */
function followSlots() {
  var moved = {};
  var gone = {};
  var changed = false;
  var track = hasRecords() ? trackPath() : "";
  for (var k in clipOut.slots) {
    var e = clipOut.slots[k];
    var clip = e.clipId ? liveApi("id " + e.clipId) : null;
    var path = clip && Number(clip.id) !== 0 ? String(clip.unquotedpath) : "";
    var now = path.indexOf(track + " clip_slots ") === 0 ? slotKey(path) : ""; // not one dragged to another track
    if (now) moved[now] = e;
    else gone[k] = e;
    if (now && now !== k) changed = true;
  }
  if (!changed) return;
  for (var g in gone) if (!moved[g]) moved[g] = gone[g];
  clipOut = withChanges(clipOut, { slots: moved });
  storeSoon();
}

function hasRecords() {
  for (var k in clipOut.slots) return true;
  return false;
}

function followSlotsSafely() {
  if (typeof LiveAPI === "undefined") return;
  try {
    followSlots();
  } catch (err) {
    post("Seed Runner: couldn't follow this track's clips: " + err.message + "\n");
  }
}

/** Brings the target, the clip being written and their records up to date with Live. */
function updateTarget() {
  if (typeof LiveAPI === "undefined") return;
  try {
    followSlots();
    var live = currentLive();
    clipOut = withChanges(clipOut, { live: live });
    var t = clipTarget();
    var key = t.error ? "" : slotKey(t.path);
    var slots = clipOut.slots;
    var clipId = 0;
    if (!t.error) {
      slots = movedTo(slots, key, memoryAt(t.path, key, slots));
      if (Number(liveApi(t.path).get("has_clip")) !== 0) clipId = Number(liveApi(t.path + " clip").id);
    }
    var moved = key !== clipOut.target || clipId !== clipOut.targetClip;
    clipOut = withChanges(clipOut, { slots: slots, target: key, targetClip: clipId, targetError: t.error || "", error: moved ? "" : clipOut.error });
    refreshRecord(clipId);
    if (live && live.id !== clipId) refreshRecord(live.id);
    watchClips(t.error ? "" : t.path, clipId, live ? live.id : 0);
  } catch (e) {
    clipOut = withChanges(clipOut, { target: "", targetClip: 0, targetError: "" });
  }
}

/** The clip being written with its name and slot now, or null if it is gone. */
function currentLive() {
  if (!clipOut.live) return null;
  var clip = liveApi("id " + clipOut.live.id);
  if (Number(clip.id) === 0) return null;
  return withChanges(clipOut.live, { name: clipName(clip), key: slotKey(clip.unquotedpath) });
}

function clipName(clip) {
  var name = clip.get("name");
  return String(name instanceof Array ? name.join(" ") : name === undefined || name === null ? "" : name);
}

/** The record of a clip follows an Undo or an edit there: it lists the device's notes it holds now. */
function refreshRecord(clipId) {
  for (var k in clipOut.slots) {
    var e = clipOut.slots[k];
    if (!clipId || e.clipId !== clipId) continue;
    var claims = claimsOf(clipId);
    var found = readAllNotes(liveApi("id " + clipId));
    var flags = ownFlags(found, claims);
    var own = found.filter(function (n, i) { return flags[i]; }).map(noteValues);
    if (JSON.stringify(own) === JSON.stringify(e.notes)) return;
    clipOut = withChanges(clipOut, { slots: withChanges(clipOut.slots, {}) });
    clipOut.slots[k] = withChanges(e, { notes: own });
    return storeSoon();
  }
}

var settleBox = {};

/** Live's selected slot, or a clip watched, changed: the Write look follows. */
function selectionChanged() {
  if (clipBusy || (!dev.clipMode && !hasRecords())) return;
  runSoon(settleBox, function () {
    if (!dev.clipMode) return followSlotsSafely(); // Clip going on looks at the rest again
    var before = clipLook();
    updateTarget();
    if (clipLook() !== before) outlet(OUT_DISPLAY, "refresh");
  }, CLIP_SETTLE_MS);
}

/** What the Write button and the message line show, as a comparable string. */
function clipLook() {
  return (clipWaiting() ? "waiting " : "") + clipStatus().text;
}

var clipWatchers = [];
var slotWatcher = { key: "", apis: [] };

/**
 * Watches the target slot gaining or losing a clip, and the clip there and the one being
 * written being edited or renamed (an Undo of a write, a clip dropped over it).
 */
function watchClips(path, clipId, liveId) {
  var key = path || liveId ? path + "|" + clipId + "|" + liveId : "";
  if (key === slotWatcher.key) return;
  stopSlotWatcher();
  slotWatcher = { key: key, apis: [] };
  var settingUp = true;
  var apis = [];
  var watchProp = function (target, prop) {
    var o = new LiveAPI(function () { if (!settingUp) selectionChanged(); }, target);
    o.property = prop;
    apis.push(o);
  };
  if (path) watchProp(path, "has_clip");
  var ids = liveId && liveId !== clipId ? [clipId, liveId] : [clipId];
  for (var i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    watchProp("id " + ids[i], "notes");
    watchProp("id " + ids[i], "name");
  }
  settingUp = false;
  slotWatcher = { key: key, apis: apis };
}

function stopSlotWatcher() {
  for (var i = 0; i < slotWatcher.apis.length; i++) slotWatcher.apis[i].property = "";
  slotWatcher = { key: "", apis: [] };
}

function unwatchSelection() {
  for (var i = 0; i < clipWatchers.length; i++) clipWatchers[i].property = "";
  clipWatchers = [];
  stopSlotWatcher();
}

/**
 * Watches Live's selected clip slot (Live only). Live can't observe highlighted_clip_slot
 * itself; choosing a slot changes the selected scene or track, which it can (spike, 11.0.12).
 */
function watchSelection() {
  if (typeof LiveAPI === "undefined") return;
  unwatchSelection();
  var props = ["selected_scene", "selected_track"];
  for (var i = 0; i < props.length; i++) {
    var o = new LiveAPI(function () { selectionChanged(); }, "live_set view");
    o.property = props[i];
    clipWatchers.push(o);
  }
  selectionChanged();
}

// ---- writing ---------------------------------------------------------------

/** Shows the slot at `path` as selected in Live (a new clip is selected, as after a click). */
function selectSlot(path) {
  liveApi("live_set view").set("highlighted_clip_slot", "id", Number(liveApi(path).id));
}

var clipWrites = 0; // counts Writes, to keep only the most recent slots

function newestWrite(slots) {
  var at = 0;
  for (var k in slots) at = Math.max(at, slots[k].at);
  return at;
}

/**
 * Saved records with this session's Writes (entries that know their clip's id) kept over them.
 * The CLIP_MEMORY_SLOTS most recent are kept.
 */
function withSessionWrites(saved, session) {
  var merged = {};
  for (var k in saved) merged[k] = saved[k];
  for (var s in session) if (session[s].clipId) merged[s] = session[s];
  var keys = [];
  for (var m in merged) keys.push(m);
  keys.sort(function (a, b) { return merged[b].at - merged[a].at; });
  var out = {};
  for (var j = 0; j < keys.length && j < CLIP_MEMORY_SLOTS; j++) out[keys[j]] = merged[keys[j]];
  return out;
}

/** `from` with `key` set to `entry`, keeping the CLIP_MEMORY_SLOTS most recent. */
function rememberSlot(from, key, entry) {
  var keys = [];
  var slots = {};
  for (var k in from) if (k !== key) keys.push(k);
  keys.sort(function (a, b) { return from[b].at - from[a].at; });
  for (var j = 0; j < keys.length && j < CLIP_MEMORY_SLOTS - 1; j++) slots[keys[j]] = from[keys[j]];
  slots[key] = entry;
  return slots;
}

/**
 * The pattern's notes, from `start`, that fit around the user's notes (`users`: lists of clip
 * notes by pitch). Live cuts or deletes a note when another of its pitch is added over it, so a
 * device note never overlaps one of theirs: it is left out if it would start on or inside it,
 * and ends where theirs begins.
 */
function fitNotes(notes, start, users) {
  var out = [];
  for (var i = 0; i < notes.length; i++) {
    var t = start + notes[i].start_time;
    var end = t + notes[i].duration;
    var theirs = users[notes[i].pitch] || [];
    for (var u = 0; u < theirs.length && end > t; u++) {
      var from = theirs[u].start_time;
      var to = from + theirs[u].duration;
      if (from < t + NOTE_TIME_EPSILON) { if (to > t + NOTE_TIME_EPSILON || near(from, t)) end = t; } else if (from < end) end = from;
    }
    if (end - t > NOTE_TIME_EPSILON) out.push([notes[i].pitch, t, end - t, notes[i].velocity]);
  }
  return out;
}

/** What to change in a clip holding `found` so the device's notes are `notes` from `start`. */
function planNotes(found, claims, notes, start) {
  var own = [];
  var ownIds = [];
  var users = {};
  var flags = ownFlags(found, claims);
  for (var i = 0; i < found.length; i++) {
    var n = found[i];
    if (flags[i]) {
      own.push(noteValues(n));
      ownIds.push(n.note_id);
    } else if (users[n.pitch]) users[n.pitch].push(n);
    else users[n.pitch] = [n];
  }
  var wanted = fitNotes(notes, start, users);
  var index = indexValues(own);
  var keep = {};
  var add = [];
  for (var w = 0; w < wanted.length; w++) {
    var at = findValues(own, index, wanted[w]);
    if (at < 0) add.push(wanted[w]);
    else keep[at] = true;
  }
  return {
    add: add,
    remove: ownIds.filter(function (id, k) { return !keep[k]; }),
    kept: own.filter(function (v, k) { return keep[k]; }),
    keptIds: ownIds.filter(function (id, k) { return keep[k]; })
  };
}

function noteDict(v) { return { pitch: v[0], start_time: v[1], duration: v[2], velocity: v[3] }; }

/** Adds `values` to `clip` and claims them; returns them as Live stored them. */
function addOwnNotes(clip, claims, values, found) {
  if (!values.length) return [];
  clip.call("add_new_notes", { notes: values.map(noteDict) });
  var known = {};
  for (var i = 0; i < found.length; i++) known[found[i].note_id] = true;
  var from = values[0][1];
  var to = from;
  for (var j = 0; j < values.length; j++) {
    from = Math.min(from, values[j][1]);
    to = Math.max(to, values[j][1]);
  }
  return claimNotes(claims, readNotes(clip, from - 1, to - from + 2), values, known);
}

/**
 * Makes the clip long enough for a pattern of `length` beats after its start marker. A clip the
 * device made is also shortened to a shorter pattern, only while its loop and end are as the
 * device left them (a clip lengthened by hand keeps its length). With `keep`, nothing changes.
 * `before`: the clip's record or null, `found`: its notes. Returns the device's span.
 */
function fitClip(clip, claims, length, start, before, found, keep) {
  var loopStart = Number(clip.get("loop_start"));
  var endSpan = Number(clip.get("end_marker")) - start;
  var loopSpan = Number(clip.get("loop_end")) - loopStart;
  var asLeft = !!before && near(loopSpan, endSpan) && (near(before.deviceSpan, loopSpan) || undoneSpan(claims, loopSpan, start + before.length, found));
  if (keep) return asLeft ? loopSpan : 0;
  var lengthened = endSpan < length || loopSpan < length;
  var shrunk = asLeft && before.created && !lengthened && length < loopSpan;
  if (endSpan < length) clip.set("end_marker", start + length);
  if (loopSpan < length || shrunk) clip.set("loop_end", loopStart + length); // loop first: the end may not pass it
  if (shrunk) clip.set("end_marker", start + length);
  if (!asLeft) return 0; // its length was set by hand
  if (!lengthened && !shrunk) return loopSpan;
  var loopNow = Number(clip.get("loop_end")) - loopStart;
  if (!near(loopNow, Number(clip.get("end_marker")) - start)) return 0;
  claims.spans[loopNow] = true;
  return loopNow;
}

/**
 * Did an Undo give the clip back a longer span the device once set? Then the device's notes past
 * `end`, where the last pattern written ended, are back too. Without them the user set it.
 */
function undoneSpan(claims, span, end, found) {
  var known = false;
  for (var s in claims.spans) if (near(Number(s), span)) known = true;
  return known && ownFlags(found, claims).some(function (own, i) { return own && found[i].start_time > end - NOTE_TIME_EPSILON; });
}

/**
 * Brings `clip` to the pattern `out` (from clipNotes), from the clip's start marker; returns its
 * record. `before`: its record until now, or null. Only the device's own notes are removed, and
 * only those that differ: a clip that already holds the pattern is not touched (Redo stays).
 * `following`: a live change, not a press of Write. The clip's length then changes only with the
 * pattern's, so a loop shortened by hand stays.
 */
function writeIntoClip(clip, out, before, following) {
  var id = Number(clip.id);
  var claims = claimsOf(id);
  var start = Number(clip.get("start_marker"));
  var created = !!before && before.created;
  var sameLength = !!before && near(before.length, out.length) && near(before.start, start);
  var found = readAllNotes(clip);
  var span = fitClip(clip, claims, out.length, start, before, found, following && sameLength);
  var plan = planNotes(found, claims, out.notes, start);
  if (plan.remove.length) clip.call.apply(clip, ["remove_notes_by_id"].concat(plan.remove));
  var added = addOwnNotes(clip, claims, plan.add, found);
  trimClaims(claims, plan.keptIds);
  return { hash: printHash(JSON.stringify(out)), length: out.length, start: start, deviceSpan: span, created: created, clipId: id, notes: plan.kept.concat(added), at: ++clipWrites };
}

/** Makes a clip of `length` beats in the empty slot at `path`; returns a first record for it. */
function createClip(path, length) {
  liveApi(path).call("create_clip", length);
  var fresh = liveApi(path + " clip");
  var id = Number(fresh.id);
  if (id === 0) throw new Error("Live made no clip");
  fresh.set("name", "Runner " + dev.activeSeed);
  selectSlot(path);
  claimsOf(id).spans[length] = true;
  return { created: true, clipId: id, length: length, start: 0, deviceSpan: length };
}

var writeBox = {};
var liveBox = {};
var storeBox = {};

function storeSoon() { runSoon(storeBox, storeRecords, CLIP_STORE_MS); }

/** After an Undo the records are what the restored data says: nothing to save. */
function storeRecords() {
  if (!dataLegacy && sameData(serialize(), lastStored.split(" "))) return;
  store();
}

/** Pure: is it the same saved data? Numbers may come back from Max a little rounded. */
function sameData(a, b) {
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) {
    if (String(a[i]) !== String(b[i]) && !(Math.abs(Number(a[i]) - Number(b[i])) < 1e-5)) return false;
  }
  return true;
}

/**
 * write <1>: from the Write button (0 = release). Only in Clip mode. Deferred a moment in Max:
 * a press from automation or Push arrives as a Live notification, and Live refuses changes
 * made from inside one.
 */
function write(v) {
  if (toInt(v, 1) === 0 || !dev.clipMode || typeof LiveAPI === "undefined") return;
  runSoon(writeBox, writeNow, 0);
}

/** Write pressed: the pattern goes into the selected clip, and live writing with it. */
function writeNow() {
  if (!dev.clipMode) return;
  cancelSoon(liveBox);
  clipBusy = true;
  try {
    var target = clipTarget();
    if (target.error) clipOut = withChanges(clipOut, { error: target.error });
    else writeToSlot(target.path);
  } catch (e) {
    writeFailed(e);
  }
  clipBusy = false;
  updateTarget();
  applyClipUI();
  sendPatternView();
}

function writeToSlot(path) {
  var key = slotKey(path);
  var out = clipNotes(dev);
  var found = memoryAt(path, key, clipOut.slots);
  var before = Number(liveApi(path).get("has_clip")) === 0 ? createClip(path, out.length) : found.entry;
  var clip = liveApi(path + " clip");
  var entry = writeIntoClip(clip, out, before, false);
  var slots = displaced(found.entry ? withoutSlot(clipOut.slots, found.from) : clipOut.slots, key);
  clipOut = withChanges(clipOut, {
    slots: rememberSlot(slots, key, entry), error: "", target: key, targetClip: entry.clipId,
    live: { id: entry.clipId, name: clipName(clip), key: key, print: JSON.stringify(out) }
  });
  store(); // the record of what was written is saved with the Set
}

function writeFailed(e) {
  post("Seed Runner: Write failed: " + e.message + "\n");
  clipOut = withChanges(clipOut, { error: "Write failed" });
}

/** The playing pattern may have changed: the clip being written follows in a moment. */
function patternTouched() {
  if (!clipOut.live || !dev.clipMode || !dev.ready) return;
  runSoon(liveBox, writeLive, LIVE_WRITE_MS);
}

/** Brings the clip being written to the playing pattern, if it changed since the last write. */
function writeLive() {
  var live = clipOut.live;
  if (!live || !dev.clipMode) return;
  var out = clipNotes(dev);
  var print = JSON.stringify(out);
  if (print === live.print) return;
  var before = clipLook();
  clipBusy = true;
  try {
    var clip = liveApi("id " + live.id);
    if (Number(clip.id) === 0) clipOut = withChanges(clipOut, { live: null });
    else {
      var key = slotKey(clip.unquotedpath);
      var found = memoryAt(String(clip.unquotedpath).replace(/ clip$/, ""), key, clipOut.slots);
      var entry = writeIntoClip(clip, out, found.entry, true);
      var slots = movedTo(clipOut.slots, key, found);
      clipOut = withChanges(clipOut, { slots: rememberSlot(slots, key, entry), error: "", live: withChanges(live, { print: print, key: key }) });
      storeSoon();
    }
  } catch (e) {
    writeFailed(e);
  }
  clipBusy = false;
  if (!clipOut.live) updateTarget();
  if (clipLook() === before) return;
  applyClipUI();
  sendPatternView();
}

/** clipmode <0|1>: from the Clip toggle. On = the device is silent and waits for Write; off ends live writing. */
function clipmode(v) {
  var on = toInt(v, 0) !== 0;
  if (!on) {
    cancelSoon(liveBox);
    cancelSoon(writeBox);
    clipOut = withChanges(clipOut, { live: null, error: "" });
  }
  setDev({ clipMode: on });
  if (on) updateTarget();
  applyClipUI();
  sendPatternView();
}

/** The device is being deleted: nothing may act on it, or on a clip, any more. */
function stopClipTasks() {
  cancelSoon(writeBox);
  cancelSoon(liveBox);
  cancelSoon(settleBox);
  cancelSoon(storeBox);
  cancelSoon(restBox);
}

/** Write button look and the message line (UI thread only). */
function applyClipUI() {
  if (!self.patcher) return;
  var writeButton = findLive("Write");
  var waiting = dev.clipMode && clipWaiting();
  if (writeButton) {
    setButtonText(writeButton, !dev.clipMode ? COLOR_DIM : waiting ? COLOR_ACCENT : COLOR_TEXT);
    setOutline("face_write", waiting);
  }
  var line = self.patcher.getnamed("ui_lbl_clipmsg");
  if (line) {
    var st = clipStatus();
    line.message("hidden", dev.clipMode ? 0 : 1);
    line.message("set", st.text);
    setColor(line, "textcolor", st.kind === "accent" ? COLOR_ACCENT : st.kind === "dim" ? COLOR_DIM : COLOR_TEXT);
  }
}

// ---------------------------------------------------------------------------
// MESSAGE HANDLERS (Max calls the global function named like the message)
// ---------------------------------------------------------------------------

/** From [live.thisdevice]: device fully loaded, live.* values restored. */
function loaded() {
  setDev({ ready: true });
  readStatesParam();
  retimeClock();
  regenerateWith(dev.seeded ? dev.seed : randomSeed());
  adoptRecords();
  if (dev.clipMode) updateTarget();
  refreshUI();
  legacyRollsLoaded();
  startAutomap();
  watchSelection();
  watchTransport();
}

/**
 * init: back to the factory state (states, matrix, rules, every knob).
 * Playback state (ready, tempo, clock position) is kept so the device keeps playing.
 */
function init() {
  var keep = { ready: dev.ready, clipMode: dev.clipMode, tempo: dev.tempo, lastAbsStep: clockLastStep((CLOCK_RES * 4) / 16), lastTicks: dev.lastTicks, originTicks: dev.originTicks, playMs: dev.playMs, playAt: dev.playAt, playGapMs: dev.playGapMs, playLoopBeats: dev.playLoopBeats, frameBar: dev.frameBar, frameBarStart: dev.frameBarStart, frameBarTicks: dev.frameBarTicks, lastTickMs: dev.lastTickMs, lastEarly: dev.lastEarly, lastStepTicks: dev.lastStepTicks, lastLead: dev.lastLead, tickCount: dev.tickCount, page: dev.page, showPattern: dev.showPattern, showEdit: dev.showEdit };
  dev = withChanges(defaultDev(), keep);
  cancelLegacyRolls();
  freedSlots = {};
  movedNotes = {};
  rollRaw = dev.rollParams.map(function (c) { return c * 100; }); // the sliders are set to these
  regenerateWith(dev.seed);
  store();
  retimeClock();
  pushLiveDefaults();
  var entry = self.patcher ? self.patcher.getnamed("rule_entry") : null;
  if (entry) entry.message("clear");
  refreshUI();
  if (kit.rackId) automap("change"); // Reset: the factory notes, mapped from the Rack
}

/** Show the defaults on the live.* controls without making them send (set = no output). */
function pushLiveDefaults() {
  if (!self.patcher) return;
  var byName = {};
  var obj = self.patcher.firstobject;
  while (obj) {
    if (String(obj.maxclass).indexOf("live.") === 0) {
      var ln = liveLongName(obj);
      if (ln) byName[ln] = obj;
    }
    obj = obj.nextobject;
  }
  for (var i = 0; i < LIVE_DEFAULTS.length; i++) {
    var target = byName[LIVE_DEFAULTS[i][0]];
    if (target) target.message("set", LIVE_DEFAULTS[i][1]);
  }
}

function liveLongName(obj) {
  try {
    var v = obj.getattr("_parameter_longname");
    return v instanceof Array ? v.join(" ") : String(v || "");
  } catch (e) {
    return "";
  }
}

function refreshui() {
  refreshUI();
}

function regenerate() {
  regenerateWith(dev.seeded ? dev.seed : randomSeed());
  refreshUI();
}

/** New random seed. Sent to the seed live.numbox, which sends `seed` back. */
function dice() {
  outlet(OUT_DISPLAY, "seedui", randomSeed());
}

function seed(v) {
  setDev({ seed: clamp(toInt(v, dev.seed), 0, LIMITS.maxSeed) });
  // matches prototype dice/seed behavior: a new seed always regenerates
  if (dev.ready) regenerate();
}

/**
 * seeded 0|1 (Lock). Unlocking changes nothing now: new seeds start at the next loop.
 * Locking keeps the seed that is playing ("catch a good loop"), so nothing needs applying.
 */
function seeded(v) {
  var on = toInt(v, 1) !== 0;
  if (on && !dev.seeded) setDev({ seeded: true, seed: dev.activeSeed });
  else setDev({ seeded: on });
  refreshUI();
}

function steps(v) {
  setDev({ steps: clamp(toInt(v, dev.steps), LIMITS.minSteps, LIMITS.maxSteps) });
  paramsChanged();
}

/** 1-based from the UI. */
function start(v) {
  setDev(withSlots({ startSlot: clamp(toInt(v, 1) - 1, 0, LIMITS.maxStates - 1) }));
  paramsChanged();
}


function density(v) {
  setDev({ density: clamp(toNum(v, 0), -1, 1) });
  paramsChanged();
}

function stickiness(v) {
  setDev({ stickiness: clamp(toNum(v, 0), -1, 1) });
  paramsChanged();
}

function autoregen(v) {
  setDev({ autoRegen: toInt(v, 0) !== 0 });
  if (dev.autoRegen && dev.dirty && dev.ready) regenerate(); // turning Auto on applies waiting edits
  applyStates();
  sendPatternView();
}

function velocity(v) {
  setDev({ velocity: clamp(toInt(v, 100), 1, 127) });
}

function gate(v) {
  setDev({ gate: clamp(toNum(v, 0.5), 0.01, 1) });
}

/** Step size as note division: 4, 8, 16 or 32. Also retimes the [metro]. */
function rate(v) {
  var d = toInt(v, 16);
  if (!DIVISIONS[d]) {
    post("markov.js: rate must be 4, 8, 16 or 32\n");
    return;
  }
  // The step the last tick was, in the new size: the next tick plays the step it falls on.
  var lastStep = clockLastStep((CLOCK_RES * 4) / d);
  setDev({ division: d, lastAbsStep: lastStep });
  retimeClock();
}

/** Keep [metro] interval and grid quantize equal to the step division. */
function retimeClock() {
  outlet(OUT_CLOCK, "interval", DIVISIONS[dev.division]);
  outlet(OUT_CLOCK, "quantize", DIVISIONS[dev.division]);
}

/** [live.menu] index 0..3 -> 4/8/16/32. */
function ratemenu(v) {
  rate([4, 8, 16, 32][clamp(toInt(v, 2), 0, 3)]);
}

// ---- matrix -----------------------------------------------------------------

function cell(r, c, v) {
  r = toInt(r, -1);
  c = toInt(c, -1);
  var n = dev.matrix.length;
  var val = toNum(v, NaN);
  if (r < 0 || r >= n || c < 0 || c >= n || !(val >= 0)) return;
  setDev({ matrix: replaceAt(dev.matrix, r, replaceAt(dev.matrix[r], c, val)) });
  structureChanged();
}

/**
 * setrow <r> <w0> <w1> ...: a whole row from the Chance page (dragged bars). Stored as given;
 * rows are scaled when the pattern is built. Ignored unless it has one weight per drum, all
 * numbers >= 0, and not all zero.
 */
function setrow(r) {
  var values = arrayfromargs(arguments).slice(1);
  var row = toInt(r, -1);
  var n = dev.states.length;
  if (row < 0 || row >= n || values.length !== n) return;
  var weights = [];
  var total = 0;
  for (var i = 0; i < n; i++) {
    var w = typeof values[i] === "number" ? values[i] : parseFloat(values[i]);
    if (!isFinite(w) || w < 0) return;
    weights.push(w);
    total += w;
  }
  if (total <= 0) return;
  setDev({ matrix: replaceAt(dev.matrix, row, weights) });
  structureChanged();
}

function normalize() {
  setDev({ matrix: normalizeMatrix(dev.matrix) });
  structureChanged();
}

function normalizerow(r) {
  r = toInt(r, -1);
  if (r < 0 || r >= dev.matrix.length) return;
  setDev({ matrix: replaceAt(dev.matrix, r, normalizeRow(dev.matrix[r])) });
  structureChanged();
}

// ---- states -----------------------------------------------------------------

/** numstates <n>: from the Notes box. */
function numstates(v) {
  var before = dev.states.length;
  setNoteCount(v);
  clearRolls(before, dev.states.length);
}

var RESTORE_MS = 500; // controls that come with a preset or an Undo arrive within this
var restoredAt = 0;
var statesParam = null; // the "States" parameter's value as Live last sent it

/**
 * statesparam <n>: the hidden "States" parameter (automation, MIDI mapping, presets). It is not
 * told when a note is removed or an Undo brings one back (see refreshUI), so its value can be
 * an old one: only a change counts, and never one that came with saved data.
 */
function statesparam(v) {
  var n = toInt(v, -1);
  var changed = statesParam !== null && n !== statesParam;
  statesParam = n;
  if (changed && dev.ready && new Date().getTime() - restoredAt > RESTORE_MS) setNoteCount(n);
}

/** What the "States" parameter holds once the device is loaded, if Live never sent it. */
function readStatesParam() {
  var param = findLive("States");
  if (statesParam === null && param && param.getvalueof) statesParam = toInt(param.getvalueof(), -1);
}

function setNoteCount(v) {
  // While the device loads, the saved note list (pattr) is the truth: a stale count would
  // drop notes.
  if (!dev.ready) return;
  var target = clamp(toInt(v, dev.states.length), LIMITS.minStates, LIMITS.maxStates);
  var states = dev.states;
  var matrix = dev.matrix;
  while (states.length < target) {
    states = states.concat([uniqueDefaultState(states)]);
    matrix = addStateToMatrix(matrix);
  }
  while (states.length > target) {
    matrix = removeStateFromMatrix(matrix, states.length - 1);
    states = states.slice(0, states.length - 1);
  }
  if (states === dev.states) return;
  keepStart();
  setDev(withSlots({ states: enforceOneRest(states), matrix: matrix }));
  // old indices are invalid now: always regenerate (prototype behavior)
  storeWhenRested(); // an Undo may send the count just before the notes it belongs to
  regenerate();
}

/** Before the count changes: Start stays on its note, also where its own slot's note was removed. */
function keepStart() {
  if (dev.slots[dev.startIndex] === dev.startSlot) return;
  setDev({ startSlot: dev.slots[dev.startIndex] });
  var param = findLive("Start");
  if (param) param.message("set", dev.startSlot + 1);
}

var freedSlots = {}; // slots whose note was removed: the knob still holds its roll

/**
 * A note added with the Notes box that gets a removed note's knob starts without a roll. Not one
 * that comes with a parameter: a preset's rolls may have arrived before its count. A slot out of its plain
 * place is a removed note's too (the Set was opened again since).
 */
function clearRolls(from, to) {
  for (var row = from; row < to; row++) {
    var slot = dev.slots[row];
    if (slot === row && !freedSlots.hasOwnProperty(String(slot))) continue;
    freedSlots = withoutKey(freedSlots, slot);
    if (!dev.rollChance[row]) continue;
    setDev(withSlots({ rollParams: replaceAt(dev.rollParams, slot, 0) }));
    var knob = findLive("Roll " + (slot + 1));
    if (knob) knob.message("float", 0);
  }
}

function uniqueDefaultState(states) {
  var s = defaultStateAt(states.length);
  var taken = states.map(function (x) {
    return x.name.toLowerCase();
  });
  var name = s.name;
  var k = 2;
  while (taken.indexOf(name.toLowerCase()) >= 0) name = s.name + k++;
  var hasRest = restIndexOf(states) >= 0;
  return { name: name, note: s.isRest && hasRest ? DEFAULT_NOTE_FALLBACK : s.note, isRest: s.isRest && !hasRest };
}

/** statename i <name>   (also accepts [textedit]'s "text <name>" form) */
function statename(i) {
  var args = arrayfromargs(arguments).slice(1);
  if (args[0] === "text") args = args.slice(1);
  i = toInt(i, -1);
  if (i < 0 || i >= dev.states.length || args.length === 0) return;
  var name = sanitizeName(args.join("_")).slice(0, MAX_NAME_LENGTH);
  for (var k = 0; k < dev.states.length; k++) {
    if (k !== i && dev.states[k].name.toLowerCase() === name.toLowerCase()) {
      post("markov.js: state name '" + name + "' already used\n");
      refreshUI();
      return;
    }
  }
  movedNotes = withoutKey(movedNotes, i); // a typed name wins over the pad's
  // Rules follow their note, as they do when auto-map renames it.
  var renamed = withRenames(dev.states, dev.rules, [{ index: i, from: dev.states[i].name, to: name }]);
  setDev({ states: renamed.states, rules: renamed.rules });
  store();
  refreshUI();
}

function statenote(i, v) {
  i = toInt(i, -1);
  if (i < 0 || i >= dev.states.length) return;
  var note = clamp(toInt(v, 36), -1, 127);
  if (note === dev.states[i].note) return;
  setDev({ states: replaceAt(dev.states, i, withChanges(dev.states[i], { note: note })) });
  movedNotes = withoutKey(movedNotes, i);
  movedNotes[i] = note;
  storeWhenRested(); // note mapping does not change the sequence
  sendMapView(); // the view shows the number and its name
}

/** Only one rest state: setting one clears the others. */
function staterest(i, v) {
  i = toInt(i, -1);
  if (i < 0 || i >= dev.states.length) return;
  var on = toInt(v, 0) !== 0;
  var states = dev.states.map(function (s, k) {
    if (k === i) return withChanges(s, { isRest: on });
    return on && s.isRest ? withChanges(s, { isRest: false }) : s;
  });
  setDev({ states: states });
  structureChanged();
}

// ---- roll layer -------------------------------------------------------------

/** rollchance <i> <0..100>: from Roll control i (percent). */
function rollchance(i, v) {
  i = toInt(i, -1);
  if (i < 0 || i >= LIMITS.maxStates) return;
  var raw = toNum(v, 0);
  var percent = legacyRollValue(i, raw);
  rollRaw = replaceAt(rollRaw, i, raw);
  setDev(withSlots({ rollParams: replaceAt(dev.rollParams, i, clamp(percent / 100, 0, 1)) }));
  recomputeRolls();
  var view = ui("map_view");
  var row = dev.slots.indexOf(i);
  if (view) view.message("roll", row, rollPercent(row)); // only the knob: automation moves it often
  // Old data that converted nothing is still old: save it as new before a 1 % or less counts.
  if (dataLegacy && !legacyRolls && raw > 0 && raw <= 1) store();
}

function rollcount(v) {
  setDev({ roll: withChanges(dev.roll, { count: clamp(toInt(v, 1), 1, LIMITS.maxRollCount) }) });
  recomputeRolls();
}

/** 0..0.95 of the step length. */
function rolloffset(v) {
  setDev({ roll: withChanges(dev.roll, { offset: clamp(toNum(v, 0.5), 0, 0.95) }) });
  recomputeRolls();
}

function rollvel(v) {
  setDev({ roll: withChanges(dev.roll, { velScale: clamp(toNum(v, 0.55), 0.05, 1) }) });
  recomputeRolls();
}

// ---- step-weight rules ------------------------------------------------------

/** rule <free text>. Also bound to "text" so a [textedit] can connect directly. */
function rule() {
  var text = arrayfromargs(arguments).join(" ");
  if (dev.rules.length >= LIMITS.maxRules) {
    post("markov.js: max " + LIMITS.maxRules + " rules\n");
    return;
  }
  var res = parseRuleText(text);
  if (!res.ok) {
    post("markov.js: rule rejected: " + res.error + "\n");
    return;
  }
  var known = resolveRules([res.rule], dev.states).length > 0;
  if (!known) post("markov.js: warning: no state named '" + res.rule.state + "', rule kept but inactive\n");
  // Select the rule just added, so the menu shows it.
  setDev({ rules: dev.rules.concat([res.rule]), ruleSel: dev.rules.length });
  structureChanged();
}

function text() {
  rule.apply(this, arrayfromargs(arguments));
}

/** Clamp a selection index into the rule list (0 when the list is empty). */
function clampRuleSel(i, count) {
  return count > 0 ? clamp(i, 0, count - 1) : 0;
}

/** selectrule <index 0-based>: from [umenu rules_menu] outlet 0. */
function selectrule(i) {
  setDev({ ruleSel: clampRuleSel(toInt(i, 0), dev.rules.length) });
  applyVisibility(); // Every / from show only for an Every rule
  sendRulesView();
  sendPatternView();
}

var DEFAULT_RULE = { type: "mod", n: 4, k: 0, multiplier: 2 };

/** ruleadd: from the Rules view's Add button. A new rule on the first drum, selected. */
function ruleadd() {
  if (dev.rules.length >= LIMITS.maxRules) {
    post("markov.js: max " + LIMITS.maxRules + " rules\n");
    return;
  }
  var drum = dev.states[0];
  for (var i = 0; i < dev.states.length; i++) {
    if (!dev.states[i].isRest) {
      drum = dev.states[i];
      break;
    }
  }
  var added = withChanges(DEFAULT_RULE, { state: drum.name });
  setDev({ rules: dev.rules.concat([added]), ruleSel: dev.rules.length });
  structureChanged();
  sendRulesView();
}

function replaceRule(i, res) {
  if (!res.ok) {
    post("markov.js: rule edit rejected: " + res.error + "\n");
    sendRulesView(); // put the view back on the stored rule
    return;
  }
  setDev({ rules: replaceAt(dev.rules, i, res.rule), ruleSel: i });
  structureChanged();
  sendRulesView();
}

/** ruleedit <index> <rule json>: from the Rules view's editor. */
function ruleedit(i) {
  var idx = toInt(i, -1);
  if (idx < 0 || idx >= dev.rules.length) return;
  var raw;
  try {
    raw = JSON.parse(arrayfromargs(arguments).slice(1).join(" "));
  } catch (e) {
    post("markov.js: rule edit rejected: bad JSON (" + e.message + ")\n");
    sendRulesView();
    return;
  }
  replaceRule(idx, ruleFromInput(raw));
}

/**
 * patternclick <drum name> <step>: a click on the Pattern grid while the Rules page is open.
 * The selected rule moves to that drum (keeping its steps, plus the clicked one) or, on its
 * own drum, the clicked step toggles. Step 0 is the start drum and never changes.
 */
function patternclick(name, step) {
  if (!dev.showEdit || PAGE_NAMES[dev.page] !== "rules" || !dev.rules.length) return;
  var t = toInt(step, 0);
  if (t <= 0 || t >= dev.sequence.length) return;
  var sel = clampRuleSel(dev.ruleSel, dev.rules.length);
  var r = dev.rules[sel];
  var drum = sanitizeName(name);
  if (drum.toLowerCase() === r.state.toLowerCase()) {
    replaceRule(sel, ruleFromInput(toggleRuleStep(r, t, dev.sequence.length)));
    return;
  }
  var moved = withChanges(r, { state: drum });
  if (ruleStepList(moved, dev.sequence.length).indexOf(t) < 0) moved = toggleRuleStep(moved, t, dev.sequence.length);
  replaceRule(sel, ruleFromInput(moved));
}

/**
 * removerule            removes the rule selected in the menu
 * removerule <index>    removes that rule (0-based)
 */
function removerule() {
  var i = arguments.length ? toInt(arguments[0], -1) : dev.ruleSel;
  if (i < 0 || i >= dev.rules.length) return;
  var rest = dev.rules.filter(function (_, k) {
    return k !== i;
  });
  setDev({ rules: rest, ruleSel: clampRuleSel(i, rest.length) });
  structureChanged();
}

function clearrules() {
  setDev({ rules: [], ruleSel: 0 });
  structureChanged();
}

// ---- clock ------------------------------------------------------------------

/**
 * pos bars beats units resolution tempo tsnum tsden   (from [transport])
 * Position in one frame built from Live's bar numbers, which count true bars whatever the
 * meter: a bar starts where the one before it ended (meters change only at bar lines). A
 * lower bar number, or an earlier point in the same bar, is a jump back and starts a fresh
 * frame. So time signature changes neither restart nor skip the pattern.
 */
function pos(bars, beats, units, resolution, tempo, tsnum, tsden) {
  var res = toNum(resolution, 480) || 480;
  var num = toNum(tsnum, 4) || 4;
  var den = toNum(tsden, 4) || 4;
  var bpm = toNum(tempo, 0);
  if (bpm > 0) setDev({ tempo: bpm });
  var beatTicks = (res * 4) / den;
  var barTicks = num * beatTicks;
  var stepTicks = (res * 4) / dev.division;
  var bar = toInt(bars, 1);
  if (bar < 1) return; // Live's count-in (bars before 1): the song has not started
  var inBar = Math.max(0, (toNum(beats, 1) - 1) * beatTicks + toNum(units, 0));
  var at = clockFirstTickAt(bar, inBar, beatTicks, barTicks, stepTicks);
  bar = at[0];
  inBar = at[1];
  var barStart = 0; // stopped, or a jump back to an earlier bar: a fresh frame
  var jumpBack = dev.lastTicks >= 0 && bar < dev.frameBar;
  if (dev.lastTicks >= 0 && bar === dev.frameBar) barStart = dev.frameBarStart;
  else if (dev.lastTicks >= 0 && bar > dev.frameBar) {
    barStart = dev.frameBarStart + dev.frameBarTicks + (bar - dev.frameBar - 1) * barTicks;
    barStart = clockShortBar(bar, barStart, inBar, stepTicks);
  }
  setDev({ frameBar: bar, frameBarStart: barStart, frameBarTicks: barTicks });
  clockLog("pos", [bars, beats, units, res, bpm, num, den, barStart + inBar]);
  clockTick(barStart + inBar, barStart, barTicks, stepTicks, jumpBack);
}
pos.immediate = 1;

// A tick up to this much of a step early still counts as that step (scheduler jitter), but
// only when the plain step would repeat the last one.
var CLOCK_EARLY = 0.25;

// A first tick this soon after Live's is_playing callback is on time (observer and audio
// latency). With steps this short or shorter (1/32 above 250 BPM) a tick one step late is
// taken as on time: missing step 1 there is milder than shifting the grid on latency.
var CLOCK_SLACK_MS = 30;
// Live's playhead at the Play callback counts as Play's position only this close (in beats)
// to where Play starts (start_time).
var CLOCK_PLAY_BEATS = 0.25;
// Ticks past a step that Live's position at Play may be off by from rounding. A true Play
// that few ticks past a step (a few ms) counts as on it: if its first tick then lands on the
// next step, that tick reads as Play's step a step late.
var CLOCK_PLAY_SLOP = 4;

/**
 * The next bar's first step (or its second, after a tick taken early just before the bar
 * line) right after a steady tick starts on the next step: the bar before was cut short (a time signature marker inside a bar makes a fragmentary bar, which
 * Live still reports in the old meter). Only when far less time passed than the full bar
 * would take: ticks that stalled, or a Rate change near the bar line, keep the full bar.
 */
function clockShortBar(bar, barStart, inBar, stepTicks) {
  if (bar !== dev.frameBar + 1 || dev.lastAbsStep < 0 || dev.lastTickMs < 0) return barStart;
  // After a tick taken early (just before this bar line), the bar's 2nd step can be the first seen.
  var k = dev.lastEarly ? Math.floor(inBar / stepTicks + CLOCK_EARLY) : 0;
  if (k > 1 || (k === 0 && inBar >= stepTicks)) return barStart; // not the bar's first step
  var start = dev.originTicks + (dev.lastAbsStep + 1 - k) * stepTicks;
  if (start >= barStart) return barStart;
  var gapSteps = (clockNow() - dev.lastTickMs) / stepMs();
  var fullSteps = (barStart + k * stepTicks - dev.lastTicks) / stepTicks;
  if (gapSteps < 0 || gapSteps > 1.5 || gapSteps >= fullSteps - 0.5) return barStart;
  return start;
}

/** A tick a quarter step either side of a bar line (odd meters put it half a step on). */
function clockNearBarLine(total, last, barStart, barTicks, stepTicks) {
  var near = CLOCK_EARLY * stepTicks;
  if (last < barStart - near && total - barStart < near) return true; // just after this bar's line
  var end = barStart + barTicks;
  return last < end - near && end - total <= near; // just before the next bar's line
}

/**
 * The step the last tick was, counted in steps of `newTicks` (a Rate change or Reset while
 * playing): a last tick a little early counts as the step it was about to be, by as much
 * as it was early up to a quarter of the smaller step, the new one or the one the tick was
 * counted in (a coarser step must not swallow a whole finer one). -1 when stopped.
 */
function clockLastStep(newTicks) {
  if (dev.lastTicks < 0) return -1;
  var oldTicks = dev.lastStepTicks > 0 ? dev.lastStepTicks : (CLOCK_RES * 4) / dev.division;
  var lead = Math.min(dev.lastLead, CLOCK_EARLY * Math.min(newTicks, oldTicks)); // a late tick: none
  return clockPlain(dev.lastTicks + lead, dev.originTicks, newTicks);
}

/**
 * How many ticks `total` comes before the grid point it is nearest: on the step grid from
 * `origin` (the one steps are counted on), on its bar's grid, or the next bar line (odd
 * meters put bar lines half a step off the step grid). 0 when on time or late.
 */
function clockLead(total, origin, barStart, barTicks, stepTicks) {
  var near = origin + Math.round((total - origin) / stepTicks) * stepTicks;
  var points = [barStart + Math.round((total - barStart) / stepTicks) * stepTicks, barStart + barTicks];
  for (var i = 0; i < points.length; i++) {
    if (Math.abs(points[i] - total) < Math.abs(near - total)) near = points[i];
  }
  return Math.max(0, near - total);
}

/** Plain step index of song position `at`, counted from `origin`. */
function clockPlain(at, origin, stepTicks) {
  return Math.floor((at - origin) / stepTicks + 1e-9);
}

/**
 * One clock tick at song position `total` (ticks); `barStart` is where its bar began.
 * Playing on: the next step on the grid of the bar where playback started. A late tick plays
 * its own step, a slightly early one the step it is about to be, a repeat nothing.
 * The first tick after Stop, or a jump back (loop wrap, Play again), starts the pattern over.
 */
function clockTick(total, barStart, barTicks, stepTicks, jumpBack) {
  var last = dev.lastTicks;
  if (last < 0 || jumpBack || total < last - stepTicks / 2) return clockStart(total, barStart, barTicks, stepTicks);
  var plain = clockPlain(total, dev.originTicks, stepTicks);
  var early = Math.floor((total - dev.originTicks) / stepTicks + CLOCK_EARLY);
  var step;
  if (plain > dev.lastAbsStep) step = plain;
  else if (early > dev.lastAbsStep) step = early;
  // A new tick off the grid: a bar line in an odd meter can be half a step on (give or take
  // jitter); elsewhere a tick half a step on is an old Rate's last tick or a double bang.
  else if (Math.abs(total - last) >= stepTicks * (clockNearBarLine(total, last, barStart, barTicks, stepTicks) ? 0.25 : 0.6)) step = dev.lastAbsStep + 1;
  else return; // a repeat of the last tick
  setDev({ lastTicks: total, lastTickMs: clockNow(), lastStepTicks: stepTicks, lastLead: clockLead(total, dev.originTicks, barStart, barTicks, stepTicks), lastEarly: plain <= dev.lastAbsStep && early > dev.lastAbsStep });
  playAbsStep(step);
}

/**
 * Start the pattern: at the bar of Live's Play position when the transport observer gave one
 * and the first tick is a step or more late (it plays the step Play started on) or stale
 * (a position from before the Play); else at the bar of the tick itself.
 */
function clockStart(total, barStart, barTicks, stepTicks) {
  // The first tick after Live's Play can arrive late: the steps it is late by, measured on
  // the clock from Play to this tick (frame-free), are taken back to the step Play started on.
  var late = 0;
  if (dev.lastTicks < 0 && dev.playMs >= 0) {
    var lateMs = clockNow() - dev.playMs - dev.playGapMs;
    late = lateMs <= CLOCK_SLACK_MS ? 0 : Math.floor(lateMs / stepMs() + CLOCK_EARLY);
    if (late < 0 || clockCountIn(lateMs, barTicks, stepTicks)) late = 0;
  }
  var origin = barStart;
  if (total - barStart + CLOCK_EARLY * stepTicks >= barTicks) origin = barStart + barTicks; // early, at the next bar line
  var step = Math.floor((total - origin) / stepTicks + CLOCK_EARLY) - late;
  if (step < 0) { // late past the bar line: Play started in the bar before (taken as this meter)
    origin -= barTicks;
    step = Math.floor((total - origin) / stepTicks + CLOCK_EARLY) - late;
  }
  clockLog("start", [total, barStart, late, origin, step]);
  setDev({ lastTicks: total, originTicks: origin, playMs: -1, lastAbsStep: -1, lastTickMs: clockNow(), lastStepTicks: stepTicks, lastLead: clockLead(total, origin, barStart, barTicks, stepTicks), lastEarly: false });
  playAbsStep(Math.max(0, step));
  // A late first tick: the steps up to its own position are passed, not still to come.
  if (late > 0) setDev({ lastAbsStep: Math.max(step, clockPlain(total, origin, stepTicks)) });
}

/**
 * Live's transport started (on = 1) or stopped (0), from the is_playing observer. Stop clears
 * the clock, so the next tick is a Play; Play notes the time, to tell a late first tick.
 */
function transportChanged(on) {
  clockLog("transport", [on ? 1 : 0]);
  if (!on) {
    setDev({ lastTicks: -1, lastAbsStep: -1, playMs: -1, playAt: null, playGapMs: 0, playLoopBeats: null });
    return;
  }
  // Already playing (the callback came after the first tick): keep going. A tick older than
  // that is a stray one from before the Stop: start over.
  if (dev.lastTicks >= 0 && clockNow() - dev.lastTickMs < 2 * stepMs()) return;
  setDev({ lastTicks: -1, lastAbsStep: -1, playMs: clockNow(), playAt: clockPlayAt(), playGapMs: 0, playLoopBeats: clockPlayLoopBeats() });
}

/** Live's song position now, as [bar, beat, sixteenth] (meter-aware), or null. */
function clockPlayAt() {
  if (!transportWatcher || typeof transportWatcher.call !== "function") return null;
  var raw, now, start;
  try {
    raw = transportWatcher.call("get_current_beats_song_time");
    now = clockFirstNum(transportWatcher.get("current_song_time"));
    start = clockFirstNum(transportWatcher.get("start_time"));
  } catch (e) {
    return null;
  }
  clockLog("playAt", [String(raw), now, start]);
  // Live can still report the playhead from before Play (where Stop left it): trust the
  // position only when it is where Play starts.
  if (now === null || start === null || Math.abs(now - start) > CLOCK_PLAY_BEATS) return null;
  var at = clockParseSongTime(raw);
  if (!at || at[0] < 1 || at[1] < 1 || at[2] < 1) return null;
  // The playhead may have moved on a little since Play (now - start, in beats).
  return [at[0], at[1], at[2], at[3], Math.max(0, now - start)];
}

/**
 * Beats from Play (start_time) to the loop end, meter-free: -1 when the loop is off or Play
 * is past its end, null when unknown.
 */
function clockPlayLoopBeats() {
  if (!transportWatcher) return null;
  var on, start, loopStart, loopLength;
  try {
    on = clockFirstNum(transportWatcher.get("loop"));
    start = clockFirstNum(transportWatcher.get("start_time"));
    loopStart = clockFirstNum(transportWatcher.get("loop_start"));
    loopLength = clockFirstNum(transportWatcher.get("loop_length"));
  } catch (e) {
    return null;
  }
  if (on === 0) return -1;
  if (on === null || start === null || loopStart === null || loopLength === null) return null;
  var toEnd = loopStart + loopLength - start;
  return toEnd >= 0 ? toEnd : -1;
}

/** The first number in a LiveAPI get reply (an array, or a bare value), or null. */
function clockFirstNum(v) {
  var x = isArray(v) ? v[0] : v;
  return typeof x === "number" && isFinite(x) ? x : null;
}

/** True for an array, from this context or another (Max hands some in from outside). */
function isArray(v) {
  return Object.prototype.toString.call(v) === "[object Array]";
}

/**
 * Live's beats song time as [bar, beat, sixteenth, ticks]: separate numbers, or "b.b.s.t"
 * text (ticks 0 when missing).
 */
function clockParseSongTime(raw) {
  if (isArray(raw)) {
    var nums = [];
    for (var i = 0; i < raw.length; i++) {
      if (typeof raw[i] === "number") nums.push(raw[i]);
    }
    if (nums.length >= 3 && nums.length === raw.length) return [toInt(nums[0], 0), toInt(nums[1], 0), toInt(nums[2], 0), Math.max(0, toNum(nums[3], 0))];
    raw = raw.join(" ");
  }
  var found = String(raw).match(/-?\d+\.\d+\.\d+(\.\d+)?/g);
  if (!found) return null;
  var parts = found[found.length - 1].split(".");
  return [toInt(parts[0], 0), toInt(parts[1], 0), toInt(parts[2], 0), Math.max(0, toNum(parts[3], 0))];
}

/**
 * A first tick `lateMs` after Play (from Play's first step) that is a bar or more late,
 * give or take a late callback (half a step, at most 60 ms in bars under two steps), comes
 * after a count-in: it is not late.
 */
function clockCountIn(lateMs, barTicks, stepTicks) {
  var barMs = (barTicks / stepTicks) * stepMs();
  var allowMs = barTicks >= 2 * stepTicks ? stepMs() / 2 : Math.min(stepMs() / 2, 60);
  return lateMs + CLOCK_SLACK_MS >= barMs - allowMs;
}

/**
 * The first tick after Play, checked against Live's position at Play moved on by the time
 * since: [transport] sometimes reports a stale position on the first tick (seen in Live:
 * 1.4.1 for a Play from 1.1.1). A tick more than a step and a half ahead of where it
 * should be is moved to where a real first tick would be. Returns [bar, inBar].
 */
function clockFirstTickAt(bar, inBar, beatTicks, barTicks, stepTicks) {
  if (dev.lastTicks >= 0 || dev.playMs < 0) return [bar, inBar];
  if (!dev.playAt) {
    setDev({ playGapMs: 0 });
    return [bar, inBar];
  }
  // Live's ticks count 60 to a sixteenth (every value in the Live logs is under 60).
  var playIn = (dev.playAt[1] - 1) * beatTicks + (dev.playAt[2] - 1) * (CLOCK_RES / 4) + Math.min(59, dev.playAt[3] || 0) * (CLOCK_RES / 240);
  playIn = Math.max(0, playIn - (dev.playAt[4] || 0) * CLOCK_RES); // back to where Play was
  // The first step at or after Play (each bar starts its own grid: at most the bar line).
  // A few ticks of rounding (Live's ticks are 2 of ours) still count as on the step.
  var first = Math.min(barTicks, Math.ceil((playIn - CLOCK_PLAY_SLOP) / stepTicks) * stepTicks);
  var gapMs = (Math.max(0, first - playIn) / stepTicks) * stepMs(); // none when slop moved first back
  setDev({ playGapMs: gapMs });
  var lateMs = Math.max(0, clockNow() - dev.playMs - gapMs);
  var off = (bar - dev.playAt[0]) * barTicks + inBar - first - (lateMs / stepMs()) * stepTicks;
  var limit = Math.max(1.5 * stepTicks, 1.5 * (CLOCK_RES / 4));
  // A tick far ahead of Play is stale; so is one far behind it, unless it may be a loop
  // wrap or the first tick after a count-in (as clockStart counts it).
  var countIn = clockCountIn(clockNow() - dev.playMs - gapMs, barTicks, stepTicks);
  // The first tick may wrap when Play starts within two steps (at the Rate now) of the loop end.
  var loopBeats = dev.playLoopBeats;
  var mayWrap = loopBeats === null || (loopBeats >= 0 && loopBeats < (2 * stepTicks) / CLOCK_RES);
  var behind = off < -limit && !mayWrap && !countIn;
  if (off <= limit && !behind) return [bar, inBar];
  // Where a real first tick would be: Play's first step plus the whole steps it is late by
  // (as clockStart counts them, so it plays the step Play started on).
  var late = lateMs <= CLOCK_SLACK_MS ? 0 : Math.floor(lateMs / stepMs() + CLOCK_EARLY);
  var fixed = [dev.playAt[0], first + late * stepTicks];
  while (fixed[1] >= barTicks) fixed = [fixed[0] + 1, fixed[1] - barTicks];
  clockLog("stale", [bar, inBar, fixed[0], fixed[1]]);
  return fixed;
}

function clockNow() {
  return new Date().getTime();
}

/** Watch Live's is_playing: the exact Stop and Play. */
function watchTransport() {
  if (typeof LiveAPI === "undefined") return; // not in Live (tests without a fake Live)
  unwatchTransport();
  var settingUp = true; // Live calls back when the observer is set up: not a Play or Stop
  transportWatcher = new LiveAPI(function (args) {
    if (settingUp) return;
    var a = args instanceof Array ? args : Array.prototype.slice.call(args || []);
    var at = a.indexOf("is_playing");
    if (at < 0 || at + 1 >= a.length) return;
    transportChanged(toNum(a[at + 1], 0) !== 0);
  }, "live_set");
  transportWatcher.property = "is_playing";
  settingUp = false;
}
var transportWatcher = null;

function unwatchTransport() {
  if (transportWatcher) transportWatcher.property = "";
  transportWatcher = null;
}
var CLOCK_RES = 480; // [transport] ticks per quarter note

// Diagnostics: a file path here makes the clock write every tick and decision to it.
var CLOCK_LOG_PATH = "";

function clockLog(kind, values) {
  if (!CLOCK_LOG_PATH || typeof File === "undefined") return;
  var f = new File(CLOCK_LOG_PATH, "readwrite");
  if (!f.isopen) f = new File(CLOCK_LOG_PATH, "write"); // first line: create the file
  if (!f.isopen) return;
  f.position = f.eof;
  f.writeline(new Date().getTime() + " " + kind + " " + values.join(" "));
  f.close();
}

/** Fallback clock: plain bang per step from [metro] (counts from `reset`). */
function bang() {
  setDev({ tickCount: dev.tickCount + 1 });
  playAbsStep(dev.tickCount);
}
bang.immediate = 1;

function reset() {
  setDev({ tickCount: -1, lastAbsStep: -1, lastTicks: -1 });
}
reset.immediate = 1;

function tempo(v) {
  var bpm = toNum(v, 0);
  if (bpm > 0) setDev({ tempo: bpm });
}
tempo.immediate = 1;

// ---- persistence restore (inlet 1, from [pattr]) ----------------------------

function list() {
  var args = arrayfromargs(arguments);
  if (inlet !== 1) {
    post("markov.js: lists belong in the right inlet (pattr)\n");
    return;
  }
  // Our own value echoed back. The same data from a preset or Undo still ends a conversion.
  if (args.join(" ") === lastStored && (echoPending || !legacyRolls)) {
    echoPending = false;
    return;
  }
  echoPending = false;
  var res = deserialize(args);
  if (!res.ok) {
    post("markov.js: could not restore saved data: " + res.error + "\n");
    return;
  }
  cancelSoon(restBox); // an edit still waiting to be saved is undone with the rest
  movedNotes = {};
  restoredAt = new Date().getTime();
  lastStored = args.join(" ");
  setDev(withSlots({ states: res.states, matrix: res.matrix, rules: res.rules, ruleSel: 0, notesMapped: res.notesMapped, slots: res.slots }));
  // What Write put in this Set's clips belongs to the session: a preset, Hot-Swap or Undo on a
  // running device keeps it and ignores the preset's own (written to other clips, perhaps in
  // another Set). A Set's own data, the first to come or while it loads, brings its memory: that
  // fills the slots the session hasn't written.
  if (loading() || !hadData) {
    clipWrites = Math.max(clipWrites, newestWrite(res.clipMemory));
    clipOut = withChanges(clipOut, { slots: withSessionWrites(res.clipMemory, clipOut.slots) });
  }
  hadData = true;
  mapRestored();
  dataLegacy = res.legacy;
  if (res.legacy) convertLegacyRolls();
  else if (legacyRolls) undoLegacyRolls(); // a newer preset wins over old values still on their way
  if (!dev.ready) return;
  regenerate();
  adoptRecords();
  selectionChanged();
}

// ---- roll chances saved before v0.2.0 (0 to 1, now 0 to 100 %) -------------------------
// Live restores the Roll sliders and the saved data in either order when a Set or preset
// loads. Data saved before v0.2.0 has no "notes mapped" flag at its end: a roll value of 1 or
// less that came with it is an old 0-to-1 value and is shown and used as percent. Values that
// came with it: every value while the Set loads; on a running device (preset, Hot-Swap, Undo)
// values that arrived in the moment before the data, and those after it while the conversion
// is open. A value the user set earlier stays as it is (Undo to old data doesn't multiply a
// 1 % by 100). Automation recorded on the old range can't be converted.

var rollRaw = filled(LIMITS.maxStates, 0); // each Roll slider's value as Live sent it (percent)
var rollFresh = filled(LIMITS.maxStates, false); // arrived with a restore (may be old)
var legacyRolls = false; // old data restored: converting
var dataLegacy = false; // the data the device holds is old (nothing stored since)
var rollsConverted = false; // a value was converted in this conversion

function legacyPercent(v) { return v > 0 && v <= 1 ? v * 100 : v; }

// Converted values go to the sliders once the device has loaded, a moment after Live has put
// back the values it saved (it does so over anything a slider is set to while the device
// loads, seen in Live 11.0.12; a "set", with no output, doesn't reach Live's parameter at
// all). The conversion then stays open a moment: an old value Live puts back late converts
// again. Our own value coming back from a slider is taken as is (1 % stays 1 %).
var SHOW_ROLLS_MS = 300; // after load (or after an old preset is recalled on a running device)
var LEGACY_WINDOW_MS = 500; // after the values are shown
var FRESH_ROLL_MS = 1500; // a slider value this recent may belong to data still on its way
var ECHO_TOLERANCE = 1e-3; // a value comes back from a slider as a 32-bit float
var rollsToShow = {}; // slider index -> percent
var rollsShown = {}; // slider index -> percent we sent (its echo is not converted again)
var showRollsTask = null; // tasks kept in variables: Max may drop an unreferenced Task
var legacyTask = null;
var freshTask = null;

function later(task, fn, ms) {
  if (typeof Task === "undefined") { fn(); return task; }
  var t = task || new Task(fn, this);
  t.schedule(ms);
  return t;
}

/** `obj` without `key`. */
function withoutKey(obj, key) {
  var out = {};
  for (var k in obj) if (k !== String(key)) out[k] = obj[k];
  return out;
}

/** Queues a converted roll value for its slider (none = take it off the queue). */
function showRoll(i, percent) {
  var next = withoutKey(rollsToShow, i);
  if (percent !== null) {
    next[i] = percent;
    rollsConverted = true;
  }
  rollsToShow = next;
}

/** Shows the queued values in a moment; the conversion stays open until they are shown. */
function scheduleShowRolls() {
  if (!dev.ready) return;
  if (legacyTask) legacyTask.cancel();
  showRollsTask = later(showRollsTask, showRollsNow, SHOW_ROLLS_MS);
}

function showRollsNow() {
  var list = rollsToShow;
  rollsToShow = {};
  for (var i in list) {
    rollsShown[i] = list[i];
    var slider = findLive("Roll " + (Number(i) + 1));
    if (slider) slider.message("float", list[i]); // sends it back: rollchance takes it as is
  }
  legacyTask = later(legacyTask, finishLegacyRolls, LEGACY_WINDOW_MS);
}

/** Old data restored: convert the slider values that came with it; later ones convert on arrival. */
function convertLegacyRolls() {
  legacyRolls = true;
  var chances = dev.rollParams.slice();
  for (var i = 0; i < chances.length; i++) {
    var percent = legacyPercent(rollRaw[i]);
    if (rollFresh[i] && percent !== rollRaw[i]) {
      chances[i] = percent / 100;
      showRoll(i, percent);
    }
  }
  setDev(withSlots({ rollParams: chances }));
  scheduleShowRolls();
}

/** From loaded(): show the converted values; values from now on are the user's. */
function legacyRollsLoaded() {
  if (legacyRolls) scheduleShowRolls();
  else if (rollFresh.indexOf(true) >= 0) freshTask = later(freshTask, forgetFreshRolls, FRESH_ROLL_MS);
}

function forgetFreshRolls() {
  if (!dev.ready || legacyRolls) return; // still loading, or converting: they may be old
  rollFresh = filled(LIMITS.maxStates, false);
}

function isEcho(i, raw) {
  return rollsShown.hasOwnProperty(String(i)) && Math.abs(rollsShown[i] - raw) < ECHO_TOLERANCE;
}

/** The value to use for a slider value `raw` that just arrived (percent). */
function legacyRollValue(i, raw) {
  if (isEcho(i, raw)) {
    rollFresh = replaceAt(rollFresh, i, false);
    return raw;
  }
  rollFresh = replaceAt(rollFresh, i, true);
  if (!legacyRolls) {
    if (dev.ready) freshTask = later(freshTask, forgetFreshRolls, FRESH_ROLL_MS);
    return raw;
  }
  var converted = legacyPercent(raw);
  showRoll(i, converted === raw ? null : converted); // the newest value wins over a queued one
  if (converted !== raw) scheduleShowRolls();
  return converted;
}

/** Stops any conversion under way (Reset, delete). */
function cancelLegacyRolls() {
  legacyRolls = false;
  rollsConverted = false;
  rollsToShow = {};
  rollsShown = {};
  rollFresh = filled(LIMITS.maxStates, false);
  if (showRollsTask) showRollsTask.cancel();
  if (legacyTask) legacyTask.cancel();
  if (freshTask) freshTask.cancel();
}

/** New data came while old data was converting: the sliders' values count as they are. */
function undoLegacyRolls() {
  cancelLegacyRolls();
  var chances = rollRaw.map(function (raw) { return clamp(raw / 100, 0, 1); });
  setDev(withSlots({ rollParams: chances })); // list() regenerates with them (the states may have changed)
}

/** Closes the conversion; saves the data again (with the flag) if a value was converted. */
function finishLegacyRolls() {
  if (!legacyRolls) return;
  var converted = rollsConverted;
  legacyRolls = false;
  rollsConverted = false;
  rollsShown = {};
  rollFresh = filled(LIMITS.maxStates, false);
  recomputeRolls();
  if (converted) store(); // so the values convert only once; nothing changed, nothing stored
}

// ---- debugging --------------------------------------------------------------

// ---------------------------------------------------------------------------
// v0.2.0 DESIGN: delete a note, copy / paste the chance table, typed Every / from,
// Follow Rack. Design: the v0.2.0 UI changes (design/seed-runner-0.2.0 in the project files).
// ---------------------------------------------------------------------------

function rollPercent(i) {
  return Math.round(dev.rollChance[i] * 100);
}

/** The Map page's model: every note's row, whether a note can go, and the row height. */
function mapModel() {
  var colors = drumColors();
  var rows = dev.states.map(function (s, i) {
    return { name: s.name, note: s.note, noteName: noteName(s.note), dim: hasNoPad(i), color: colors[i], roll: rollPercent(i), rest: s.isRest, start: i === dev.startIndex };
  });
  return { rows: rows, canRemove: dev.states.length > LIMITS.minStates, rowHeight: mapRowHeight(rows.length) };
}

function sendMapView() {
  var view = ui("map_view");
  if (view) view.message("model", JSON.stringify(mapModel()));
}


var REMOVE_AGAIN_MS = 500;
var removedAt = -REMOVE_AGAIN_MS;

/**
 * removenote <i>: the x of a Map row. The rows below move up under the mouse, so the second
 * click of a double-click does nothing.
 */
function removenote(i) {
  var now = new Date().getTime();
  if (Math.abs(now - removedAt) < REMOVE_AGAIN_MS) return;
  var k = toInt(i, -1);
  if (!canDelete(dev, k)) return;
  removedAt = now;
  removeNote(k);
}

var typeMove = null; // who was Rest and Start before the type clicks on one row

/**
 * nexttype <i>: a click on a Map row's type: normal, Rest, Start, normal ... One note is Start
 * and at most one is Rest, so a click takes the type from the note that has it; clicking on
 * gives it back. A whole round changes nothing.
 */
function nexttype(i) {
  var row = toInt(i, -1);
  if (row < 0 || row >= dev.states.length) return;
  var goesOn = typeMove && typeMove.row === row && typeMove.states === dev.states && typeMove.startIndex === dev.startIndex;
  var before = goesOn ? typeMove.before : { rest: restIndexOf(dev.states), start: dev.startIndex };
  var next = nextTypes(dev, row, before);
  var restMoved = next.rest !== restIndexOf(dev.states);
  var states = dev.states.map(function (s, k) { return s.isRest === (k === next.rest) ? s : withChanges(s, { isRest: k === next.rest }); });
  var startMoves = next.start !== dev.startIndex;
  setDev(withSlots({ states: states, startSlot: startMoves ? dev.slots[next.start] : dev.startSlot }));
  typeMove = { row: row, before: before, states: dev.states, startIndex: dev.startIndex };
  var param = startMoves ? findLive("Start") : null; // each write is an Undo step in Live
  if (param) param.message("set", dev.startSlot + 1); // no output: the pattern is made below
  if (restMoved) storeWhenRested();
  paramsChanged();
}

/** Pure: which notes are Rest (-1 = none) and Start after one more click on row's type. */
function nextTypes(d, row, before) {
  var isRest = d.states[row].isRest;
  var isStart = !isRest && d.startIndex === row;
  return {
    rest: !isRest && !isStart ? row : before.rest === row ? -1 : before.rest,
    start: isRest ? row : before.start === row ? otherStart(d.states, row) : before.start
  };
}

/** Pure: the first note that can be Start instead of row. */
function otherStart(states, row) {
  for (var k = 0; k < states.length; k++) if (k !== row && !states[k].isRest) return k;
  return row === 0 ? 1 : 0;
}

/** Any note but the rest can go, down to two notes. */
function canDelete(d, k) {
  return k >= 0 && k < d.states.length && !d.states[k].isRest && d.states.length > LIMITS.minStates;
}

/**
 * Pure: the device state without note k, its chances (row and column) and every rule that
 * names it; its slot goes behind the others'. Start moves to the first note if it was k.
 * Null if k can't go (the rest note, or too few notes).
 */
function withoutNote(d, k) {
  if (!canDelete(d, k)) return null;
  var name = d.states[k].name.toLowerCase();
  var rules = d.rules.filter(function (r) { return r.state.toLowerCase() !== name; });
  // Right after the notes that are left, so that the slots with a knob stay in the rows shown.
  var n = d.states.length;
  var slots = d.slots.slice(0, k).concat(d.slots.slice(k + 1, n), [d.slots[k]], d.slots.slice(n));
  var states = d.states.filter(function (_, j) { return j !== k; });
  // The Start parameter is left alone where that gives the right row: writing it is one more Undo step.
  var start = d.startIndex === k ? 0 : d.startIndex > k ? d.startIndex - 1 : d.startIndex;
  var moves = startRow({ states: states, slots: slots, startSlot: d.startSlot }) !== start;
  return {
    states: states,
    matrix: removeStateFromMatrix(d.matrix, k),
    rules: rules,
    ruleSel: clampRuleSel(d.ruleSel, rules.length),
    slots: slots,
    startSlot: moves ? slots[start] : d.startSlot,
    unmatched: (d.unmatched || []).filter(function (_, j) { return j !== k; })
  };
}

function removeNote(k) {
  nameMovedNotes(); // the rows are about to shift
  var changes = withoutNote(dev, k);
  if (!changes) return;
  var startMoved = changes.startSlot !== dev.startSlot;
  freedSlots = withoutKey(freedSlots, dev.slots[k]);
  freedSlots[dev.slots[k]] = true;
  setDev(withSlots(changes));
  regenerate(); // old indices are invalid now, as when the Notes count drops
  var startParam = findLive("Start");
  if (startMoved && startParam) startParam.message("set", dev.startSlot + 1);
  store();
}

// ---- copy / paste the chance table between Seed Runners in this Live Set ----------

var copyShared = typeof Global !== "undefined" ? new Global("seedrunner_chance") : { table: null, devices: [] };
var chanceReadout = null; // { text, accent }: the result of Copy / Paste, until the next change
var myRefresh = null;

/** Every Seed Runner registers a callback, so a Copy anywhere lights Paste everywhere. */
function joinCopyRegistry() {
  if (myRefresh) return;
  myRefresh = function () { applyPasteState(); };
  copyShared.devices = (copyShared.devices || []).concat([myRefresh]);
}

function leaveCopyRegistry() {
  if (!myRefresh) return;
  var mine = myRefresh;
  copyShared.devices = (copyShared.devices || []).filter(function (f) { return f !== mine; });
  myRefresh = null;
}

function applyPasteState() {
  joinCopyRegistry();
  setButtonActive("chance_paste", !!copyShared.table);
}

function showReadout(text, accent) {
  chanceReadout = { text: text, accent: !!accent };
  sendChanceView();
  chanceReadout = null; // shown once: the next view update (any change) clears it
}

/** chancecopy: the Copy button on the Chance page. */
function chancecopy() {
  copyShared.table = dev.matrix.map(function (r) { return r.slice(); });
  var others = copyShared.devices || [];
  for (var i = 0; i < others.length; i++) {
    try {
      others[i]();
    } catch (e) {
      // a device deleted without saying goodbye: it is dropped at its next Copy
    }
  }
  showReadout("Table copied (" + dev.states.length + " notes)", false);
}

/** chancepaste: the Paste button. Only a table with as many notes as this device. */
function chancepaste() {
  var table = copyShared.table;
  if (!table) return;
  if (table.length !== dev.states.length) return showReadout("Can't paste: copied table has " + table.length + " notes", true);
  setDev({ matrix: table.map(function (r) { return r.slice(); }) });
  structureChanged();
  showReadout("Table pasted", false);
}

// ---- Every / from typed on the Rules page --------------------------------------

/** ruleevery <n> and rulefrom <k 1-based>: the number boxes over the Every rule's fields. */
function ruleevery(v) {
  editEveryRule("n", clamp(toInt(v, 1), 1, dev.steps));
}

function rulefrom(v) {
  var rule = dev.rules[clampRuleSel(dev.ruleSel, dev.rules.length)];
  editEveryRule("k", clamp(toInt(v, 1), 1, rule && rule.type === "mod" ? rule.n : dev.steps) - 1);
}

function editEveryRule(field, value) {
  var sel = clampRuleSel(dev.ruleSel, dev.rules.length);
  var rule = dev.rules[sel];
  if (!rule || rule.type !== "mod") return;
  var changes = {};
  changes[field] = value;
  var next = withChanges(rule, changes);
  if (next.k >= next.n) next = withChanges(next, { k: next.n - 1 }); // a shorter Every pulls from in
  replaceRule(sel, ruleFromInput(next));
}

// ---- Follow Rack ---------------------------------------------------------------

/** followrack 0|1: the Follow Rack switch. Turning it on maps every note again by name. */
function followrack(v) {
  var on = toInt(v, 1) !== 0;
  if (on === dev.followRack) return;
  setDev({ followRack: on });
  if (on && dev.ready && kit.rackId) {
    kit.signature = "";
    automap("change");
  }
  sendMapView();
}

/**
 * Is Follow Rack on? The switch itself is the truth: Live restores it in no fixed order while
 * the device loads, so its value may not have reached followrack() when the first mapping runs.
 */
function followRackOn() {
  var box = findLive("Follow Rack");
  if (box && box.getvalueof) {
    var v = Number(box.getvalueof());
    if (v === 0 || v === 1) {
      if ((v === 1) !== dev.followRack) setDev({ followRack: v === 1 });
      return v === 1;
    }
  }
  return dev.followRack;
}

/** Note boxes: dim for a note that found no pad while Follow Rack is on. */
function hasNoPad(i) {
  return !!(dev.followRack && kit.rackId && dev.unmatched[i]);
}

function dump() {
  post("---- markov.js v" + VERSION + " ----\n");
  post("states: " + dev.states.map(function (s) { return s.name + "(" + s.note + (s.isRest ? ",rest" : "") + ")"; }).join(" ") + "\n");
  for (var r = 0; r < dev.matrix.length; r++) post("row " + r + ": " + dev.matrix[r].join(" ") + "  sum " + rowSum(dev.matrix[r]) + "\n");
  post("seed " + dev.seed + " active " + dev.activeSeed + " seeded " + dev.seeded + " steps " + dev.steps + "\n");
  post("density " + dev.density + " stickiness " + dev.stickiness + " rules " + dev.rules.map(ruleToText).join(" | ") + "\n");
  post("sequence: " + dev.sequence.map(function (i) { return dev.states[i].name; }).join(" ") + "\n");
}

function anything() {
  post("markov.js: unknown message '" + messagename + "'\n");
}

// ---------------------------------------------------------------------------
// TEST HOOK: exposes pure functions when loaded by the Node test harness.
// `module` does not exist inside Max, so this line is inert there.
// ---------------------------------------------------------------------------
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    mulberry32: mulberry32,
    imulPolyfill: imulPolyfill,
    normalizeRow: normalizeRow,
    addStateToMatrix: addStateToMatrix,
    removeStateFromMatrix: removeStateFromMatrix,
    effectiveMatrix: effectiveMatrix,
    sampleIndex: sampleIndex,
    parseRuleText: parseRuleText,
    resolveRules: resolveRules,
    applyStepRules: applyStepRules,
    generateSequence: generateSequence,
    computeRolls: computeRolls,
    serialize: serialize,
    deserialize: deserialize,
    getDev: function () { return dev; },
    VERSION: VERSION,
    LIVE_DEFAULTS: LIVE_DEFAULTS,
    pageOf: pageOf,
    DRUM_COLORS: DRUM_COLORS,
    drumColors: drumColors,
    REST_COLOR: REST_COLOR,
    patternModel: patternModel,
    chanceModel: chanceModel,
    rulesModel: rulesModel,
    PANEL_WIDTHS: PANEL_WIDTHS,
    slotOf: slotOf,
    mapNotesToPads: mapNotesToPads,
    clipNotes: clipNotes,
    clipStatus: clipStatus,
    clipWaiting: clipWaiting,
    clipMemory: function () { return clipOut.slots; },
    liveClip: function () { return clipOut.live ? clipOut.live.id : 0; },
    inLoadWindow: function () { return kit.loadWindow; },
    unmatchedNotes: unmatchedNotes,
    nameFromPad: nameFromPad,
    padRenames: padRenames,
    withRenames: withRenames,
    aliasesOf: aliasesOf,
    mapModel: mapModel,
    mapRowHeight: mapRowHeight,
    mapField: mapField,
    hiddenByState: hiddenByState,
    followRackOn: followRackOn
  };
}
