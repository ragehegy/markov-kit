// Loads markov.js the way Max does: one global scope with Max's globals stubbed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const SRC = fileURLToPath(new URL('../src/markov.js', import.meta.url));

export type Outlet = { n: number; args: unknown[] };

export function loadMaxJs(opts: { noImul?: boolean; patcher?: unknown; globals?: Record<string, unknown> } = {}) {
  const outlets: Outlet[] = [];
  const posts: string[] = [];
  const mathObj = opts.noImul ? Object.assign(Object.create(Math), { imul: undefined }) : Math;
  const sandbox: Record<string, unknown> = {
    module: { exports: {} },
    Math: mathObj,
    inlet: 0,
    messagename: '',
    post: (...a: unknown[]) => posts.push(a.join(' ')),
    outlet: (n: number, ...args: unknown[]) => outlets.push({ n, args: args.flat() }),
    arrayfromargs: (a: ArrayLike<unknown>) => Array.prototype.slice.call(a),
    ...(opts.patcher ? { patcher: opts.patcher } : {}),
    ...(opts.globals || {}),
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(SRC, 'utf8'), sandbox, { filename: 'markov.js' });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = sandbox as any;
  return { g, api: g.module.exports, outlets, posts };
}
