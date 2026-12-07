# Seed Runner: the Max for Live device (Live 11, macOS)

A MIDI Effect that sits in front of a Drum Rack (or any instrument). It generates a
first-order Markov-chain rhythm locked to Live's tempo and bar grid. Incoming MIDI
passes through unchanged. This is a port of the web prototype in this repo
(`../simulator/src/engine`). With the same seed and settings, it plays the same pattern.

## What's here

| File | What it is |
|---|---|
| [Seed Runner.amxd](Seed%20Runner.amxd) | The frozen device. Drag it onto a MIDI track in Live. |
| [src/markov.js](src/markov.js) | The whole engine plus device glue, for one `[js]` object. ES5 (Max 8). Frozen into the .amxd. |
| [src/ui-layout.mjs](src/ui-layout.mjs) | Where every control sits, the labels, and the Drums/Rolls/Rules page tab. Applied by `npm run build:device`. |
| [src/ui-text.mjs](src/ui-text.mjs) | The Info View help text and short names for every control. Applied by `npm run build:device`. |
| [tools/markov_ui_builder.js](tools/markov_ui_builder.js) | One-shot patch script: builds the 8x8 matrix grid and state table. Not part of the device. |
| [tools/markov_layout.js](tools/markov_layout.js) | Legacy one-shot patch script for the original layout (now replaced by `src/ui-layout.mjs`). See [PRESENTATION_CHECKLIST.md](../docs/build/PRESENTATION_CHECKLIST.md). |
| [presets/](presets/) | Device presets (coming in v0.1.0). |
| [test/](test/) | Node tests: exact parity with the simulator engine, plus the rule, roll, persistence and layout layers. |

Build docs live in [docs/build/](../docs/build/): the [patch guide](../docs/build/PATCH_GUIDE.md)
(each Max-specific assumption marked **VERIFIED** or **VERIFY**) and the
[architecture](../docs/build/ARCHITECTURE.md).

## Build it from scratch (one time)

To just use the device, drag [Seed Runner.amxd](Seed%20Runner.amxd) onto a MIDI track. The steps
below rebuild the patch from source.

1. Live 11: **Browser > Max for Live > Max MIDI Effect**. Drag it onto a MIDI track
   that has a Drum Rack after it, then click **Edit**.
2. Save as `Seed Runner.amxd` and copy `src/markov.js` and `tools/markov_ui_builder.js` next to it.
3. Follow the [patch guide](../docs/build/PATCH_GUIDE.md) sections 1 to 7. The minimum that
   makes sound is sections 1 to 4 (pass-through, js, note path, clock).
4. Freeze the device (snowflake) and save it. It now shows up in your User Library.

## Use it

Full user guide: [Quick start](../docs/user/QUICK_START.md) and the other pages in
[docs/user/](../docs/user/). The short version:


1. Put **Seed Runner** on a MIDI track, before a Drum Rack. Press play in Live.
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

Run from the repo root:

```bash
npm install
npm run test:device               # device only
npm test                          # device + simulator
npm run build:device -- --install # rebuild the .amxd from src/ and install it in Live
```

The tests load `markov.js` in a Node VM with Max's globals stubbed, and check:
mulberry32 and the generated sequences match `simulator/src/engine` bit for bit (also with
the `Math.imul` polyfill that Max 8 needs); rules adjust only the draw and never
the matrix; the roll pass never touches the sequence; the persistence round trip
works; clock dedupe and phase lock work.
What they cannot check: real Max object behavior. That was tested by hand in Live 11
on 2026-12-01; the results are the **VERIFIED** notes in the patch guide.

## Scope

Built, in priority order: core engine, density/stickiness, roll layer, step-weight
rules. Out of scope (same as the prototype): 2nd-order chains, a continuous
accent-curve editor (future extension of the rule layer), and a node-graph UI.
