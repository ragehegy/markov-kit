# Golden-pattern test in Live

Checks that Markov Kit, running in a real Live, plays exactly the notes the engine predicts.
It's the in-Live layer of the [compatibility plan](../build/COMPATIBILITY_PLAN.md): any
difference between operating systems, Live or Max versions that changes notes, velocities or
timing shows up as a failed comparison, with no listening needed.

## How it works

1. A small Live **control-surface script**, `tests/live-harness/MarkovKitHarness`, runs inside
   Live and listens on `127.0.0.1:9898` (this computer only).
2. `npm run test:live -- run` asks it to:
   1. add a temporary MIDI track with Markov Kit (from your User Library), and a second track
      that records its MIDI;
   2. set the scenario's parameters;
   3. play 2 bars at 120 BPM and record them;
   4. send the recorded notes back;
   5. delete both tracks and restore tempo and launch quantization.
3. The runner computes the expected notes by running `device/src/markov.js` in Node (the same
   engine code), then compares every recorded bar:
   - pitches and velocities must match exactly;
   - start times within 0.03 beats, lengths within 0.06 beats;
   - a recording that started mid-pattern is detected and reported as an offset.

Scenarios (in `scripts/live-test-lib.mjs`): **factory** (seed 1234, factory settings) and
**rolls** (Roll 2 = 0.6, Hits 2, which adds grace notes after Snare hits).

## One-time setup

1. `npm run test:live -- install` copies the harness to
   `~/Music/Ableton/User Library/Remote Scripts/MarkovKitHarness` on macOS, or
   `~\Documents\Ableton\User Library\Remote Scripts\MarkovKitHarness` on Windows.
2. Restart Live.
3. In **Preferences > Link, Tempo & MIDI**, pick **MarkovKitHarness** in a free **Control
   Surface** slot. Input and Output stay "None".
4. Make sure the current `device/Markov Kit.amxd` is in your User Library
   (`npm run build:device -- --install` on macOS; on Windows, copy it to
   `User Library\Presets\MIDI Effects\Max MIDI Effect`).

`npm run test:live -- ping` should then answer with the harness and Live versions.

## Running it

```bash
npm run test:live -- run
```

Options:

- `--scenario factory|rolls|all` (default all)
- `--bars 2` and `--tempo 120`
- `--config D --save` writes `compat/results/<version>/D.json` for the
  [compatibility matrix](../../compat/matrix.json), where D is the config id from the
  compatibility plan.

Use an empty Live Set, or one you don't mind: the test adds and removes two tracks, and sets
the song position to the start. Your other tracks aren't touched, but Live's undo history
will show the steps.

## When it fails

The runner lists the first differences, e.g.
`cycle 2, note 5 (beat 1.250): velocity 90, expected 100`. Check Live's `Log.txt` for lines
starting with `MarkovKitHarness`.

Common causes:

- an old device file in the User Library (rebuild and install);
- a time signature other than 4/4;
- another control surface also using port 9898.
