# Markov Pattern Simulator — System Design

Web prototype of the future Max for Live Markov drum device. Goal: lock the
parameter surface and output format here, cheaply, before building in Max.
Rule: every control in this app must map 1:1 to a future device parameter, and
the engine must be portable to Max `[js]` / `[v8]` with no rewrite.

---

## 1. Architecture

```
┌──────────────────────────────── UI (DOM / SVG) ───────────────────────────────┐
│  StatesPanel   GraphView   MatrixView   ControlsPanel   OutputStrip  SliceView │
└──────┬───────────┬────────────┬──────────────┬───────────────┬──────────┬──────┘
       │ dispatch(action)                                      ▲ render(state)
       ▼                                                       │
┌──────────────────────────── Store (single source of truth) ──────────────────┐
│  AppState { states[], matrix[][], params{}, sequence[], slice{} }            │
│  reducer(state, action) -> new AppState   (immutable, no in-place edits)      │
└──────┬───────────────────────────────────────────────────────────────────────┘
       │ pure calls only
       ▼
┌──────────────────────────── Engine (pure, no DOM) ───────────────────────────┐
│  prng.ts      mulberry32(seed)                                               │
│  matrix.ts    normalizeRow, addState, removeState, applyDensity,             │
│               applyStickiness, stationary (power iteration)                   │
│  sampler.ts   generate(matrix, startIndex, steps, seed) -> number[]           │
│  slice.ts     slice(sequence, start, length, wrap) -> Pattern                 │
│  export.ts    toJSON(pattern, states) / toLanes(pattern, states)              │
└──────────────────────────────────────────────────────────────────────────────┘
          ▲ this folder ports to Max for Live later, unchanged in logic
```

Data flow, one direction: user edit → action → reducer → new state → all views
re-render. Graph and matrix never talk to each other; both read the same
`matrix`. That is what keeps them in sync when states are added or removed.

### Base matrix vs. effective matrix

```
baseMatrix (what the user edits)
   │ applyStickiness(stickiness)
   │ applyDensity(density, restIndex)
   ▼
effectiveMatrix (what the sampler and stationary readout use)
```

Density and stickiness are **macros**. They never overwrite the hand-edited
matrix, so turning a knob back to center gives back the exact original. This
behaves like a Max device: knobs modulate, they don't destroy edits.
Graph and matrix show base values, with effective values shown as a muted
second number (or toggle "show effective").

---

## 2. Data model

```ts
type StateDef = { id: string; name: string; color: string; isRest: boolean };

type AppState = {
  states: StateDef[];          // order = matrix row/column order
  matrix: number[][];          // base, N x N, rows may be un-normalized mid-edit
  params: {
    steps: number;             // 1..512, default 64
    seed: number;              // uint32
    startStateId: string;
    density: number;           // -1..+1, 0 = neutral
    stickiness: number;        // -1..+1, 0 = neutral
  };
  sequence: number[];          // state indices, derived; regenerated on demand
  slice: { start: number; length: number; wrap: boolean }; // default length 16
};
```

Invariants
- `matrix.length === states.length` and every row has the same length, always.
- A row is valid for sampling only if its sum > 0. Sampler normalizes on read,
  so un-normalized rows mid-edit never crash generation.
- At most one state has `isRest`. Density control is disabled when none does.
- Same `{states, matrix, params}` gives the same `sequence`. Always.

### Modularity rules (add / remove / rename)

| Operation | Matrix effect |
|-----------|---------------|
| Add state | New row = uniform `1/N`. New column = `1/N` in every old row, then each old row renormalized. |
| Remove state k | Drop row k and column k, renormalize every remaining row. If a row becomes all zeros, set it uniform. If k was start state, start = first state. |
| Rename / recolor | Labels only. Matrix unchanged (keyed by position, ids stable). |
| Reorder (optional) | Permute rows and columns together. |

Minimum 2 states, max 16 (matches a 16-pad Drum Rack page).

---

## 3. Algorithms

- **PRNG**: mulberry32, seeded per generation. Never `Math.random`.
- **Sampling**: CDF walk on normalized effective row. Step 0 = start state
  (option: step 0 is sampled from start state instead; pick one and document it).
- **Stickiness s ∈ [-1, 1]**: self weight `p_ii' = p_ii * 2^(s * 3)`, other
  entries keep their ratios, row renormalized. -1 = strong alternation,
  +1 = strong repetition.
