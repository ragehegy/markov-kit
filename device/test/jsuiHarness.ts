// Loads a jsui script in a VM with a recording stand-in for Max's mgraphics.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export type Op = { op: string; args: unknown[]; color?: number[] };

/** Records drawing calls; fills and strokes carry the colour that was set. */
export function recorder() {
  const ops: Op[] = [];
  let color: number[] = [0, 0, 0, 1];
  let path: unknown[] = [];
  let round = false;
  const g = {
    set_source_rgba: (...c: number[]) => {
      color = c;
    },
    rectangle: (...a: unknown[]) => {
      round = false;
      path = a;
    },
    ellipse: (...a: unknown[]) => {
      path = a;
      round = true;
    },
    arc: (...a: unknown[]) => {
      path = ['arc', ...a];
    },
    line_to: (...a: unknown[]) => {
      path = ['line', ...a];
    },
    fill: () => ops.push({ op: round ? 'fillDot' : 'fill', args: path, color }),
    stroke: () => ops.push({ op: round && typeof path[0] === 'number' ? 'strokeDot' : 'stroke', args: path, color }),
    set_line_width: () => {},
    select_font_face: () => {},
    set_font_size: () => {},
    move_to: (...a: unknown[]) => {
      path = a;
    },
    show_text: (s: string) => ops.push({ op: 'text', args: [...path, s], color }),
  };
  return { g, ops };
}

export function loadJsui(file: string, extra: Record<string, unknown> = {}) {
  const posts: string[] = [];
  const sandbox: Record<string, unknown> = {
    module: { exports: {} },
    post: (s: string) => posts.push(s),
    arrayfromargs: (a: ArrayLike<unknown>) => Array.prototype.slice.call(a),
    outlet: () => {},
    ...extra,
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(new URL(`../src/ui/${file}`, import.meta.url), 'utf8'), sandbox, { filename: file });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { api: (sandbox.module as any).exports, posts, sandbox };
}
