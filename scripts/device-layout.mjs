// Applies device/src/ui-layout.mjs to a patcher document (pure; used by build-device.mjs).
// Moves existing objects, removes the old layout's labels, and (re)creates the new labels,
// the name labels markov.js fills in, and the Page tab with its cord into markov.js.
// Running it twice gives the same result: everything it creates is removed first.
import {
  CONTROLS,
  DEVICE_WIDTH,
  HIDE_DIAL_NAME,
  HIDE_FROM_VIEW,
  LABELS,
  NAME_LABELS,
  OBJECTS,
  PAGE_TAB,
  REMOVE,
  familyRect,
} from '../device/src/ui-layout.mjs';

const GENERATED = [/^ui_lbl_/, /^pg_(drums|rolls|rules)_lbl_/, /^col_name_\d+$/, /^roll_name_\d+$/, /^page_tab$/, /^page_prepend$/];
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

function pageTab(id, y) {
  return {
    box: {
      id,
      maxclass: 'live.tab',
      num_lines_patching: PAGE_TAB.items.length,
      num_lines_presentation: PAGE_TAB.items.length,
      numinlets: 1,
      numoutlets: 3,
      outlettype: ['', '', 'float'],
      parameter_enable: 1,
      patching_rect: [PATCH_X, y, 50, 60],
      presentation: 1,
      presentation_rect: PAGE_TAB.rect,
      saved_attribute_attributes: {
        valueof: {
          parameter_enum: PAGE_TAB.items,
          parameter_initial: [0],
          parameter_initial_enable: 1,
          parameter_invisible: 1,
          parameter_longname: PAGE_TAB.longName,
          parameter_mmax: PAGE_TAB.items.length - 1,
          parameter_shortname: PAGE_TAB.longName,
          parameter_type: 2,
          parameter_unitstyle: 9,
        },
      },
      varname: PAGE_TAB.varname,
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

function line(from, to) {
  return { patchline: { destination: [to, 0], source: [from, 0] } };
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
  let next = box;
  if (rect) next = { ...next, presentation: 1, presentation_rect: rect };
  if (matches(HIDE_FROM_VIEW, box.varname)) next = { ...next, presentation: 0 };
  if (long && HIDE_DIAL_NAME.includes(long)) next = { ...next, showname: 0 };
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
  const names = NAME_LABELS.map((n) => comment(newId(), n.varname, '', n.rect, nextY()));
  const tab = pageTab(newId(), nextY());
  const prepend = prependPage(newId(), (y += 70));
  const lines = [
    ...p.lines.filter((l) => !doomed.has(l.patchline.source[0]) && !doomed.has(l.patchline.destination[0])),
    line(tab.box.id, prepend.box.id),
    line(prepend.box.id, markov.box.id),
  ];
  const parameters = Object.fromEntries(Object.entries(p.parameters || {}).filter(([id]) => !doomed.has(id)));
  parameters[tab.box.id] = [PAGE_TAB.longName, PAGE_TAB.longName, 0];

  const missing = [
    ...Object.keys(CONTROLS).filter((n) => !found.has(`control:${n}`)),
    ...Object.keys(OBJECTS).filter((n) => !found.has(`object:${n}`)),
  ];
  const patcher = {
    ...p,
    devicewidth: DEVICE_WIDTH,
    boxes: [...kept, ...labels, ...names, tab, prepend],
    lines,
    parameters,
  };
  return { doc: { ...doc, patcher }, report: { removed: doomed.size, created: labels.length + names.length + 2, missing } };
}
