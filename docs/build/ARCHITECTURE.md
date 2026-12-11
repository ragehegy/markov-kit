# Architecture

## Signal flow

```
            ┌───────────────────────────── Max for Live MIDI Effect ─────────────────────────────┐
 Live MIDI ─┤ [midiin] ───────────────────────────────────────────────────────────► [midiout] ├─► Drum Rack
            │                                                                        ▲          │
            │ [metro 16n] ─► [transport] ─► pos ─► ┌──────────────┐ out0 ─► [makenote] ─► [pack] ─► [midiformat]
            │ [live.thisdevice] ─► loaded ───────► │ js markov.js │ out1 ─► [pipe] (grace delay) ─┘
            │ live.* controls ─► [prepend x] ────► │              │ out2 ─► display / deferlow refresh
            │ matrix/state UI ─► [prepend x] ────► │              │ out3 ─► metro interval/quantize
            │ [pattr markovdata] ─► in1 ─────────► └──────────────┘ out4 ─► [pattr markovdata]
            └─────────────────────────────────────────────────────────────────────────────────────┘
```

## Layer stack (read-only on everything below it)

```
base matrix (user edits, persisted)          ◄── only `cell`/`normalize`/state edits write here
   │ applyStickiness, applyDensity           macros, recomputed into a NEW matrix per regenerate
   ▼
effective matrix
   │ per step t: copy row, × rule multipliers, renormalize     (Layer 2: step-weight rules)
   ▼
CDF walk, one mulberry32(seed) draw per step  ──►  sequence[] (state indices, step 0 = start)
                                                     │ read-only
                                                     ▼
                       mulberry32(seed ^ 0x9e3779b9), one draw per step  (Layer 1: roll pass)
                                                     ▼
                                                  rolls[] (grace events per step)
```

Guarantees, all covered by tests:

* Nothing writes back into the base matrix. Macros, rules and sampling all work on copies.
* Rules change probabilities but always use exactly one PRNG draw per step, so turning a
  rule on only changes the steps it actually affects plus the chain that follows them.
* The roll pass reads `sequence[]` and never changes it. It has its own PRNG stream, and
  changing a roll parameter recomputes rolls only.
* With no rules, `generateSequence` gives the same output as `simulator/src/engine/sampler.ts`
  `generate(effectiveMatrix(...))`, bit for bit.

## State ownership

| Data | Owner | Persisted by |
|---|---|---|
| states, matrix, rules | js `dev` object | `[pattr]` blob (flat list, versioned, validated on load) |
| steps, seed, macros, roll dials, velocity, gate, rate, toggles | `live.*` objects | Live parameter system (automatable) |
| sequence, rolls, activeSeed | js (derived) | not saved; regenerated on load |

The js keeps one `dev` object that it replaces on every change and never edits in
place, the same discipline as the prototype's reducer.

## Threading

* `pos`, `bang`, `reset` and `tempo` are `immediate`: they run in the scheduler
  (high-priority) thread, so note timing follows the metro instead of the UI thread.
* Those functions never script the patcher. When unseeded mode regenerates at the
  wrap point, js sends `refresh`, which goes through `[deferlow]` back as `refreshui`
  in the low-priority thread.

## Decisions where the brief left a choice

* **Clock** = song position from `[transport]`, not a free counter, so the pattern
  stays in time with bars; each Play counts from the bar where playback started (Live's
  `is_playing`, read by a `LiveAPI` observer in the js; positions in one frame built from
  Live's bar numbers). A plain counter (`bang`/`reset`) is the fallback.
* **Unseeded** = a new random seed each time the pattern wraps. `Math.random` only
  picks seeds; every draw still goes through mulberry32.
* **Rule step index** = 0-based index of the drawn step. Step 0 is never drawn.
* **Grace placement**: hit k of `count` lands at `offset + (1-offset)(k-1)/count` of the step.
  All grace hits use the same velocity scale.
* **UI slots** = 8 states (the engine allows 16). Roll dials follow slot position,
  not state name.
* **Seed UI range** = 0..2^24-1, because Live parameters are float32.

## Future extensions (not built)

* Continuous accent-curve editor: this would become another rule type in
  `applyStepRules` (per-step multiplier from a curve). The sampling path stays the same.
* Node-graph matrix view (jsui), 2nd-order chains, per-hit velocity or probability.
