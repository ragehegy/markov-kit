// Applies device/src/ui-layout.mjs to a patcher document (pure; used by build-device.mjs).
// Moves existing objects, removes the old layout's labels, and (re)creates the new labels,
// the name labels markov.js fills in, and the Page tab with its cord into markov.js.
// Running it twice gives the same result: everything it creates is removed first.
import {
  ACCENT,
  ACTION_BUTTONS,
  ACCENT_TEXT,
  BUTTON_FACES,
  CHANCE_MODE,
  CONTROLS,
  CONTROL_FONT_SIZES,
  CONVERT,
  DEVICE_WIDTH,
  FIELD_STYLE,
  HIDDEN,
  FIELD_STYLED,
  HIDE_DIAL_NAME,
  FONT_SIZES,
  HIDE_CONTROLS,
  HIDE_FROM_VIEW,
  JSUI_VIEWS,
  LABELS,
  MAP_FIELD_STYLE,
  NAME_LABELS,
  NEW_TOGGLES,
  NOTE_COUNT,
  NOTE_NUMBERS,
  OBJECTS,
  PAGE_TAB,
  PUSH_BANKS,
  REMOVE,
  RULE_NUMBERS,
  STATES_MESSAGE,
  WIDTH_ROUTE,
  familyRect,
} from '../device/src/ui-layout.mjs';

export const GENERATED = [
  /^ui_lbl_/,
  /^pg_(chance|rolls|rules|map|drums)_lbl_/,
  /^col_name_\d+$/,
  /^roll_name_\d+$/,
  /^page_tab$/,
  /^page_prepend$/,
  /^panel_(pattern|edit)(_prepend)?$/,
  /^(clip_toggle|write_button|follow_rack)(_prepend)?$/,
  /^(chance_copy|chance_paste|map_remove|map_delete|rule_n|rule_k|note_count)(_prepend)?$/,
  /^face_/,
  /^(remove_marks|map_view)$/,
  /^width_(defer|prepend)$/,
  /^pattern_view$/,
  /^drum_chips$/,
  /^chance_(view|mode)$/,
  /^rules_view$/,
  /^start_\d+(_prepend)?$/,
  /^(note_name|row_name)_\d+$/,
  /^version_label$/,
];
const PATCH_X = 2200; // where created objects sit in the (hidden) patching view

function longNameOf(box) {
  return box.saved_attribute_attributes?.valueof?.parameter_longname;
}

function matches(patterns, varname) {
  return Boolean(varname) && patterns.some((re) => re.test(varname));
}

function idNumber(id) {
  return Number(String(id).split('-')[1]) || 0;
}

function labelVarname(label) {
  return label.page ? `pg_${label.page}_lbl_${label.id}` : `ui_lbl_${label.id}`;
}

function comment(id, varname, text, rect, y, opts = {}) {
  return {
    box: {
      fontsize: opts.size ?? 9.0,
      ...(opts.bold ? { fontface: 1 } : {}),
      ...(opts.center ? { textjustification: 1 } : {}),
      id,
      maxclass: 'comment',
      numinlets: 1,
      numoutlets: 0,
      patching_rect: [PATCH_X, y, 200, 17],
      presentation: 1,
      presentation_rect: rect,
      text,
      varname,
    },
  };
}

/** The Page tab: a stored-only live.tab (a view switch, not automatable). */
function pageTab(id, y) {
  const spec = PAGE_TAB;
  return {
    box: {
      id,
      maxclass: 'live.tab',
      num_lines_patching: spec.lines,
      num_lines_presentation: spec.lines,
      numinlets: 1,
      numoutlets: 3,
      outlettype: ['', '', 'float'],
      parameter_enable: 1,
      patching_rect: [PATCH_X, y, 50, 60],
      presentation: 1,
      presentation_rect: spec.rect,
      saved_attribute_attributes: {
        valueof: {
          parameter_enum: spec.items,
          parameter_initial: [0],
          parameter_initial_enable: 1,
          parameter_invisible: 1,
          parameter_longname: spec.longName,
          parameter_mmax: spec.items.length - 1,
          parameter_shortname: spec.longName,
          parameter_type: 2,
          parameter_unitstyle: 9,
        },
      },
      varname: spec.varname,
    },
  };
}

