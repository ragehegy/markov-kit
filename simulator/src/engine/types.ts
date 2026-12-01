// Shared engine types. Pure data, no DOM. Ports to Max [js]/[v8] as-is.

export type Matrix = readonly (readonly number[])[];

export type StateDef = {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly isRest: boolean;
};

export type Params = {
  readonly steps: number; // 1..512
  readonly seed: number; // uint32
  readonly startStateId: string;
  readonly density: number; // -1..+1, 0 = neutral
  readonly stickiness: number; // -1..+1, 0 = neutral
};

/** Saved / shared design. Later a device preset. */
export type Project = {
  readonly states: readonly StateDef[];
  readonly matrix: Matrix;
  readonly params: Params;
};

/** A window over the generated sequence. `steps` are state indices. */
export type Pattern = {
  readonly start: number;
  readonly length: number;
  readonly steps: readonly number[];
};

export const LIMITS = {
  minStates: 2,
  maxStates: 16,
  minSteps: 1,
  maxSteps: 512,
  macroMin: -1,
  macroMax: 1,
} as const;
