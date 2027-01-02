// Presentation layout of the device, applied by `npm run build:device`.
// Rects are [x, y, width, height] in device pixels; Live shows a 169 px tall strip.
// Design: docs/build/UI_V2_PLAN.md (UI v2).
//
//   Core 0-176 (Generate 0-84, Feel 85-176) | Pattern 177-389 | Editor 389-670
// Pattern and Edit fold out (toggles at the bottom of Feel); markov.js hides them, sends
// the device width, and slides the editor left when Pattern is closed.
// Editor: tab bar (Chance | Rules | Map) over a 268 x 136 content area.
// The Rules page is one drawn view (rules_view.js); the Map page is a drawn table behind its
// controls (map_view.js), whose rows markov.js spaces by the number of notes.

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

// Map page: a table (colour, name, note, roll, type, remove), a line, and the Rolls knobs.
/** Where the rows start; markov.js gives each row min(20, 106 / notes) px. */
export const MAP_TOP = TOP + 10;
/** Columns as [x, width] from the page's left edge; map_view.js draws the same ones. */
export const MAP_COLUMNS = { color: [0, 8], name: [12, 67], note: [82, 42], roll: [127, 42], type: [172, 30], remove: [205, 12] };
const MAP_ROW = 13; // as laid out for 8 notes; markov.js spreads fewer notes out
const MAP_FIELD = 11;
const ROLLS_X = X0 + 230; // right column
const KNOB_PITCH = 40;
const FOOTER_Y = 148;
const mapX = (column) => X0 + MAP_COLUMNS[column][0];
const mapRowY = (i) => MAP_TOP + i * MAP_ROW + 1;
const knobRect = (i) => [ROLLS_X - 1, MAP_TOP + 14 + i * KNOB_PITCH, 42, 23];

/** live.* controls by Long Name. */
export const CONTROLS = {
  // Generate column (0-84), v0.2.0 handoff: docs/design/HANDOFF_V0_2_0.md section 2
  'New Seed': [8, 6, 70, 22],
  Seed: [30, 31, 48, 16], // Seed, Steps and Rate share one column: label left, field right
  Seeded: [8, 50, 70, 16],
  Regenerate: [8, 69, 40, 16],
  'Auto Regen': [52, 69, 26, 16],
  Steps: [30, 88, 48, 16],
  Rate: [30, 107, 48, 16],
  Write: [8, 149, 40, 14],
  Clip: [52, 149, 26, 14],
  // Feel column (85-176)
  Density: [86, 6, 44, 48],
  Stickiness: [131, 6, 44, 48],
  Gate: [86, 72, 44, 48],
  Velocity: [131, 72, 44, 48],
  Pattern: [86, 151, 43, 14],
  Edit: [132, 151, 43, 14],
  // Chance page header: Plays after… | Size or Edge | Normalize | Copy | Paste
  Normalize: [X0 + 154, TOP, 48, 14],
  // Map page, right column
  'Roll Count': knobRect(0),
  'Roll Offset': knobRect(1),
  'Roll Velocity': knobRect(2),
  // Map page footer: Notes [count] | Follow Rack | Reset
  States: [X0 + 28, FOOTER_Y, 22, 14],
  'Follow Rack': [X0 + 92, FOOTER_Y, 56, 14],
  Reset: [X0 + 152, FOOTER_Y, 32, 14],
};
for (let i = 0; i < 8; i += 1) CONTROLS[`Roll ${i + 1}`] = [mapX('roll'), mapRowY(i), MAP_COLUMNS.roll[1], MAP_FIELD];

/**
 * Controls whose object type changes to match the design: buttons and toggles become
 * live.text (labelled buttons), Velocity becomes a dial, the roll controls
 * become dials. Long Names
 * stay the same, so automation and mappings keep working.
 */
export const CONVERT = {
  'New Seed': { maxclass: 'live.text', mode: 0, text: 'New', fontsize: 12, bold: true, accentFill: true },
  Regenerate: { maxclass: 'live.text', mode: 0, text: 'Apply' },
  Seeded: { maxclass: 'live.text', mode: 1, text: 'Lock' },
  'Auto Regen': { maxclass: 'live.text', mode: 1, text: 'Auto' },
  Velocity: { maxclass: 'live.dial' },
  'Roll Count': { maxclass: 'live.dial', tiny: true },
  'Roll Offset': { maxclass: 'live.dial', tiny: true },
  'Roll Velocity': { maxclass: 'live.dial', tiny: true },
  Normalize: { maxclass: 'live.text', mode: 0, text: 'Normalize' },
  Reset: { maxclass: 'live.text', mode: 0, text: 'Reset' },
};
// Roll %: Live's smallest dial is 23 px high, a Map row can be 13. So the knob and its number
// are drawn by map_view.js, and an invisible live.numbox on top takes the mouse, typing, MIDI
// mapping and automation.
/**
 * Roll chances run from 0 to 100; markov.js divides by 100. Unit style 5 is Live's percent: the
 * custom "%d %%" of v0.2.1 showed "%" and no number.
 */
