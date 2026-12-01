# Markov Drum Generator: Max for Live MIDI Effect (Live 11 Suite)

A MIDI Effect that sits in front of a Drum Rack (or any instrument). It generates a
first-order Markov-chain rhythm locked to Live's tempo and bar grid. Incoming MIDI
passes through unchanged. This is a port of the web prototype in this repo
(`../src/engine`). With the same seed and settings, it plays the same pattern.

## What's here

| File | What it is |
|---|---|
| [markov.js](markov.js) | The whole engine plus device glue, for one `[js]` object. Paste-ready, ES5 (Max 8). |
| [markov_ui_builder.js](markov_ui_builder.js) | Optional one-shot script that builds the 8x8 matrix grid and state table in your patch. |
| [markov_layout.js](markov_layout.js) | Optional one-shot script that puts every control into the Presentation view, adds labels and prints a checklist. See [docs/PRESENTATION_CHECKLIST.md](docs/PRESENTATION_CHECKLIST.md). |
| [docs/PATCH_GUIDE.md](docs/PATCH_GUIDE.md) | Step-by-step objects, cords and Inspector settings for the Max patch, with each Max-specific assumption marked **VERIFIED** (tested in Live 11) or **VERIFY** (not yet tested). |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the layers stack, the data flow, threading, and what is out of scope. |
| `test/` | Node tests: exact parity with the web prototype, plus the rule, roll and persistence layers. |

## Install and build (one time)

1. Live 11: **Browser > Max for Live > Max MIDI Effect**. Drag it onto a MIDI track
   that has a Drum Rack after it, then click **Edit**.
2. Save as `Markov Drum.amxd` and copy `markov.js` and `markov_ui_builder.js` next to it.
3. Follow [docs/PATCH_GUIDE.md](docs/PATCH_GUIDE.md) sections 1 to 7. The minimum that
   makes sound is sections 1 to 4 (pass-through, js, note path, clock).
4. Freeze the device (snowflake) and save it. It now shows up in your User Library.

## Use it

1. Put **Markov Drum** on a MIDI track, before a Drum Rack. Press play in Live.
2. Default states are Kick 36, Snare 38, Hats 42, Perc 37 and Rest. These match the
   standard Drum Rack pads (C1, D1, F#1, C#1). Change a state's note in its row
   (set it to -1 to make it silent).
3. Edit the matrix: row = current state, column = next state. Click **Normalize**
   when the row sums drift away from 1.
4. **Regenerate** rebuilds the pattern with the current seed (same result every
   time). **New Seed** picks a new seed. Turn **Seeded** off for live randomness:
   you get a fresh pattern each loop, and its seed shows in the status line so you
   can keep it.
5. **Density** pushes the pattern toward fewer or more rests. **Stickiness** pushes
   it toward more or fewer repeats. Neither one edits the matrix.
6. **Rolls panel**: give a state a roll chance to add grace hits after its main
   hit (offset, count and velocity are global).
7. **Step weights panel**: type a rule such as `Snare step % 4 == 2 x3` and press
   Enter. Remove it with the menu and **Remove Rule**.
8. Everything is saved with the Live Set: `live.*` knobs through Live's own
   parameter system, and the matrix, states and rules through a `[pattr]` blob.

Tip: to record the result as a clip, set a second MIDI track's input to this track
(Post FX) and arm it.

## Tests

Run from the repo root (uses the root `node_modules`):

```bash
npx vitest run --config max-device/test/vitest.config.ts
```

The tests load `markov.js` in a Node VM with Max's globals stubbed, and check:
mulberry32 and the generated sequences match `src/engine` bit for bit (also with
the `Math.imul` polyfill that Max 8 needs); rules adjust only the draw and never
the matrix; the roll pass never touches the sequence; the persistence round trip
works; clock dedupe and phase lock work.
What they cannot check: real Max object behavior. That was tested by hand in Live 11
on 2026-12-01; the results are the **VERIFIED** notes in the patch guide.

## Scope

Built, in priority order: core engine, density/stickiness, roll layer, step-weight
rules. Out of scope (same as the prototype): 2nd-order chains, a continuous
accent-curve editor (future extension of the rule layer), and a node-graph UI.
