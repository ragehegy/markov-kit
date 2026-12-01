// Presentation layout of the device, applied by `npm run build:device`.
// Rects are [x, y, width, height] in device pixels; Live shows a 169 px tall strip.
// Spec and rationale: docs/build/UI_REDESIGN.md.
//
// Sections (x):  Play 0-198 | Feel 204-302 | Pattern 308-558 | Tabs 562-604 | Page 608-990
// The Page area holds one of three pages at a time (Drums, Rolls, Rules), switched by the
// Page tab; markov.js hides the other two (see `page` in markov.js).

export const DEVICE_WIDTH = 994;

const PAGE_X = 608;
const ROW_H = 15;
const DRUM_TOP = 30;
const CELL_X = 716;
const CELL_W = 33;
const ROLL_W = 46;

/** live.* controls by Long Name. */
export const CONTROLS = {
  // Play
  'New Seed': [4, 38, 18, 18],
  Regenerate: [4, 62, 15, 15],
  Reset: [100, 62, 15, 15],
  Seeded: [4, 82, 15, 15],
  'Auto Regen': [100, 82, 15, 15],
  Steps: [38, 104, 36, 15],
  Rate: [110, 104, 52, 15],
  Seed: [38, 124, 80, 15],
  // Feel
  Density: [206, 16, 44, 48],
  Stickiness: [254, 16, 44, 48],
  Gate: [206, 84, 44, 48],
  Velocity: [258, 100, 36, 15],
  // Drums page
  States: [PAGE_X + 36, 152, 28, 15],
  Start: [PAGE_X + 102, 152, 24, 15],
  Normalize: [PAGE_X + 202, 152, 15, 15],
  // Rolls page
  'Roll Count': [PAGE_X + 32, 98, 30, 15],
  'Roll Offset': [PAGE_X + 92, 82, 44, 48],
  'Roll Velocity': [PAGE_X + 142, 82, 44, 48],
  // Rules page
  'Remove Rule': [PAGE_X, 76, 15, 15],
  'Clear Rules': [PAGE_X + 80, 76, 15, 15],
};
for (let i = 0; i < 8; i += 1) CONTROLS[`Roll ${i + 1}`] = [PAGE_X + i * ROLL_W, 32, 44, 40];

/** Roll dials show the drum name in a label above instead of "Roll 1". */
export const HIDE_DIAL_NAME = Array.from({ length: 8 }, (_, i) => `Roll ${i + 1}`);

/** Other objects by Scripting Name. Families use a function of the slot numbers. */
export const OBJECTS = {
  status: [4, 18, 194, 14],
  step_num: [500, 1, 40, 15],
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
  return [310, 18 + i * 16, 248, 15];
}

/** Objects taken out of the device view (kept in the patch). */
export const HIDE_FROM_VIEW = [/^sum_\d+$/];

/** Objects deleted from the patch: the old layout's labels, panels and headers. */
export const REMOVE = [/^mkvl_/, /^mkvb_h_/, /^rule_hint$/];

/**
 * Labels the build creates. page: null = always visible, else 'drums' | 'rolls' | 'rules'.
 * Scripting names become ui_lbl_<id> or pg_<page>_lbl_<id> (markov.js shows/hides by prefix).
 */
export const LABELS = [
  // Play
  { id: 'title', page: null, text: 'Markov Kit', rect: [4, 1, 100, 16], size: 11, bold: true },
  { id: 'new', page: null, text: 'New pattern', rect: [25, 39, 90, 15], size: 10, bold: true },
  { id: 'apply', page: null, text: 'Apply changes', rect: [21, 62, 76, 14] },
  { id: 'reset', page: null, text: 'Reset', rect: [117, 62, 60, 14] },
  { id: 'lock', page: null, text: 'Lock pattern', rect: [21, 82, 76, 14] },
  { id: 'auto', page: null, text: 'Auto apply', rect: [117, 82, 70, 14] },
  { id: 'steps', page: null, text: 'Steps', rect: [4, 104, 34, 14] },
  { id: 'rate', page: null, text: 'Rate', rect: [80, 104, 30, 14] },
  { id: 'seed', page: null, text: 'Seed', rect: [4, 124, 34, 14] },
  { id: 'help', page: null, text: 'Hover any control for help', rect: [4, 150, 194, 14] },
  // Feel
  { id: 'feel', page: null, text: 'Feel', rect: [206, 1, 60, 14], bold: true },
  { id: 'velocity', page: null, text: 'Velocity', rect: [252, 84, 50, 14] },
  // Pattern
  { id: 'pattern', page: null, text: 'Pattern', rect: [310, 1, 80, 14], bold: true },
  { id: 'step', page: null, text: 'step', rect: [470, 1, 30, 14] },
  // Drums page
  { id: 'title', page: 'drums', text: 'Drums: chance of each next drum (row = now, column = next)', rect: [PAGE_X, 1, 380, 14], bold: true },
  { id: 'drum', page: 'drums', text: 'Drum', rect: [PAGE_X + 2, 16, 58, 14] },
  { id: 'note', page: 'drums', text: 'Note', rect: [PAGE_X + 62, 16, 30, 14] },
  { id: 'rest', page: 'drums', text: 'Rest', rect: [PAGE_X + 88, 16, 20, 14] },
  { id: 'count', page: 'drums', text: 'Drums', rect: [PAGE_X, 152, 36, 14] },
  { id: 'start', page: 'drums', text: 'Start', rect: [PAGE_X + 72, 152, 30, 14] },
  { id: 'even', page: 'drums', text: 'Even out rows', rect: [PAGE_X + 219, 152, 90, 14] },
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

/** The Page tab and its cord into markov.js. */
export const PAGE_TAB = {
  varname: 'page_tab',
  prependVarname: 'page_prepend',
  longName: 'Page',
  items: ['Drums', 'Rolls', 'Rules'],
  rect: [562, 18, 42, 132],
};
