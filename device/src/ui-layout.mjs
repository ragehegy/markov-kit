// Presentation layout of the device, applied by `npm run build:device`.
// Rects are [x, y, width, height] in device pixels; Live shows a 169 px tall strip.
// Design: docs/build/UI_V2_PLAN.md (UI v2).
//
//   Core 0-176 (Generate 0-84, Feel 85-176) | Pattern 177-389 | Editor 389-670
// Pattern and Edit fold out (toggles at the bottom of Feel); markov.js hides them, sends
// the device width, and slides the editor left when Pattern is closed.
// Editor: tab bar (Chance | Rolls | Rules | Map) over a 268 x 136 content area.
// Every page is as designed; the Rules page is one drawn view (rules_view.js).

/** Fold-out widths (core strip, Pattern panel, Editor). markov.js mirrors these. */
export const PANEL_WIDTHS = { core: 176, pattern: 213, edit: 281 };

/** Saved device width: the default state (only the core strip), so it doesn't jump on load. */
export const DEVICE_WIDTH = PANEL_WIDTHS.core;

/** Widest the device gets (both panels open); nothing may sit beyond it. */
export const MAX_WIDTH = PANEL_WIDTHS.core + PANEL_WIDTHS.pattern + PANEL_WIDTHS.edit;

const PATTERN_X = 183;
const EDIT_X = PANEL_WIDTHS.core + PANEL_WIDTHS.pattern; // 389, as laid out with Pattern open
const X0 = EDIT_X + 7; // 396: editor content (1 px separator + 6 px padding)
const TOP = 26; // content area starts under the tab bar

// Rolls page
const ROLL_PITCH = 22;

// Map page
const DR_TOP = TOP + 11;
const DR_ROW = 14;
const DR_BOX = 12; // toggles inside a row
const DR_NAME_X = X0 + 12;
const DR_NOTE_X = X0 + 86;
const DR_NOTE_NAME_X = X0 + 112;
const DR_REST_X = X0 + 140;
const DR_START_X = X0 + 170;
const DR_REMOVE_X = X0 + 186; // the × at the end of each row (v0.2.0 design, section 2)

/** live.* controls by Long Name. */
export const CONTROLS = {
  // Generate column (0-84), v0.2.0 handoff: docs/design/HANDOFF_V0_2_0.md section 2
  'New Seed': [8, 6, 68, 22],
  Seed: [24, 32, 52, 16], // 52 wide, not the handoff's 44: fits 8 digits (largest seed 16777215)
  Seeded: [8, 52, 68, 16],
  Regenerate: [8, 72, 40, 16],
  'Auto Regen': [52, 72, 24, 16],
  Steps: [8, 103, 28, 16], // 3 digits (512) fit
  Rate: [38, 103, 38, 16], // 38 wide so "1/16" shows in full, not "1..."
  Write: [8, 149, 40, 14],
  Clip: [52, 149, 24, 14],
  // Feel column (85-176)
  Density: [86, 6, 44, 48],
  Stickiness: [131, 6, 44, 48],
  Gate: [86, 72, 44, 48],
  Velocity: [131, 72, 44, 48],
  Pattern: [86, 151, 43, 14],
  Edit: [132, 151, 43, 14],
  // Chance page header: Plays after… | Size Edge | Normalize | Copy | Paste (v0.2.0 design)
  Normalize: [X0 + 154, TOP, 48, 14],
  // Rolls page (right column)
  'Roll Count': [X0 + 212, TOP + 1, 30, 14],
  'Roll Offset': [X0 + 180, TOP + 22, 44, 48],
  'Roll Velocity': [X0 + 224, TOP + 22, 44, 48],
  // Map page footer: Notes [count] | Follow Rack | Reset
  States: [X0 + 34, 152, 28, 14],
  'Follow Rack': [X0 + 66, 152, 56, 14],
  Reset: [X0 + 126, 152, 44, 14],
};
for (let i = 0; i < 8; i += 1) CONTROLS[`Roll ${i + 1}`] = [X0 + i * ROLL_PITCH + 3, TOP + 14, 16, 84];