function prependPage(id, y) {
  return {
    box: {
      id,
      maxclass: 'newobj',
      numinlets: 1,
      numoutlets: 1,
      outlettype: [''],
      patching_rect: [PATCH_X, y, 80, 22],
      text: 'prepend page',
      varname: PAGE_TAB.prependVarname,
    },
  };
}

function line(from, to, outlet = 0) {
  return { patchline: { destination: [to, 0], source: [from, outlet] } };
}

function newobj(id, varname, text, y, outlets = 1) {
  return {
    box: {
      id,
      maxclass: 'newobj',
      numinlets: 1,
      numoutlets: outlets,
      outlettype: Array(outlets).fill(''),
      patching_rect: [PATCH_X, y, 110, 22],
      text,
      varname,
    },
  };
}

/** A live.text toggle that is stored with the Set but not automatable (a view switch). */
function liveTextToggle(id, spec, rect, y) {
  return {
    box: {
      id,
      maxclass: 'live.text',
      mode: spec.mode === undefined ? 1 : spec.mode,
      numinlets: 1,
      numoutlets: 2,
      outlettype: ['', ''],
      parameter_enable: 1,
      patching_rect: [PATCH_X, y, 44, 15],
      presentation: 1,
      presentation_rect: rect,
      saved_attribute_attributes: {
        valueof: {
          parameter_enum: spec.items ?? ['off', 'on'],
          parameter_initial: [spec.initial ?? 0],
          parameter_initial_enable: 1,
          parameter_invisible: spec.automatable ? 0 : 1,
          parameter_longname: spec.longName,
          parameter_mmax: 1,
          parameter_shortname: spec.longName,
          parameter_type: 2,
        },
      },
      text: spec.text,
      texton: spec.texton ?? spec.text,
      ...(spec.mode === 0 ? CLEAR : {}),
      ...(spec.colors ? twoColors(spec.colors) : {}),
      varname: spec.varname,
    },
  };
}

const NONE = [0, 0, 0, 0];
/** A push button without its own fill: the square face behind it shows. Its text lights up while pressed. */
const CLEAR = { bgcolor: NONE, bgoncolor: NONE, activebgcolor: NONE, activebgoncolor: NONE, bordercolor: NONE, focusbordercolor: NONE, activetextoncolor: ACCENT };

/** A live.numbox that only takes input; the view behind it draws the value. */
const INVISIBLE_NUMBER = Object.fromEntries(
  ['textcolor', 'activebgcolor', 'bordercolor', 'focusbordercolor', 'slidercolor', 'activeslidercolor', 'tricolor', 'activetricolor', 'tricolor2', 'activetricolor2', 'lcdbgcolor', 'lcdcolor', 'inactivelcdcolor'].map((name) => [name, NONE]),
);

/** A switch with its own fill on each side (Size orange, Edge blue). */
function twoColors({ off, on, text }) {
  return { bgcolor: off, activebgcolor: off, bgoncolor: on, activebgoncolor: on, textcolor: text, activetextcolor: text, textoncolor: text, activetextoncolor: text };
}

/** The square behind a push button: shows no text, ignores the mouse, is no parameter. */
function buttonFace(id, spec, y) {
  const fill = spec.accentFill ? { bgcolor: ACCENT, activebgcolor: ACCENT } : {};
  return {
    box: {
      id,
      ignoreclick: 1,
      maxclass: 'live.text',
      mode: 1,
      numinlets: 1,
      numoutlets: 2,
      outlettype: ['', ''],
      parameter_enable: 0,
      patching_rect: [PATCH_X, y, 44, 15],
      presentation: 1,
      presentation_rect: spec.rect,
      text: ' ',
      texton: ' ',
      ...fill,
      varname: spec.varname,
    },
  };
}

/** A live.text button that is not a Live parameter (Copy, Paste, Delete). */
function actionButton(id, spec, y) {
  return {
    box: {
      id,
      maxclass: 'live.text',
      mode: 0,
      numinlets: 1,
      numoutlets: 2,
      outlettype: ['', ''],
      parameter_enable: 0,
      patching_rect: [PATCH_X, y, 44, 15],
      presentation: 1,
      presentation_rect: spec.rect,
      text: spec.text,
      texton: spec.text,
      ...CLEAR,
      varname: spec.varname,
    },
  };
}