// Float, not int: a Set or preset saved before v0.2.0 holds 0-to-1 values, which an int slider
// would round to 0 before markov.js can convert them (see convertLegacyRolls).
export const ROLL_PERCENT = { parameter_mmax: 100, parameter_type: 0, parameter_unitstyle: 5, parameter_units: '' };
for (let i = 0; i < 8; i += 1) CONVERT[`Roll ${i + 1}`] = { maxclass: 'live.numbox', clear: true, valueof: ROLL_PERCENT };

/**
 * Map page note boxes: Live's own number box instead of Max's, invisible like the Roll ones, with
 * map_view.js drawing the number and the note name. The notes are saved with the names and
 * chances, so for Live these are Hidden parameters: not stored, not automated and not in its
 * Undo history. (A Live number box that is no parameter at all has no range and draws no value.)
 */
export const HIDDEN = 2;
export const NOTE_NUMBERS = {
  pattern: /^note_\d+$/,
  maxclass: 'live.numbox',
  clear: true,
  parameterName: 'Note',
  valueof: { parameter_invisible: HIDDEN, parameter_mmin: -1, parameter_mmax: 127, parameter_type: 1, parameter_unitstyle: 0 },
};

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
 * parameter_enable 0, wired through `prepend <message>` into markov.js.
 */