/**
 * Controls whose object type changes to match the design: buttons and toggles become
 * live.text (labelled buttons), Velocity becomes a dial, rolls become sliders. Long Names
 * stay the same, so automation and mappings keep working.
 */
export const CONVERT = {
  'New Seed': { maxclass: 'live.text', mode: 0, text: 'New', fontsize: 12, bold: true, accentFill: true },
  Regenerate: { maxclass: 'live.text', mode: 0, text: 'Apply' },
  Seeded: { maxclass: 'live.text', mode: 1, text: 'Lock' },
  'Auto Regen': { maxclass: 'live.text', mode: 1, text: 'Auto' },
  Velocity: { maxclass: 'live.dial' },
  Normalize: { maxclass: 'live.text', mode: 0, text: 'Normalize' },
  Reset: { maxclass: 'live.text', mode: 0, text: 'Reset' },
};
/** Roll sliders read 0 to 100 (whole numbers, "%d"); markov.js divides by 100. */
// Float, not int: a Set or preset saved before v0.2.0 holds 0-to-1 values, which an int slider
// would round to 0 before markov.js can convert them (see convertLegacyRolls).
export const ROLL_PERCENT = { parameter_mmax: 100, parameter_type: 0, parameter_unitstyle: 9, parameter_units: '%d %%' };
for (let i = 0; i < 8; i += 1) CONVERT[`Roll ${i + 1}`] = { maxclass: 'live.slider', valueof: ROLL_PERCENT };

/**
 * New live.text controls, wired through `prepend <message>` into markov.js: the fold-out
 * switches (stored, not automatable), the Clip toggle (automatable) and the Write button
 * (mode 0: a momentary button; automatable so Push can press it).
 */
export const NEW_TOGGLES = [
  { longName: 'Pattern', text: 'Pattern', message: 'pattern', varname: 'panel_pattern' },
  { longName: 'Edit', text: 'Edit', message: 'edit', varname: 'panel_edit' },
  { longName: 'Clip', text: 'Clip', message: 'clipmode', varname: 'clip_toggle', automatable: true },
  { longName: 'Write', text: 'Write', message: 'write', varname: 'write_button', mode: 0, automatable: true },
  // Map page: auto-map on or off; stored with the Set and presets, not automatable, on by default.
  { longName: 'Follow Rack', text: 'Follow Rack', message: 'followrack', varname: 'follow_rack', initial: 1 },
];

/**
 * Buttons that aren't Live parameters (nothing to automate or store): live.text with
 * parameter_enable 0, wired through `prepend <message>` into markov.js. The Remove button
 * has no fixed place: markov.js moves it into the row waiting to be removed.
 */
export const ACTION_BUTTONS = [
  { varname: 'chance_copy', text: 'Copy', message: 'chancecopy', rect: [X0 + 203, TOP, 32, 14] },
  { varname: 'chance_paste', text: 'Paste', message: 'chancepaste', rect: [X0 + 236, TOP, 32, 14] },
  { varname: 'map_remove', text: 'Remove', message: 'removeyes', rect: [DR_REST_X - 2, DR_TOP + 1, 44, 12], outline: true },
];

/**
 * Every and from on the Rules page: number boxes over the drawn fields, so they can be typed
 * into as well as dragged (v0.2.0 design, section 4). Shown only for an Every rule.
 */
const RULE_EDITOR_X = X0 + 128; // rules_view.js EX
export const RULE_NUMBERS = [
  { varname: 'rule_n', message: 'ruleevery', rect: [RULE_EDITOR_X + 34, TOP + 38, 24, 14] },
  { varname: 'rule_k', message: 'rulefrom', rect: [RULE_EDITOR_X + 94, TOP + 38, 24, 14] },
];

/** Roll sliders show the drum's name in a label below instead of "Roll 1". */
export const HIDE_DIAL_NAME = Array.from({ length: 8 }, (_, i) => `Roll ${i + 1}`);

/** Other objects by Scripting Name. */
export const OBJECTS = {};