/** A Max number box drawn like a value field: drag it, or click, type and press Enter. */
function numberBox(id, spec, y) {
  return {
    box: {
      id,
      maxclass: 'number',
      fontname: 'Arial',
      fontsize: 9.0,
      bgcolor: [0.235, 0.235, 0.235, 1],
      textcolor: [0.824, 0.824, 0.824, 1],
      tricolor: [0.235, 0.235, 0.235, 1],
      triangle: 0,
      minimum: 1,
      maximum: 64,
      numinlets: 1,
      numoutlets: 2,
      outlettype: ['', 'bang'],
      parameter_enable: 0,
      patching_rect: [PATCH_X, y, 50, 22],
      presentation: 1,
      presentation_rect: spec.rect,
      varname: spec.varname,
    },
  };
}

/** note_0 is the Hidden parameter "Note 1", and so on. */
function hiddenNumber(box) {
  const name = `${NOTE_NUMBERS.parameterName} ${idNumber(box.varname.replace('note_', 'obj-')) + 1}`;
  const valueof = { ...box.saved_attribute_attributes.valueof, parameter_longname: name, parameter_shortname: name };
  return { ...box, parameter_enable: 1, saved_attribute_attributes: { valueof } };
}

/** The Notes count: a Live number box, Hidden from Live's Undo and automation, drawn like the other fields. */
function countBox(id, spec, y) {
  const names = { parameter_longname: spec.longName, parameter_shortname: spec.longName };
  const valueof = { ...names, parameter_invisible: HIDDEN, parameter_mmin: spec.min, parameter_mmax: spec.max, parameter_type: 1, parameter_unitstyle: 0 };
  return {
    box: {
      id,
      maxclass: 'live.numbox',
      numinlets: 1,
      numoutlets: 2,
      outlettype: ['', 'float'],
      parameter_enable: 1,
      patching_rect: [PATCH_X, y, 44, 15],
      presentation: 1,
      presentation_rect: spec.rect,
      varname: spec.varname,
      saved_attribute_attributes: { valueof },
      ...FIELD_STYLE,
    },
  };
}

/** Turns an existing control into the object type the design asks for, keeping its parameter. */
function convertBox(box, conv) {
  if (conv.maxclass === 'live.numbox') {
    const valueof = { ...box.saved_attribute_attributes?.valueof, ...conv.valueof };
    const { showname: _name, ...rest } = box;
    return { ...rest, ...INVISIBLE_NUMBER, maxclass: 'live.numbox', numoutlets: 2, outlettype: ['', 'float'], saved_attribute_attributes: { ...box.saved_attribute_attributes, valueof } };
  }
  if (conv.maxclass === 'live.dial') {
    const valueof = { parameter_mmax: 127, ...box.saved_attribute_attributes.valueof, ...(conv.valueof || {}) };
    return {
      ...box,
      maxclass: 'live.dial',
      ...(conv.tiny ? { appearance: 1 } : {}), // a small knob with its number beside it
      numoutlets: 2,
      outlettype: ['', 'float'],
      saved_attribute_attributes: { ...box.saved_attribute_attributes, valueof },
    };
  }
  return {
    ...box,
    maxclass: 'live.text',
    mode: conv.mode,
    numinlets: 1,
    numoutlets: 2,
    outlettype: ['', ''],
    text: conv.text,
    texton: conv.text,
    ...(conv.mode === 0 ? CLEAR : {}),
    ...(conv.fontsize ? { fontsize: conv.fontsize } : {}),
    ...(conv.bold ? { fontface: 1 } : {}),
    ...(conv.accentFill
      ? { textcolor: ACCENT_TEXT, textoncolor: ACCENT_TEXT, activetextcolor: ACCENT_TEXT, activetextoncolor: [1, 1, 1, 1] }
      : {}),
  };
}

function jsuiBox(id, view, y) {
  return {
    box: {
      id,
      border: 0,
      filename: view.file,
      maxclass: 'jsui',
      numinlets: 1,
      numoutlets: 1,
      outlettype: [''],
      parameter_enable: 0,
      patching_rect: [PATCH_X, y, view.rect[2], view.rect[3]],
      presentation: 1,
      presentation_rect: view.rect,
      varname: view.varname,
    },
  };
}