export const ACTION_BUTTONS = [
  { varname: 'chance_copy', text: 'Copy', message: 'chancecopy', rect: [X0 + 203, TOP, 32, 14] },
  { varname: 'chance_paste', text: 'Paste', message: 'chancepaste', rect: [X0 + 236, TOP, 32, 14] },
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

/**
 * The Notes count on the Map page: a Hidden parameter, like the note boxes. markov.js shows the
 * count after a removal or an Undo; writing that to an ordinary parameter is a new Undo step for
 * Live, which ends Redo and sends the next Undo in circles. The "States" parameter stays, out of
 * view, for automation, MIDI mapping and presets; it has its own message.
 */
export const NOTE_COUNT = { varname: 'note_count', longName: 'Note Count', message: 'numstates', rect: CONTROLS.States, min: 2, max: 8 };
export const STATES_MESSAGE = { from: 'prepend numstates', to: 'prepend statesparam' };

/**
 * Live draws a push button (live.text, mode 0) as a pill and a switch (mode 1) as a square.
 * So that every button looks the same, each push button is drawn without a fill, on top of a
 * square "face": a live.text in switch mode that shows no text and ignores the mouse.
 * markov.js puts Apply's and Write's orange outline on the face.
 */
export const BUTTON_FACES = [
  { varname: 'face_new', rect: CONTROLS['New Seed'], accentFill: true },
  { varname: 'face_apply', rect: CONTROLS.Regenerate },
  { varname: 'face_write', rect: CONTROLS.Write },
  { varname: 'face_chance_normalize', rect: CONTROLS.Normalize },
  { varname: 'face_map_reset', rect: CONTROLS.Reset },
  ...ACTION_BUTTONS.map(({ varname, rect }) => ({ varname: `face_${varname}`, rect })),
];

/** Dials without their Long Name: a label or the row says what they are. */
export const HIDE_DIAL_NAME = ['Roll Count', 'Roll Offset', 'Roll Velocity'];

/** Other objects by Scripting Name. */
export const OBJECTS = {};

export function familyRect(varname) {
  const m = /^(name|note|lane)_(\d+)$/.exec(varname);
  if (!m) return null;
  const i = Number(m[2]);
  if (m[1] === 'name') return [mapX('name'), mapRowY(i), MAP_COLUMNS.name[1], MAP_FIELD];
  if (m[1] === 'note') return [mapX('note'), mapRowY(i), MAP_COLUMNS.note[1], MAP_FIELD];
  return [PATTERN_X, 18 + i * 16, 200, 15];
}

/** Objects taken out of the device view (kept in the patch): the status line (Apply's look carries
 * it), the text lanes and step box (the pattern view replaces them), and the Start number box and
 * its name and the Rest boxes (the Type switch replaces them; the Start parameter stays for automation), and the typed-rule entry and menu (the Rules view replaces them; markov.js still takes `rule <text>`). */
export const HIDE_FROM_VIEW = [
  /^sum_\d+$/,
  /^status$/,
  /^lane_\d+$/,
  /^step_num$/,
  /^start_name$/,
  /^rest_\d+$/,
  /^cell_\d+_\d+$/,
  /^rule_entry$/,
  /^rules_menu$/,
];

/** live.* controls taken out of view by Long Name (still parameters). */
export const HIDE_CONTROLS = ['States', 'Start', 'Remove Rule', 'Clear Rules'];

/** Font sizes set on existing objects (Map page rows are as low as 13 px). */
export const FONT_SIZES = [{ pattern: /^(name|note)_\d+$/, size: 8 }];

/** Map page name boxes: no fill, frame or triangle; map_view.js draws the field behind them. */
export const MAP_FIELD_STYLE = {
  pattern: /^name_\d+$/,
  attributes: { bgcolor: [0, 0, 0, 0], textcolor: [0.824, 0.824, 0.824, 1], bordercolor: [0, 0, 0, 0], border: 0, rounded: 0, triangle: 0 },
};

/** Font sizes of live.* controls by Long Name: the largest seed (16777215) fits its box, 48 px
 * wide (at 46 px Live drops the last digit). */
export const CONTROL_FONT_SIZES = { Seed: 9 };

/**
 * Drawn views: [jsui] objects whose script (device/src/ui/<file>) the build embeds in the device.
 * `playhead`: the clock's step number (display route, outlet 0) goes straight into the view.
 */
export const JSUI_VIEWS = [
  // Pattern grid: on the Rules page its clicks (patternclick ...) go into markov.js.
  { varname: 'pattern_view', file: 'pattern_view.js', rect: [PATTERN_X, 6, 200, 157], playhead: true, toDevice: true },
  // Chance bars: its outlet (setrow ...) goes into markov.js.
  { varname: 'chance_view', file: 'chance_view.js', rect: [X0, TOP + 16, 268, 120], playhead: false, toDevice: true },
  // Map page: the table behind its controls; its clicks (nexttype, removenote) go into markov.js.
  { varname: 'map_view', file: 'map_view.js', rect: [X0, TOP, 224, 136], playhead: false, toDevice: true },
  // Rules page: rule list and editor; its outlet (ruleadd, ruleedit ...) goes into markov.js.
  { varname: 'rules_view', file: 'rules_view.js', rect: [X0, TOP, 268, 136], playhead: false, toDevice: true },
];

/** Objects deleted from the patch: older layouts' labels, panels and headers. */
export const REMOVE = [/^mkvl_/, /^mkvb_h_/, /^rule_hint$/];

/**
 * Labels the build creates. page: null = always visible, else 'chance' | 'rules' | 'map'.
 * Scripting names become ui_lbl_<id> or pg_<page>_lbl_<id> (markov.js shows/hides by prefix).
 */
export const LABELS = [
  // Generate
  { id: 'seed', page: null, text: 'Seed', rect: [2, 33, 28, 12], size: 8 },
  { id: 'steps', page: null, text: 'Steps', rect: [2, 90, 28, 12], size: 8 },
  { id: 'rate', page: null, text: 'Rate', rect: [2, 109, 28, 12], size: 8 },
  // Clip output message (two lines), filled and shown by markov.js in Clip mode
  { id: 'clipmsg', page: null, text: '', rect: [4, 125, 78, 22], size: 8 },
  // Chance page
  { id: 'title', page: 'chance', text: 'Plays after\u2026', rect: [X0, TOP + 1, 70, 12] },
  // Map page
  { id: 'name', page: 'map', text: 'Name', rect: [mapX('name') - 3, TOP - 1, 60, 11], size: 8 },
  { id: 'note', page: 'map', text: 'Note', rect: [mapX('note') - 3, TOP - 1, 44, 11], size: 8 },
  { id: 'roll', page: 'map', text: 'Roll %', rect: [mapX('roll') - 3, TOP - 1, 44, 11], size: 8 },
  { id: 'type', page: 'map', text: 'Type', rect: [mapX('type') - 3, TOP - 1, 30, 11], size: 8 },
  { id: 'count', page: 'map', text: 'Notes', rect: [X0 - 3, FOOTER_Y, 32, 14] },
  { id: 'rolls', page: 'map', text: 'Rolls', rect: [ROLLS_X, TOP - 1, 38, 11], size: 8, center: true },
  ...['Hits', 'Where', 'Volume'].map((text, i) => ({ id: text.toLowerCase(), page: 'map', text, rect: [ROLLS_X - 2, MAP_TOP + 2 + i * KNOB_PITCH, 42, 12], size: 8, center: true })),
];

/** Labels markov.js fills in. */
export const NAME_LABELS = [{ varname: 'version_label', rect: [X0 + 185, FOOTER_Y + 1, 38, 12], size: 8 }];

/** Light blue of Live's dials: the Edge side of the Size / Edge button. */
const EDGE_BLUE = [0.286, 0.776, 0.867, 1];

/**
 * Chance page: one button that reads Size (orange) or Edge (blue); a click switches. Stored,
 * not automatable; its value goes straight to the view.
 */
export const CHANCE_MODE = {
  varname: 'chance_mode',
  longName: 'Chance Mode',
  text: 'Size',
  texton: 'Edge',
  items: ['Size', 'Edge'],
  rect: [X0 + 114, TOP, 36, 14],
  colors: { off: [1, 0.612, 0.227, 1], on: EDGE_BLUE, text: [0.1, 0.1, 0.1, 1] },
  target: 'chance_view',
};

/** The Page tab (Chance / Rules / Map) and its cord into markov.js. */
export const PAGE_TAB = {
  varname: 'page_tab',
  prependVarname: 'page_prepend',
  longName: 'Page',
  items: ['Chance', 'Rules', 'Map'],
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
export const FIELD_STYLED = ['Seed', 'Steps'];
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
