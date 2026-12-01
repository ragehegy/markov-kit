import type { Pattern } from './types';

type NamedState = { readonly name: string; readonly isRest: boolean };

export type PatternJSON = {
  version: 1;
  seed: number;
  start: number;
  length: number;
  states: string[];
  sequence: string[];
  lanes: Record<string, number[]>;
};

/** Per-sound rows (Rest gets no lane). Later becomes MIDI notes on Drum Rack pads. */
export function toLanes(pattern: Pattern, states: readonly NamedState[]): Record<string, number[]> {
  return Object.fromEntries(
    states
      .map((s, i) => [s, i] as const)
      .filter(([s]) => !s.isRest)
      .map(([s, i]) => [s.name, pattern.steps.map((st) => (st === i ? 1 : 0))]),
  );
}

/** Spec §5 output format. `length` = actual number of steps in the slice. */
export function toJSON(pattern: Pattern, states: readonly NamedState[], seed: number): PatternJSON {
  return {
    version: 1,
    seed,
    start: pattern.start,
    length: pattern.steps.length,
    states: states.map((s) => s.name),
    sequence: pattern.steps.map((i) => states[i].name),
    lanes: toLanes(pattern, states),
  };
}

/** Plain text lanes, drum-grid style: "Kick  x . . . x". */
export function toLaneText(pattern: Pattern, states: readonly NamedState[]): string {
  const lanes = toLanes(pattern, states);
  const width = Math.max(...Object.keys(lanes).map((k) => k.length), 1);
  return Object.entries(lanes)
    .map(([name, row]) => `${name.padEnd(width)}  ${row.map((v) => (v ? 'x' : '.')).join(' ')}`)
    .join('\n');
}