- **Density d ∈ [-1, 1]**: rest column weight `p_iR' = p_iR * 2^(-d * 3)`,
  row renormalized. +1 = busier (less rest), -1 = sparser.
- **Stationary**: power iteration `π ← πP` from uniform, stop when L1 delta
  < 1e-9 or 1000 iterations. Show as % per state.
- **Slice**: `sequence[start .. start+length)`. Wrap toggle reads around the end
  so a slice can start anywhere.

---

## 4. Screen layout (plain)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ STATES                       │ GRAPH                                      │
│ [■] Kick   rest[ ] [x]       │            Kick                            │
│ [■] Snare  rest[ ] [x]       │         .20/    \.25                       │
│ [■] Hats   rest[ ] [x]       │     Rest ─────── Snare                     │
│ [■] Perc   rest[ ] [x]       │       |  \     /  |                        │
│ [■] Rest   rest[x] [x]       │     Perc ─────── Hats   (self-loop arcs)   │
│ [+ add state]                │  click any edge number -> inline input     │
├──────────────────────────────┴────────────────────────────────────────────┤
│ MATRIX            to: Kick  Snare Hats  Perc  Rest   Σ     [normalize]    │
│ from Kick              .05   .20  .25   .20   .30   1.00   [norm]         │
│ ...                                                         [norm all]    │
├───────────────────────────────────────────────────────────────────────────┤
│ CONTROLS  steps[64] seed[1234][dice] start[Kick▾] density[──●──]          │
│           stickiness[──●──]  [Regenerate]   stationary: K 18% S 19% ...   │
├───────────────────────────────────────────────────────────────────────────┤
│ OUTPUT  |K|H|.|S|H|H|.|K|P|S|.|H|K|.|S|H|K|H|.|... (64 cells, 16/row)      │
│                  [=========== slice window 16 ===========]  drag to move  │
├───────────────────────────────────────────────────────────────────────────┤
│ PATTERN (slice)  length[16] start[7] wrap[ ]                              │
│  Kick  x . . . x . . . . x . . . . . x      <- lane view, like a drum grid │
│  Snare . . . x . . . . x . . . . x . .                                    │
│  ...                                                                      │
│  [Copy JSON] [Copy lanes]                                                 │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Output format (what you take out of the app)

```json
{
  "version": 1,
  "seed": 1234,
  "start": 7,
  "length": 16,
  "states": ["Kick", "Snare", "Hats", "Perc", "Rest"],
  "sequence": ["Kick", "Hats", "Rest", "Snare", "..."],
  "lanes": {
    "Kick":  [1,0,0,0,1,0,0,0,0,1,0,0,0,0,0,1],
    "Snare": [0,0,0,1,0,0,0,0,1,0,0,0,0,1,0,0]
  }
}
```

`sequence` = one state per step (monophonic, the real Markov output).
`lanes` = same data as per-sound rows; Rest gets no lane. Lanes are what later
becomes MIDI notes on Drum Rack pads in the device.

Also: "Copy project" exports full `{states, matrix, params}` so a design can be
saved, shared, and later loaded as a device preset.

---

## 6. Parameter → future M4L device mapping

| App control | Device parameter (later) |
|-------------|--------------------------|
| states list (name, color, rest) | pad slots 1..16, note number per slot |
| matrix cell | per-cell weight (`live.numbox` grid / `jit.cellblock`) |
| steps | buffer length |
| seed | seed dial + "reseed" button |
| start state | start state menu |
| density | Density macro (automatable) |
| stickiness | Stickiness macro (automatable) |
| slice start / length | loop start / loop length (16 default) |
| regenerate | Generate button |

Anything that can't map to this table doesn't belong in the prototype.

---

## 7. Tech choices

- Vite + TypeScript, vanilla DOM + hand-written SVG. No React, no d3: the UI is
  small and the engine must stay framework-free for the Max port.
- Vitest for engine unit tests (pure functions are trivial to test).
- `localStorage` autosave of project. Nothing else persisted.

```
src/
  engine/   prng.ts matrix.ts sampler.ts slice.ts export.ts  (+ *.test.ts)
  store.ts  reducer + actions
  ui/       states.ts graph.ts matrix.ts controls.ts output.ts slice.ts
  main.ts   wiring
  defaults.ts
```

