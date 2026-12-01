// Single source of truth. Immutable reducer: every action returns a new AppState.
import { addState, effectiveMatrix, normalizeMatrix, normalizeRow, removeState } from './engine/matrix';
import { generate } from './engine/sampler';
import { slice as sliceSeq } from './engine/slice';
import { LIMITS, type Matrix, type Params, type Pattern, type Project, type StateDef } from './engine/types';
import { DEFAULT_SLICE, PALETTE } from './defaults';

export type SliceState = { readonly start: number; readonly length: number; readonly wrap: boolean };

export type AppState = Project & {
  readonly sequence: readonly number[];
  readonly slice: SliceState;
  /** Key of the inputs the current sequence was generated from (for "outdated" hint). */
  readonly generatedKey: string;
};

export type Action =
  | { type: 'addState' }
  | { type: 'removeState'; index: number }
  | { type: 'renameState'; index: number; name: string }
  | { type: 'recolorState'; index: number; color: string }
  | { type: 'setRest'; index: number }
  | { type: 'setCell'; from: number; to: number; value: number }
  | { type: 'normalizeRow'; index: number }
  | { type: 'normalizeAll' }
  | { type: 'setParam'; key: keyof Params; value: number | string }
  | { type: 'regenerate' }
  | { type: 'setSlice'; start?: number; length?: number; wrap?: boolean }
  | { type: 'loadProject'; project: Project };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---------- selectors ----------

export const selectRestIndex = (s: Project): number => s.states.findIndex((x) => x.isRest);
export const selectStartIndex = (s: Project): number =>
  Math.max(0, s.states.findIndex((x) => x.id === s.params.startStateId));

export const selectEffective = (s: Project): number[][] =>
  effectiveMatrix(s.matrix, {
    density: s.params.density,
    stickiness: s.params.stickiness,
    restIndex: selectRestIndex(s),
  });

export const selectPattern = (s: AppState): Pattern =>
  sliceSeq(s.sequence, s.slice.start, s.slice.length, s.slice.wrap);

export const toProject = (s: Project): Project => ({ states: s.states, matrix: s.matrix, params: s.params });

/** Everything that changes the generated sequence. Labels/colors excluded. */
const inputsKey = (s: Project): string =>
  JSON.stringify([selectEffective(s), selectStartIndex(s), s.params.steps, s.params.seed]);

export const isStale = (s: AppState): boolean => inputsKey(s) !== s.generatedKey;

// ---------- helpers ----------

function regenerate(s: AppState): AppState {
  const sequence = generate(selectEffective(s), selectStartIndex(s), s.params.steps, s.params.seed);
  return withSlice({ ...s, sequence, generatedKey: inputsKey(s) }, {});
}

function withSlice(s: AppState, patch: Partial<SliceState>): AppState {
  const merged = { ...s.slice, ...patch };
  const n = Math.max(1, s.sequence.length);
  const length = clamp(Math.round(merged.length) || 1, 1, n);
  const maxStart = merged.wrap ? n - 1 : n - length;
  const start = clamp(Math.round(merged.start) || 0, 0, Math.max(0, maxStart));
  return { ...s, slice: { start, length, wrap: merged.wrap } };
}

function freshId(states: readonly StateDef[]): string {
  const used = new Set(states.map((s) => s.id));
  let k = states.length + 1;
  while (used.has(`s${k}`)) k++;
  return `s${k}`;
}

function freshName(states: readonly StateDef[]): string {
  const used = new Set(states.map((s) => s.name));
  let k = states.length + 1;
  while (used.has(`State ${k}`)) k++;
  return `State ${k}`;
}

const mapAt = <T>(arr: readonly T[], i: number, f: (x: T) => T): T[] => arr.map((x, j) => (j === i ? f(x) : x));

function setParam(s: AppState, key: keyof Params, value: number | string): AppState {
  if (key === 'startStateId') {
    return s.states.some((x) => x.id === value) ? { ...s, params: { ...s.params, startStateId: String(value) } } : s;
  }
  const v = Number(value);
  if (!Number.isFinite(v)) return s;
  const next =
    key === 'steps'
      ? clamp(Math.round(v), LIMITS.minSteps, LIMITS.maxSteps)
      : key === 'seed'
        ? Math.trunc(v) >>> 0
        : clamp(v, LIMITS.macroMin, LIMITS.macroMax);
  return { ...s, params: { ...s.params, [key]: next } };
}

// ---------- reducer ----------

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'addState': {
      if (s.states.length >= LIMITS.maxStates) return s;
      const def: StateDef = {
        id: freshId(s.states),
        name: freshName(s.states),
        color: PALETTE[s.states.length % PALETTE.length],
        isRest: false,
      };
      return { ...s, states: [...s.states, def], matrix: addState(s.matrix) };
    }
    case 'removeState': {
      if (s.states.length <= LIMITS.minStates || !s.states[a.index]) return s;
      const states = s.states.filter((_, i) => i !== a.index);
      const startStateId = states.some((x) => x.id === s.params.startStateId)
        ? s.params.startStateId
        : states[0].id;
      // Indices shift, so the old sequence is meaningless: regenerate.
      return regenerate({ ...s, states, matrix: removeState(s.matrix, a.index), params: { ...s.params, startStateId } });
    }
    case 'renameState': {
      const name = a.name.trim();
      if (!name || s.states.some((x, i) => i !== a.index && x.name === name)) return s;
      return { ...s, states: mapAt(s.states, a.index, (x) => ({ ...x, name })) };
    }
    case 'recolorState':
      return { ...s, states: mapAt(s.states, a.index, (x) => ({ ...x, color: a.color })) };
    case 'setRest': {
      const turnOn = !s.states[a.index]?.isRest;
      return { ...s, states: s.states.map((x, i) => ({ ...x, isRest: turnOn && i === a.index })) };
    }
    case 'setCell': {
      if (!Number.isFinite(a.value) || a.value < 0 || !s.matrix[a.from]) return s;
      const matrix: Matrix = mapAt(s.matrix, a.from, (row) => mapAt(row, a.to, () => a.value));
      return { ...s, matrix };
    }
    case 'normalizeRow':
      return { ...s, matrix: mapAt(s.matrix, a.index, normalizeRow) };
    case 'normalizeAll':
      return { ...s, matrix: normalizeMatrix(s.matrix) };
    case 'setParam':
      return setParam(s, a.key, a.value);
    case 'regenerate':
      return regenerate(s);
    case 'setSlice': {
      const patch = Object.fromEntries(Object.entries(a).filter(([k, v]) => k !== 'type' && v !== undefined));
      return withSlice(s, patch);
    }
    case 'loadProject':
      return regenerate({ ...s, ...toProject(a.project) });
  }
}

export function initialState(project: Project): AppState {
  return regenerate({ ...project, slice: DEFAULT_SLICE, sequence: [], generatedKey: '' });
}

// ---------- tiny store ----------

export type Store = {
  getState: () => AppState;
  dispatch: (a: Action) => void;
  subscribe: (fn: (s: AppState) => void) => void;
};

export function createStore(initial: AppState): Store {
  let state = initial;
  const subs: ((s: AppState) => void)[] = [];
  return {
    getState: () => state,
    dispatch: (a) => {
      const next = reducer(state, a);
      if (next === state) return;
      state = next;
      subs.forEach((fn) => fn(state));
    },
    subscribe: (fn) => {
      subs.push(fn);
    },
  };
}
