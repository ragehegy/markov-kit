// A minimal stand-in for Max's Patcher/Maxobj API, enough for markov.js UI code.
export type FakeObj = {
  maxclass: string;
  varname: string;
  longname?: string;
  hidden: boolean;
  text?: string;
  value?: unknown;
  rect: number[];
  attrs: Record<string, unknown[]>;
  nextobject: FakeObj | null;
  getattr(name: string): unknown;
  getboxattr(name: string): unknown;
  setboxattr(name: string, value: unknown): void;
  message(...args: unknown[]): void;
};

export function obj(maxclass: string, varname: string, longname?: string, rect: number[] = [0, 0, 10, 10]): FakeObj {
  const o: FakeObj = {
    maxclass,
    varname,
    longname,
    hidden: false,
    rect: [...rect],
    attrs: {},
    nextobject: null,
    getattr: (name) => (name === '_parameter_longname' ? longname ?? null : null),
    getboxattr: (name) => (name === 'presentation_rect' ? [...o.rect] : null),
    setboxattr: (name, value) => {
      if (name === 'presentation_rect') o.rect = [...(value as number[])];
    },
    message: (cmd, ...args) => {
      if (cmd === 'set') {
        o.text = args.join(' ');
        o.value = args[0];
      } else {
        o.attrs[String(cmd)] = args;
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
    list.push(obj('comment', `lane_${i}`));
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
    obj('comment', 'pg_map_lbl_title'),
    obj('comment', 'ui_lbl_play'),
    obj('comment', 'ui_lbl_pattern'),
    obj('number', 'step_num'),
    obj('live.tab', 'page_tab', 'Page', [393, 18, 42, 132]),
    obj('live.text', 'live.text[0]', 'Regenerate'),
    obj('live.numbox', 'live.numbox[2]', 'Seed'),
    obj('jsui', 'pattern_view'),
    obj('jsui', 'map_view'),
    obj('live.text', 'map_delete'),
    obj('live.text', 'face_map_delete'),
    obj('live.text', 'face_apply'),
    obj('live.text', 'face_write'),
    obj('jsui', 'chance_view'),
    obj('jsui', 'rules_view'),
    obj('live.text', 'chance_mode', 'Chance Mode'),
    obj('comment', 'version_label'),
    obj('live.numbox', 'live.numbox[3]', 'Start'),
    obj('live.text', 'live.text[1]', 'Reset'),
    obj('comment', 'pg_chance_lbl_title'),
    obj('comment', 'pg_map_lbl_hits'),
  );
  return list;
}