function isWidthRoute(box) {
  return box.maxclass === 'newobj' && /^route step refresh seedui\b/.test(box.text || '');
}

function withWidthSelector(box) {
  const selectors = WIDTH_ROUTE.selectors;
  return { ...box, text: `route ${selectors.join(' ')}`, numoutlets: selectors.length + 1, outlettype: Array(selectors.length + 1).fill('') };
}

function placeExisting(box, found) {
  const long = longNameOf(box);
  let rect = null;
  if (long && CONTROLS[long]) {
    rect = CONTROLS[long];
    found.add(`control:${long}`);
  } else if (box.varname && OBJECTS[box.varname]) {
    rect = OBJECTS[box.varname];
    found.add(`object:${box.varname}`);
  } else if (box.varname) {
    rect = familyRect(box.varname);
  }
  let next = long && CONVERT[long] ? convertBox(box, CONVERT[long]) : box;
  if (NOTE_NUMBERS.pattern.test(box.varname || '')) next = hiddenNumber(convertBox(box, NOTE_NUMBERS));
  if (isWidthRoute(next)) next = withWidthSelector(next);
  if (next.text === STATES_MESSAGE.from) next = { ...next, text: STATES_MESSAGE.to };
  if (rect) next = { ...next, presentation: 1, presentation_rect: rect };
  if (matches(HIDE_FROM_VIEW, box.varname) || (long && HIDE_CONTROLS.includes(long))) next = { ...next, presentation: 0 };
  const font = FONT_SIZES.find((f) => f.pattern.test(box.varname || ''));
  if (font) next = { ...next, fontsize: font.size };
  if (MAP_FIELD_STYLE.pattern.test(box.varname || '')) next = { ...next, ...MAP_FIELD_STYLE.attributes };
  if (long && CONTROL_FONT_SIZES[long]) next = { ...next, fontsize: CONTROL_FONT_SIZES[long] };
  if (long && HIDE_DIAL_NAME.includes(long)) next = { ...next, showname: 0 };
  if (long && FIELD_STYLED.includes(long)) next = { ...next, ...FIELD_STYLE };
  return next;
}

