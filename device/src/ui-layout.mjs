// Presentation layout of the device, applied by `npm run build:device`.
// Rects are [x, y, width, height] in device pixels; Live shows a 169 px tall strip.
// Design: docs/build/UI_V2_PLAN.md (UI v2, milestone 1: the 176 px core strip).
//
//   Core 0-176 (Generate 0-84, Feel 85-176) | Pattern panel 177-389 | Edit panel 389-821
// Pattern and Edit fold out (toggles at the bottom of Feel); markov.js hides them, sends
// the device width, and slides the Edit panel left when Pattern is closed.
// Until milestones 2-5, Pattern shows the text lanes and Edit holds the v1 Drums/Rolls/Rules
// panel (tab + pages), moved here unchanged.

/** Fold-out widths (core strip, Pattern panel, Edit panel). markov.js mirrors these. */
export const PANEL_WIDTHS = { core: 176, pattern: 213, edit: 432 };

/** Saved device width: the default state (only the core strip), so it doesn't jump on load. */
export const DEVICE_WIDTH = PANEL_WIDTHS.core;

/** Widest the device gets (both panels open); nothing may sit beyond it. */
export const MAX_WIDTH = PANEL_WIDTHS.core + PANEL_WIDTHS.pattern + PANEL_WIDTHS.edit;

const PATTERN_X = 183;
const EDIT_X = PANEL_WIDTHS.core + PANEL_WIDTHS.pattern; // 389, as laid out with Pattern open
const PAGE_X = EDIT_X + 48;
const ROW_H = 15;
const DRUM_TOP = 30;
const CELL_X = PAGE_X + 108;
const CELL_W = 33;
const ROLL_W = 46;

/** live.* controls by Long Name. */
export const CONTROLS = {
  // Generate column (0-84)
  'New Seed': [8, 6, 68, 30],
  Seed: [26, 41, 50, 16],
  Seeded: [8, 62, 68, 16],
  Regenerate: [8, 83, 40, 16],
  'Auto Regen': [52, 83, 24, 16],
  Steps: [8, 113, 32, 16],
  Rate: [44, 113, 32, 16],
  // Feel column (85-176)
  Density: [86, 6, 44, 48],
  Stickiness: [131, 6, 44, 48],
  Gate: [86, 72, 44, 48],
  Velocity: [131, 72, 44, 48],
  Pattern: [86, 151, 43, 14],
  Edit: [132, 151, 43, 14],
  // Edit panel, Drums page (v1 panel until milestone 3)
  States: [PAGE_X + 36, 152, 28, 15],
  Start: [PAGE_X + 102, 152, 24, 15],
  Normalize: [PAGE_X + 202, 152, 15, 15],
  Reset: [PAGE_X + 312, 152, 15, 15],
  // Rolls page
  'Roll Count': [PAGE_X + 32, 98, 30, 15],
  'Roll Offset': [PAGE_X + 92, 82, 44, 48],
  'Roll Velocity': [PAGE_X + 142, 82, 44, 48],
  // Rules page
  'Remove Rule': [PAGE_X, 76, 15, 15],
  'Clear Rules': [PAGE_X + 80, 76, 15, 15],
};
for (let i = 0; i < 8; i += 1) CONTROLS[`Roll ${i + 1}`] = [PAGE_X + i * ROLL_W, 32, 44, 40];

/**
 * Controls whose object type changes to match the design: buttons and toggles become
 * live.text (labelled buttons), Velocity becomes a dial. Long Names stay the same, so
 * automation and mappings keep working.
 */
export const CONVERT = {
  'New Seed': { maxclass: 'live.text', mode: 0, text: 'New', fontsize: 12, bold: true, accentFill: true },
  Regenerate: { maxclass: 'live.text', mode: 0, text: 'Apply' },
  Seeded: { maxclass: 'live.text', mode: 1, text: 'Lock' },
  'Auto Regen': { maxclass: 'live.text', mode: 1, text: 'Auto' },
  Velocity: { maxclass: 'live.dial' },
};

/** New live.text toggles: the fold-out switches, wired through `prepend <message>` into markov.js. */
export const NEW_TOGGLES = [
  { longName: 'Pattern', text: 'Pattern', message: 'pattern', varname: 'panel_pattern' },
  { longName: 'Edit', text: 'Edit', message: 'edit', varname: 'panel_edit' },
];

/** Roll dials show the drum name in a label above instead of "Roll 1". */
export const HIDE_DIAL_NAME = Array.from({ length: 8 }, (_, i) => `Roll ${i + 1}`);

/** Other objects by Scripting Name. */
export const OBJECTS = {
  step_num: [PATTERN_X + 160, 1, 40, 15],
  start_name: [PAGE_X + 128, 152, 60, 14],
  rule_entry: [PAGE_X, 18, 370, 30],
  rules_menu: [PAGE_X, 52, 370, 18],
};

export function familyRect(varname) {
  let m = /^cell_(\d+)_(\d+)$/.exec(varname);
  if (m) return [CELL_X + Number(m[2]) * CELL_W, DRUM_TOP + Number(m[1]) * ROW_H, CELL_W - 1, 14];
  m = /^(name|note|rest|lane)_(\d+)$/.exec(varname);
  if (!m) return null;
  const i = Number(m[2]);
  const y = DRUM_TOP + i * ROW_H;
  if (m[1] === 'name') return [PAGE_X + 2, y, 58, 14];
  if (m[1] === 'note') return [PAGE_X + 62, y, 28, 14];
  if (m[1] === 'rest') return [PAGE_X + 92, y, 14, 14];
  return [PATTERN_X, 18 + i * 16, 200, 15];
}

