// Runs markov_layout.js against a fake Max patcher.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

type Box = {
  maxclass: string;
  varname: string;
  longname?: string;
  box: Record<string, unknown>;
  attrs: Record<string, unknown>;
  text?: string;
  nextobject: Box | null;
  getattr(n: string): unknown;
  setattr(n: string, v: unknown): void;
  getboxattr(n: string): unknown;
  setboxattr(n: string, v: unknown): void;
  message(...a: unknown[]): void;
};

function makeBox(maxclass: string, varname = '', longname?: string): Box {
  const b: Box = {
    maxclass, varname, longname, box: {}, attrs: {}, nextobject: null,
    getattr: (n) => (n === '_parameter_longname' ? longname ?? null : b.attrs[n]),
    setattr: (n, v) => { b.attrs[n] = v; },
    getboxattr: (n) => b.box[n],
    setboxattr: (n, v) => { b.box[n] = v; },
    message: (cmd, ...a) => { if (cmd === 'set') b.text = a.join(' '); },
  };
  return b;
}

function load(initial: Box[]) {
  let boxes = [...initial];
  const link = () => boxes.forEach((b, i) => { b.nextobject = boxes[i + 1] ?? null; });
  const patcher = {
    get firstobject() { link(); return boxes[0] ?? null; },
    newdefault: (_x: number, _y: number, cls: string) => { const b = makeBox(cls); boxes.push(b); return b; },
    remove: (b: Box) => { boxes = boxes.filter((x) => x !== b); },
  };
  const posts: string[] = [];
  const sandbox: Record<string, unknown> = { module: { exports: {} }, patcher, post: (s: string) => posts.push(s) };
  vm.createContext(sandbox);
  const src = readFileSync(new URL('../tools/markov_layout.js', import.meta.url), 'utf8');
  vm.runInContext(src, sandbox);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = sandbox as any;
  return { g, posts, boxes: () => boxes };
}

function fullDevice(): Box[] {
  const live = (cls: string, name: string) => makeBox(cls, cls, name);
  const list: Box[] = [
    makeBox('comment', 'status'), makeBox('comment', 'start_name'), makeBox('umenu', 'rules_menu'),
    makeBox('number'), makeBox('textedit'), makeBox('number', 'note_0'), makeBox('textedit', 'name_0'),
    makeBox('prepend'), makeBox('t'), makeBox('route'),
  ];
  for (const n of ['Steps', 'Seed', 'States', 'Start', 'Velocity', 'Roll Count']) list.push(live('live.numbox', n));
  for (const n of ['New Seed', 'Regenerate', 'Normalize', 'Reset', 'Remove Rule', 'Clear Rules']) list.push(live('live.button', n));
  for (const n of ['Seeded', 'Auto Regen']) list.push(live('live.toggle', n));
  list.push(live('live.menu', 'Rate'));
  for (const n of ['Gate', 'Density', 'Stickiness', 'Roll Offset', 'Roll Velocity']) list.push(live('live.dial', n));
  for (let i = 1; i <= 8; i++) list.push(live('live.dial', `Roll ${i}`));
  return list;
}

describe('layout script', () => {
  it('finds all 33 controls and places them', () => {
    const dev = fullDevice();
    const { g, posts } = load(dev);
    g.layout();
    expect(posts.join('')).toContain('total: 33/33 controls');
    const roll3 = dev.find((b) => b.longname === 'Roll 3')!;
    expect(roll3.box.presentation).toBe(1);
    expect(roll3.box.presentation_rect).toEqual([1232, 16, 44, 48]);
    // unnamed number/textedit picked and named, builder ones untouched
    expect(dev.find((b) => b.varname === 'step_num')!.box.presentation_rect).toEqual([340, 153, 40, 15]);
    expect(dev.find((b) => b.varname === 'rule_entry')).toBeDefined();
    expect(dev.find((b) => b.varname === 'note_0')!.box.presentation).toBeUndefined();
    // nothing below the 169 px limit
    for (const b of dev) {
      const r = b.box.presentation_rect as number[] | undefined;
      if (r) expect(r[1] + r[3]).toBeLessThanOrEqual(169);
    }
  });

  it('reports missing controls by group', () => {
    const dev = fullDevice().filter((b) => b.longname !== 'Roll 5' && b.longname !== 'Seed');
    const { g, posts } = load(dev);
    g.check();
    const out = posts.join('');
    expect(out).toContain('Rolls: 10/11');
    expect(out).toContain('MISSING  Roll 5');
    expect(out).toContain('Core: 12/13');
    expect(out).toContain('total: 31/33 controls');
  });

  it('re-running layout does not duplicate labels', () => {
    const { g, boxes } = load(fullDevice());
    g.layout();
    const n = boxes().length;
    g.layout();
    expect(boxes().length).toBe(n);
    g.clean();
    expect(boxes().filter((b) => b.varname.startsWith('mkvl_')).length).toBe(0);
  });

  it('tidy removes wiring objects from Presentation only', () => {
    const dev = fullDevice();
    dev.forEach((b) => b.setboxattr('presentation', 1));
    const { g } = load(dev);
    g.tidy();
    expect(dev.find((b) => b.maxclass === 'prepend')!.box.presentation).toBe(0);
    expect(dev.find((b) => b.longname === 'Gate')!.box.presentation).toBe(1);
  });
});