---

## 8. Out of scope (now)

Audio, MIDI export, Max/Ableton integration, backend, accounts, 2nd-order
chains, velocity/probability per hit, polyphonic (multiple hits per step).
Polyphony and velocity are the most likely v2 extensions; leave a comment
in `sampler.ts`, don't build.

---
---

# Prompt for code session

Paste everything below into a new Claude Code session in this folder.

```
Build a client-side web app: an interactive Markov chain drum pattern
simulator. It is a design prototype for a future Max for Live device, so every
control must map to a future device parameter and the engine must be pure
TypeScript with no DOM, so it can be ported to Max [js]/[v8] later.

Read this document (docs/dev/SIMULATOR.md) first. It is the spec: architecture, data model,
algorithms, layout, output format. Follow it. If something in it is ambiguous
or wrong, say so and propose a fix before deviating.

STACK
Vite + TypeScript, vanilla DOM + hand-written SVG (no React, no d3). Vitest for
tests. Runs with `npm run sim`. Also produce a static build (`npm run build`)
that opens from dist/.

STRUCTURE
src/engine/ (pure, no DOM): prng.ts (mulberry32), matrix.ts (normalizeRow,
addState, removeState, applyDensity, applyStickiness, stationary),
sampler.ts (generate), slice.ts, export.ts. src/store.ts (immutable reducer,
single AppState). src/ui/ one file per panel. src/defaults.ts.

DEFAULTS (app opens with these)
States: Kick, Snare, Hats, Perc, Rest (Rest flagged isRest). Rows = from,
columns = to, same order:
  Kick:  .05 .20 .25 .20 .30
  Snare: .25 .05 .30 .15 .25
  Hats:  .10 .15 .35 .15 .25
  Perc:  .20 .20 .20 .20 .20
  Rest:  .30 .25 .15 .15 .15
steps 64, seed 1234, start Kick, density 0, stickiness 0, slice start 0
length 16.

FEATURES
1. States panel: add, remove, rename, recolor, mark one as Rest. 2..16 states.
   Matrix resizes per the modularity rules in the spec (section 2).
2. Graph: nodes on a circle, plain labels, directed edges for every pair plus
   self-loop arcs, probability shown on each edge. Click an edge number to edit
   inline. Edges with weight 0 drawn faint. Keep it readable at 8+ states
   (thin edges, labels offset along edge; optionally hide edges < 0.02).
3. Matrix: NxN number inputs, row sum column (red if not 1.00), per-row
   Normalize and Normalize all. No forced normalize while typing; normalize
   on blur is OK. Editing graph or matrix updates the other.
4. Controls: steps, seed (+ random seed button), start state, density,
   stickiness, Regenerate, stationary distribution readout (from effective
   matrix). Density/stickiness are macros applied to a derived effective
   matrix; base matrix is never overwritten.
5. Output strip: one colored labeled cell per step, wrapped 16 per row,
   beat markers every 4 steps.
6. Slice: draggable fixed-length window over the output (length field,
   default 16, plus start field and wrap toggle). Re-slice without
   regenerating. Show slice as lane grid (one row per non-Rest state).
   Copy JSON exactly in the spec's output format; Copy project
   ({states, matrix, params}) and Load project (paste JSON, validated).
7. localStorage autosave/restore of project.

DETERMINISM
Same states + matrix + params must give the identical sequence, every time.
No Math.random anywhere in engine.

TESTS (write first for engine)
prng repeatability; sampler reproducible by seed; sampler frequency over 100k
steps within 1% of stationary; normalizeRow incl. all-zero row; add/remove
state keeps NxN and rows sum to 1; density/stickiness at 0 = identity and
reversible; stationary on default matrix sums to 1; slice with wrap; export
JSON shape. Validate loaded project JSON (shape, NxN, finite non-negative
numbers) with clear error message.

OUT OF SCOPE
No audio, no MIDI, no Max/Ableton integration, no backend, no 2nd-order
chains, no polyphony/velocity (leave a FUTURE comment in sampler.ts).

STYLE
Plain and functional. Readable numbers (2 decimals), clear labels, no
animation. Done = all tests pass, app opens with defaults, I can edit, add a
6th state, regenerate, drag a 16-step slice and copy its JSON.
```