/** Objects taken out of the device view (kept in the patch). The status line goes: Apply's look carries it;
 * the text lanes and step box go: the drawn pattern view replaces them. */
export const HIDE_FROM_VIEW = [/^sum_\d+$/, /^status$/, /^lane_\d+$/, /^step_num$/];

/**
 * Drawn views: [jsui] objects whose script (device/src/ui/<file>) the build embeds in the device.
 * `playhead`: the clock's step number (display route, outlet 0) goes straight into the view.
 */
export const JSUI_VIEWS = [
  { varname: 'pattern_view', file: 'pattern_view.js', rect: [PATTERN_X, 6, 200, 157], playhead: true },
];

/** Objects deleted from the patch: older layouts' labels, panels and headers. */
export const REMOVE = [/^mkvl_/, /^mkvb_h_/, /^rule_hint$/];

/**
 * Labels the build creates. page: null = always visible, else 'drums' | 'rolls' | 'rules'.
 * Scripting names become ui_lbl_<id> or pg_<page>_lbl_<id> (markov.js shows/hides by prefix).
 */
export const LABELS = [
  // Generate
  { id: 'seed', page: null, text: 'Seed', rect: [6, 41, 22, 16] },
  { id: 'steps', page: null, text: 'Steps', rect: [6, 103, 34, 11] },
  { id: 'rate', page: null, text: 'Rate', rect: [42, 103, 34, 11] },
  // Drums page
  { id: 'title', page: 'drums', text: 'Drums: chance of each next drum (row = now, column = next)', rect: [PAGE_X, 1, 380, 14], bold: true },
  { id: 'drum', page: 'drums', text: 'Drum', rect: [PAGE_X + 2, 16, 58, 14] },
  { id: 'note', page: 'drums', text: 'Note', rect: [PAGE_X + 62, 16, 30, 14] },
  { id: 'rest', page: 'drums', text: 'Rest', rect: [PAGE_X + 88, 16, 20, 14] },
  { id: 'count', page: 'drums', text: 'Drums', rect: [PAGE_X, 152, 36, 14] },
  { id: 'start', page: 'drums', text: 'Start', rect: [PAGE_X + 72, 152, 30, 14] },
  { id: 'even', page: 'drums', text: 'Even out rows', rect: [PAGE_X + 219, 152, 90, 14] },
  { id: 'reset', page: 'drums', text: 'Reset', rect: [PAGE_X + 329, 152, 40, 14] },
  // Rolls page
  { id: 'title', page: 'rolls', text: 'Rolls: quick extra hits after a drum (turn a dial up)', rect: [PAGE_X, 1, 380, 14], bold: true },
  { id: 'hits', page: 'rolls', text: 'Hits', rect: [PAGE_X, 98, 32, 14] },
  // Rules page
  { id: 'title', page: 'rules', text: 'Rules: make a drum more or less likely on chosen steps', rect: [PAGE_X, 1, 380, 14], bold: true },
  { id: 'remove', page: 'rules', text: 'Remove', rect: [PAGE_X + 17, 76, 60, 14] },
  { id: 'clear', page: 'rules', text: 'Clear all', rect: [PAGE_X + 97, 76, 60, 14] },
  { id: 'hint', page: 'rules', text: 'Type a rule and press Return. Examples:', rect: [PAGE_X, 98, 370, 14] },
  { id: 'ex1', page: 'rules', text: 'Kick step % 4 == 0 x16      kick very likely on every beat', rect: [PAGE_X, 114, 370, 14] },
  { id: 'ex2', page: 'rules', text: 'Snare step in [4 12] x0      no snare on steps 4 and 12', rect: [PAGE_X, 130, 370, 14] },
];

/** Name labels markov.js fills in (column headers, roll dial names). */
export const NAME_LABELS = [
  ...Array.from({ length: 8 }, (_, c) => ({ varname: `col_name_${c}`, rect: [CELL_X + c * CELL_W, 16, CELL_W - 1, 14] })),
  ...Array.from({ length: 8 }, (_, i) => ({ varname: `roll_name_${i}`, rect: [PAGE_X + i * ROLL_W, 18, 44, 14] })),
];

/** The Page tab (Drums / Rolls / Rules) and its cord into markov.js. */
export const PAGE_TAB = {
  varname: 'page_tab',
  prependVarname: 'page_prepend',
  longName: 'Page',
  items: ['Drums', 'Rolls', 'Rules'],
  rect: [EDIT_X + 4, 18, 40, 132],
};

/** Device width wiring: markov.js "width N" -> route -> deferlow -> prepend setwidth -> live.thisdevice. */
export const WIDTH_ROUTE = { selectors: ['step', 'refresh', 'seedui', 'width'] };

/** Accent used for the New button's fill (Live's default orange). */
export const ACCENT = [1, 0.612, 0.227, 1];
export const ACCENT_TEXT = [0.1, 0.1, 0.1, 1];
