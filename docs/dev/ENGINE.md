# Engine

How the pattern engine is built, where the code lives, and the rules that keep the device
and the web simulator in step.

## Two copies of one engine

| Where | Language | Runs in |
|---|---|---|
| [simulator/src/engine/](../../simulator/src/engine/) | TypeScript | the web simulator (reference implementation) |
| [device/src/markov.js](../../device/src/markov.js) | ES5 JavaScript | Max 8's classic `[js]` object inside the device |

**Parity rule:** with the same seed and settings, both produce the same pattern, bit for
bit. [device/test/engine.test.ts](../../device/test/engine.test.ts) checks it by running
`markov.js` in a Node VM next to the TypeScript engine. Any change to the shared engine goes
into both, and the parity tests must pass.

## Layers

```
base matrix (user data, saved)                 never modified by anything below
  -> stickiness, density   (macros)            new matrix per regenerate
  -> per-step rules        (step weights)      new row per step, only where a rule matches
  -> CDF walk, one mulberry32 draw per step    -> sequence
  -> roll pass, its own mulberry32 stream      -> grace notes per step (reads the sequence only)
```

- **PRNG:** mulberry32. `Math.random` only picks seeds in unseeded mode.
- **Macros:** weight x 2^(+-3 x value) on the self-transition (stickiness) or the rest
  column (density), then the row is renormalized.
- **Rules:** multiply matching entries of a copy of the current row, renormalize. Always one
  draw per step, so a rule only changes the steps it matches (and the chain after them).
- **Rolls:** one draw per step from `seed ^ 0x9e3779b9`. Grace hit k of n sits at
  `offset + (1 - offset)(k - 1)/n` of the step.

Details and design decisions: [build/ARCHITECTURE.md](../build/ARCHITECTURE.md).

## Constraints in markov.js

- **ES5 only** (Max 8): no `let`/`const`, arrow functions, template strings, `Object.assign`.
  `Math.imul` has a polyfill.
- **Immutable state:** one `dev` object, replaced through `setDev()`, never edited in place.
- **Threads:** `pos`, `bang`, `reset`, `tempo` run in Max's scheduler thread (`.immediate`)
  and never touch the UI. UI updates go through `[deferlow]` as `refreshui`.
- **Defaults** live in `defaultDev()`; `LIVE_DEFAULTS` mirrors them for the `live.*` controls,
  and a test keeps the two in sync.

## Device build

The `.amxd` is built from source by `npm run build:device`
([scripts/build-device.mjs](../../scripts/build-device.mjs)), which embeds `markov.js`,
applies the UI text from [device/src/ui-text.mjs](../../device/src/ui-text.mjs) and resets the
saved state. The file format code is in [scripts/amxd.mjs](../../scripts/amxd.mjs). See
[RELEASING.md](RELEASING.md).

## Adding a feature

1. Write the test first (`device/test/` for device behavior, `simulator/src/**/*.test.ts` for
   the simulator).
2. If it changes the shared engine, change both copies and keep parity.
3. New controls need patch work in Max (see [RELEASING.md](RELEASING.md) §3), a line in
   `LIVE_DEFAULTS` if it's a `live.*` parameter, and an entry in `ui-text.mjs`.
4. Update the user docs in [docs/user/](../user/).

Example extension, already planned: an accent curve as a new rule type in `applyStepRules`.