/** Pure: returns { doc, report } with the layout applied. */
export function applyLayout(doc) {
  const p = doc.patcher;
  const doomed = new Set(
    p.boxes.filter(({ box }) => matches(REMOVE, box.varname) || matches(GENERATED, box.varname)).map(({ box }) => box.id),
  );
  const found = new Set();
  const kept = p.boxes.filter(({ box }) => !doomed.has(box.id)).map(({ box }) => ({ box: placeExisting(box, found) }));
  const markov = kept.find(({ box }) => box.varname === 'markov');
  if (!markov) throw new Error('device-layout: no object with Scripting Name "markov"');

  let nextId = Math.max(...kept.map(({ box }) => idNumber(box.id))) + 1;
  const newId = () => `obj-${nextId++}`;
  let y = 40;
  const nextY = () => (y += 24);

  const labels = LABELS.map((l) => comment(newId(), labelVarname(l), l.text, l.rect, nextY(), l));
  const names = NAME_LABELS.map((n) => comment(newId(), n.varname, '', n.rect, nextY(), { size: n.size }));
  const tab = pageTab(newId(), nextY());
  const prepend = prependPage(newId(), (y += 70));

  const toggles = NEW_TOGGLES.map((spec) => {
    const toggle = liveTextToggle(newId(), spec, CONTROLS[spec.longName], (y += 30));
    const pre = newobj(newId(), `${spec.varname}_prepend`, `prepend ${spec.message}`, (y += 30));
    found.add(`control:${spec.longName}`);
    return { spec, toggle, pre };
  });

  const route = kept.find(({ box }) => isWidthRoute(box));
  const thisDevice = kept.find(({ box }) => box.maxclass === 'newobj' && /^live\.thisdevice\b/.test(box.text || ''));
  if (!route || !thisDevice) throw new Error('device-layout: width wiring needs the display route and live.thisdevice');
  const widthDefer = newobj(newId(), 'width_defer', 'deferlow', (y += 30));
  const widthPrepend = newobj(newId(), 'width_prepend', 'prepend setwidth', (y += 30));
  const widthOutlet = WIDTH_ROUTE.selectors.indexOf('width');
  const views = JSUI_VIEWS.map((view) => ({ view, box: jsuiBox(newId(), view, (y += 170)) }));
  const modeButton = liveTextToggle(newId(), CHANCE_MODE, CHANCE_MODE.rect, (y += 70));
  const modeTarget = views.find(({ view }) => view.varname === CHANCE_MODE.target);
  const faces = BUTTON_FACES.map((spec) => buttonFace(newId(), spec, (y += 30)));

  const actions = [...ACTION_BUTTONS.map((spec) => ({ spec, box: actionButton(newId(), spec, (y += 30)) })), ...RULE_NUMBERS.map((spec) => ({ spec, box: numberBox(newId(), spec, (y += 30)) })), { spec: NOTE_COUNT, box: countBox(newId(), NOTE_COUNT, (y += 30)) }].map(
    ({ spec, box }) => ({ box, pre: newobj(newId(), `${spec.varname}_prepend`, `prepend ${spec.message}`, (y += 30)) }),
  );

  const lines = [
    ...p.lines.filter((l) => !doomed.has(l.patchline.source[0]) && !doomed.has(l.patchline.destination[0])),
    line(tab.box.id, prepend.box.id),
    line(prepend.box.id, markov.box.id),
    ...toggles.flatMap(({ toggle, pre }) => [line(toggle.box.id, pre.box.id), line(pre.box.id, markov.box.id)]),
    line(route.box.id, widthDefer.box.id, widthOutlet),
    line(widthDefer.box.id, widthPrepend.box.id),
    line(widthPrepend.box.id, thisDevice.box.id),
    ...views.filter(({ view }) => view.playhead).map(({ box }) => line(route.box.id, box.box.id, 0)),
    ...views.filter(({ view }) => view.toDevice).map(({ box }) => line(box.box.id, markov.box.id)),
    ...(modeTarget ? [line(modeButton.box.id, modeTarget.box.box.id)] : []),
    ...actions.flatMap(({ box, pre }) => [line(box.box.id, pre.box.id), line(pre.box.id, markov.box.id)]),
  ];
  const parameters = Object.fromEntries(Object.entries(p.parameters || {}).filter(([id]) => !doomed.has(id)));
  parameters[tab.box.id] = [PAGE_TAB.longName, PAGE_TAB.longName, 0];
  parameters[modeButton.box.id] = [CHANCE_MODE.longName, CHANCE_MODE.longName, 0];
  for (const { box } of [...kept, ...actions.map((a) => a.box)]) {
    if (box.saved_attribute_attributes?.valueof?.parameter_invisible === HIDDEN) parameters[box.id] = [longNameOf(box), longNameOf(box), 0];
  }
  for (const { spec, toggle } of toggles) parameters[toggle.box.id] = [spec.longName, spec.longName, 0];
  parameters.parameterbanks = Object.fromEntries(
    PUSH_BANKS.map((bank, index) => [String(index), { index, name: bank.name, parameters: bank.parameters }]),
  );

  const missing = [
    ...Object.keys(CONTROLS).filter((n) => !found.has(`control:${n}`)),
    ...Object.keys(OBJECTS).filter((n) => !found.has(`object:${n}`)),
  ];
  // The first box is the front one. The drawn views fill what they cover, so everything that
  // sits on a view comes before it (Every and from were hidden behind the Rules view), and
  // the button faces come after their buttons.
  const created = [
    ...labels,
    ...names,
    tab,
    prepend,
    ...toggles.flatMap(({ toggle, pre }) => [toggle, pre]),
    widthDefer,
    widthPrepend,
    modeButton,
    ...actions.flatMap(({ box, pre }) => [box, pre]),
    ...faces,
    ...views.map(({ box }) => box),
  ];
  const patcher = {
    ...p,
    devicewidth: DEVICE_WIDTH,
    boxes: [...kept, ...created],
    lines,
    parameters,
  };
  return { doc: { ...doc, patcher }, report: { removed: doomed.size, created: created.length, missing } };
}
