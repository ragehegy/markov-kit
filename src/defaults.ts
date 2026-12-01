import type { Project, StateDef } from './engine/types';

/** Rows = from, columns = to, same order as DEFAULT_STATES. */
export const DEFAULT_MATRIX: number[][] = [
  [0.05, 0.2, 0.25, 0.2, 0.3],
  [0.25, 0.05, 0.3, 0.15, 0.25],
  [0.1, 0.15, 0.35, 0.15, 0.25],
  [0.2, 0.2, 0.2, 0.2, 0.2],
  [0.3, 0.25, 0.15, 0.15, 0.15],
];

/** Palette for new states, cycled. */
export const PALETTE = [
  '#e4572e', '#29335c', '#f3a712', '#669bbc', '#9e9e9e', '#8e44ad', '#27ae60', '#c0392b',
  '#2c3e50', '#d35400', '#16a085', '#7f8c8d', '#e84393', '#0984e3', '#6c5ce7', '#00b894',
];

export const DEFAULT_STATES: StateDef[] = [
  { id: 's1', name: 'Kick', color: PALETTE[0], isRest: false },
  { id: 's2', name: 'Snare', color: PALETTE[1], isRest: false },
  { id: 's3', name: 'Hats', color: PALETTE[2], isRest: false },
  { id: 's4', name: 'Perc', color: PALETTE[3], isRest: false },
  { id: 's5', name: 'Rest', color: PALETTE[4], isRest: true },
];

export const DEFAULT_PROJECT: Project = {
  states: DEFAULT_STATES,
  matrix: DEFAULT_MATRIX,
  params: { steps: 64, seed: 1234, startStateId: 's1', density: 0, stickiness: 0 },
};

export const DEFAULT_SLICE = { start: 0, length: 16, wrap: false };
