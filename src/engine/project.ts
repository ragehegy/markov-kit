import { LIMITS, type Params, type Project, type StateDef } from './types';

export type ValidationResult = { ok: true; project: Project } | { ok: false; error: string };

class ProjectError extends Error {}
const fail = (msg: string): never => {
  throw new ProjectError(msg);
};

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

function parseStates(raw: unknown): StateDef[] {
  if (!Array.isArray(raw)) fail('"states" must be an array.');
  const arr = raw as unknown[];
  if (arr.length < LIMITS.minStates || arr.length > LIMITS.maxStates)
    fail(`"states" must have ${LIMITS.minStates} to ${LIMITS.maxStates} entries (got ${arr.length}).`);
  const states = arr.map((s, i): StateDef => {
    if (!isObj(s)) return fail(`State ${i + 1} must be an object.`);
    const { id, name, color, isRest } = s;
    if (typeof id !== 'string' || !id) fail(`State ${i + 1}: "id" must be a non-empty string.`);
    if (typeof name !== 'string' || !name.trim()) fail(`State ${i + 1}: "name" must be a non-empty string.`);
    if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color))
      fail(`State ${i + 1}: "color" must be a hex color like #aabbcc.`);
    if (typeof isRest !== 'boolean') fail(`State ${i + 1}: "isRest" must be true or false.`);
    return { id: id as string, name: name as string, color: color as string, isRest: isRest as boolean };
  });
  if (new Set(states.map((s) => s.id)).size !== states.length) fail('State ids must be unique.');
  if (new Set(states.map((s) => s.name)).size !== states.length)
    fail('State names must be unique (they key the output lanes).');
  if (states.filter((s) => s.isRest).length > 1) fail('At most one rest state is allowed.');
  return states;
}

function parseMatrix(raw: unknown, n: number): number[][] {
  if (!Array.isArray(raw) || raw.length !== n) fail(`"matrix" must be ${n}x${n} (one row per state).`);
  return (raw as unknown[]).map((row, i) => {
    if (!Array.isArray(row) || row.length !== n) fail(`Matrix row ${i + 1} must have ${n} numbers.`);
    return (row as unknown[]).map((v, j) => {
      if (typeof v !== 'number' || !Number.isFinite(v))
        fail(`Matrix cell [${i + 1}, ${j + 1}] must be a finite number.`);
      if ((v as number) < 0) fail(`Matrix cell [${i + 1}, ${j + 1}] must be non-negative.`);
      return v as number;
    });
  });
}

function parseParams(raw: unknown, states: StateDef[]): Params {
  if (!isObj(raw)) return fail('"params" must be an object.');
  const { steps, seed, startStateId, density, stickiness } = raw;
  if (!Number.isInteger(steps) || (steps as number) < LIMITS.minSteps || (steps as number) > LIMITS.maxSteps)
    fail(`"params.steps" must be an integer ${LIMITS.minSteps}..${LIMITS.maxSteps}.`);
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 0xffffffff)
    fail('"params.seed" must be an integer 0..4294967295 (uint32).');
  if (typeof startStateId !== 'string' || !states.some((s) => s.id === startStateId))
    fail('"params.startStateId" must be the id of one of the states.');
  const macro = (v: unknown, key: string) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < LIMITS.macroMin || v > LIMITS.macroMax)
      fail(`"params.${key}" must be a number -1..1.`);
    return v as number;
  };
  return {
    steps: steps as number,
    seed: seed as number,
    startStateId: startStateId as string,
    density: macro(density, 'density'),
    stickiness: macro(stickiness, 'stickiness'),
  };
}

/** Validate untrusted project JSON (string or parsed). Never throws. */
export function validateProject(input: unknown): ValidationResult {
  try {
    let data = input;
    if (typeof input === 'string') {
      try {
        data = JSON.parse(input);
      } catch {
        return { ok: false, error: 'Project is not valid JSON.' };
      }
    }
    if (!isObj(data)) return { ok: false, error: 'Project must be a JSON object with states, matrix, params.' };
    const states = parseStates(data.states);
    const matrix = parseMatrix(data.matrix, states.length);
    const params = parseParams(data.params, states);
    return { ok: true, project: { states, matrix, params } };
  } catch (e) {
    if (e instanceof ProjectError) return { ok: false, error: e.message };
    throw e;
  }
}