export function familyRect(varname) {
  const m = /^(name|note|rest|lane)_(\d+)$/.exec(varname);
  if (!m) return null;
  const i = Number(m[2]);
  const y = DR_TOP + i * DR_ROW;
  if (m[1] === 'name') return [DR_NAME_X, y, 72, DR_ROW];
  if (m[1] === 'note') return [DR_NOTE_X, y, 26, DR_ROW];
  if (m[1] === 'rest') return [DR_REST_X, y + 1, DR_BOX, DR_BOX];
  return [PATTERN_X, 18 + i * 16, 200, 15];
}

/** Objects taken out of the device view (kept in the patch): the status line (Apply's look carries
 * it), the text lanes and step box (the pattern view replaces them), and the Start number box and
 * its name (the Start radios replace them; the parameter stays for automation), and the typed-rule
 * entry and menu (the Rules view replaces them; markov.js still takes `rule <text>`). */
export const HIDE_FROM_VIEW = [
  /^sum_\d+$/,
  /^status$/,
  /^lane_\d+$/,
  /^step_num$/,
  /^start_name$/,
  /^cell_\d+_\d+$/,
  /^rule_entry$/,
  /^rules_menu$/,
];

/** live.* controls taken out of view by Long Name (still parameters). */
export const HIDE_CONTROLS = ['Start', 'Remove Rule', 'Clear Rules'];

/** Font sizes set on existing objects (Map page rows use 8 px to fit 14 px rows). */
export const FONT_SIZES = [{ pattern: /^(name|note)_\d+$/, size: 8 }];

/** Map page row pitch, shared with the colour chips view. */
export const DRUM_ROW = DR_ROW;

/**
 * Drawn views: [jsui] objects whose script (device/src/ui/<file>) the build embeds in the device.
 * `playhead`: the clock's step number (display route, outlet 0) goes straight into the view.
 */
export const JSUI_VIEWS = [
  // Pattern grid: on the Rules page its clicks (patternclick ...) go into markov.js.
  { varname: 'pattern_view', file: 'pattern_view.js', rect: [PATTERN_X, 6, 200, 157], playhead: true, toDevice: true },
  { varname: 'drum_chips', file: 'drum_chips.js', rect: [X0, DR_TOP, 10, 8 * DR_ROW], playhead: false },
  // Chance bars: its outlet (setrow ...) goes into markov.js.
  { varname: 'chance_view', file: 'chance_view.js', rect: [X0, TOP + 16, 268, 120], playhead: false, toDevice: true },
  // Map page: the × at the end of each row; its outlet (removeask <i>) goes into markov.js.
  { varname: 'remove_marks', file: 'remove_marks.js', rect: [DR_REMOVE_X, DR_TOP, 12, 8 * DR_ROW], playhead: false, toDevice: true },
  // Rules page: rule list and editor; its outlet (ruleadd, ruleedit ...) goes into markov.js.
  { varname: 'rules_view', file: 'rules_view.js', rect: [X0, TOP, 268, 136], playhead: false, toDevice: true },
];

/** Start radios on the Map page: a toggle per drum, wired `prepend startslot <i>` into markov.js. */
export const START_RADIOS = Array.from({ length: 8 }, (_, i) => ({
  varname: `start_${i}`,
  message: `startslot ${i}`,
  rect: [DR_START_X, DR_TOP + i * DR_ROW + 1, DR_BOX, DR_BOX],
}));

/** Objects deleted from the patch: older layouts' labels, panels and headers. */
export const REMOVE = [/^mkvl_/, /^mkvb_h_/, /^rule_hint$/];

/**
 * Labels the build creates. page: null = always visible, else 'chance' | 'rolls' | 'rules' | 'map'.
 * Scripting names become ui_lbl_<id> or pg_<page>_lbl_<id> (markov.js shows/hides by prefix).
 */
