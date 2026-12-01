// A minimal stand-in for Max's Patcher/Maxobj API, enough for markov.js UI code.
export type FakeObj = {
  maxclass: string;
  varname: string;
  longname?: string;
  hidden: boolean;
  text?: string;
  value?: unknown;
  nextobject: FakeObj | null;
  getattr(name: string): unknown;
  message(...args: unknown[]): void;
};

export function obj(maxclass: string, varname: string, longname?: string): FakeObj {
  const o: FakeObj = {
    maxclass,
    varname,
    longname,
    hidden: false,
    nextobject: null,
    getattr: (name) => (name === '_parameter_longname' ? longname ?? null : null),
    message: (cmd, ...args) => {
      if (cmd === 'set') {
        o.text = args.join(' ');
        o.value = args[0];
      }
    },
  };
  return o;
}

export function fakePatcher(objects: FakeObj[]) {
  objects.forEach((o, i) => {
    o.nextobject = objects[i + 1] ?? null;
  });
  const byName = new Map(objects.map((o) => [o.varname, o]));
  return {
    firstobject: objects[0] ?? null,
    getnamed: (name: string) => byName.get(name) ?? null,
  };
}

/** The UI objects the redesigned device has, enough to test page switching. */
export function deviceObjects(): FakeObj[] {
  const list: FakeObj[] = [obj('comment', 'status')];
  for (let i = 0; i < 8; i += 1) {
    list.push(obj('textedit', `name_${i}`), obj('number', `note_${i}`), obj('toggle', `rest_${i}`));
    list.push(obj('comment', `lane_${i}`), obj('comment', `col_name_${i}`), obj('comment', `roll_name_${i}`));
    list.push(obj('live.dial', `live.dial[${i}]`, `Roll ${i + 1}`));
    for (let c = 0; c < 8; c += 1) list.push(obj('flonum', `cell_${i}_${c}`));
  }
  list.push(
    obj('live.numbox', 'live.numbox[0]', 'States'),
    obj('live.button', 'live.button[0]', 'Normalize'),
    obj('live.button', 'live.button[1]', 'Remove Rule'),
    obj('live.numbox', 'live.numbox[1]', 'Steps'),
    obj('textedit', 'rule_entry'),
    obj('umenu', 'rules_menu'),
    obj('comment', 'pg_rules_lbl_title'),
    obj('comment', 'pg_drums_lbl_title'),
    obj('comment', 'ui_lbl_play'),
  );
  return list;
}