export const LABELS = [
  // Generate
  { id: 'seed', page: null, text: 'Seed', rect: [0, 34, 24, 12], size: 8 }, // size 8 like Steps/Rate, so it shows in full
  { id: 'steps', page: null, text: 'Steps', rect: [6, 90, 30, 12], size: 8 },
  { id: 'rate', page: null, text: 'Rate', rect: [36, 90, 40, 12], size: 8 },
  // Clip output message line, filled and shown by markov.js in Clip mode
  { id: 'clipmsg', page: null, text: '', rect: [8, 125, 68, 20], size: 8 },
  // Chance page
  { id: 'title', page: 'chance', text: 'Plays after\u2026', rect: [X0, TOP + 1, 70, 12] },
  // Rolls page
  { id: 'hits', page: 'rolls', text: 'Hits', rect: [X0 + 180, TOP + 2, 30, 12] },
  { id: 'rollpct', page: 'rolls', text: 'Roll chance %', rect: [X0, TOP + 1, 100, 12], size: 8 },
  // Map page
  { id: 'name', page: 'map', text: 'Name', rect: [DR_NAME_X, TOP, 70, 11], size: 8 },
  { id: 'note', page: 'map', text: 'Note', rect: [DR_NOTE_X, TOP, 50, 11], size: 8 },
  { id: 'rest', page: 'map', text: 'Rest', rect: [DR_REST_X - 3, TOP, 26, 11], size: 8 },
  { id: 'start', page: 'map', text: 'Start', rect: [DR_START_X - 4, TOP, 30, 11], size: 8 },
  { id: 'count', page: 'map', text: 'Notes', rect: [X0, 152, 34, 14] },
];

/** Labels markov.js fills in (chance headers, roll names, note names, version). */
export const NAME_LABELS = [
  ...Array.from({ length: 8 }, (_, i) => ({ varname: `roll_name_${i}`, rect: [X0 + i * ROLL_PITCH, TOP + 100, ROLL_PITCH, 12] })),
  ...Array.from({ length: 8 }, (_, i) => ({ varname: `note_name_${i}`, rect: [DR_NOTE_NAME_X, DR_TOP + i * DR_ROW, 26, DR_ROW], size: 8 })),
  { varname: 'version_label', rect: [X0 + 228, 154, 40, 12], size: 8 },
];

/** The Page tab (Chance / Rolls / Rules / Map) and its cord into markov.js. */
/** Chance page Size | Edge switch: stored, not automatable; its value goes straight to the view. */
export const CHANCE_MODE_TAB = {
  varname: 'chance_mode',
  longName: 'Chance Mode',
  items: ['Size', 'Edge'],
  lines: 1,
  rect: [X0 + 73, TOP, 80, 14],
  target: 'chance_view',
};

export const PAGE_TAB = {
  varname: 'page_tab',
  prependVarname: 'page_prepend',
  longName: 'Page',
  items: ['Chance', 'Rolls', 'Rules', 'Map'],
  lines: 1,
  rect: [X0, 6, 268, 16],
};

/** Device width wiring: markov.js "width N" -> route -> deferlow -> prepend setwidth -> live.thisdevice. */
export const WIDTH_ROUTE = { selectors: ['step', 'refresh', 'seedui', 'width'] };

/** Accent used for the New button's fill (Live's default orange). */
export const ACCENT = [1, 0.612, 0.227, 1];
export const ACCENT_TEXT = [0.1, 0.1, 0.1, 1];

/**
 * Number boxes drawn like Live's own value fields (the tempo box in Live's default theme):
 * a dark fill and no black border. Fixed colours for now; v0.2.0 follows Live's theme.
 */
export const FIELD_STYLED = ['Seed', 'Steps', 'States'];
export const FIELD_STYLE = {
  activebgcolor: [0.18, 0.18, 0.18, 1],
  bordercolor: [0.18, 0.18, 0.18, 1],
};

/**
 * Push banks (design handoff section 5), by Long Name in encoder order. Stored in the patch's
 * parameter list as "parameterbanks", the way Max saves a live.banks setup. Short names stay
 * as they are (Roll Velocity shows "Volume", which fits Push's 8 characters).
 */
export const PUSH_BANKS = [
  { name: 'Main', parameters: ['New Seed', 'Seeded', 'Density', 'Stickiness', 'Gate', 'Velocity', 'Regenerate', 'Write'] },
  { name: 'Rolls', parameters: ['Roll 1', 'Roll 2', 'Roll 3', 'Roll 4', 'Roll 5', 'Roll Count', 'Roll Offset', 'Roll Velocity'] },
  // Owner, 2026-12-08: Clip on Push too, so Write works from Push alone (the handoff had no Clip).
  { name: 'Clip', parameters: ['Clip', 'Write', 'Steps', 'Rate'] },
];
