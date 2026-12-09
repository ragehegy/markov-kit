# Golden-pattern test in Live

Checks that Seed Runner, running in a real Live, plays exactly the notes the engine predicts.
It's the in-Live layer of the [compatibility plan](../build/COMPATIBILITY_PLAN.md): any
difference between operating systems, Live or Max versions that changes notes, velocities or
timing shows up as a failed comparison, with no listening needed.

## How it works

1. A small Live **control-surface script**, `tests/live-harness/SeedRunnerHarness`, runs inside
   Live and listens on `127.0.0.1:9898` (this computer only).
2. `npm run test:live -- run` asks it to:
   1. add a temporary MIDI track with Seed Runner (from your User Library), and a second track
      that records its MIDI;
   2. set the scenario's parameters;
   3. play 2 lead-in bars plus the bars to check (default 2) at 120 BPM, recording them;
   4. send the recorded notes back;
   5. delete both tracks and restore tempo and launch quantization.
3. The runner computes the expected notes by running `device/src/markov.js` in Node (the same
   engine code), drops the 2 lead-in bars (warm-up after loading), then compares every
   recorded bar:
   - pitches and velocities must match exactly;
   - start times within **50 ms** (late), lengths within 30 ms. 50 ms is still under half a
     1/16 step at 120 BPM, so a note on the wrong step always fails;
   - a recording that started mid-pattern is detected and reported as an offset.

   Every run prints the average and worst timing, and a note when a hit was over 25 ms late.

**Why 50 ms and not tighter:** Max for Live hands generated MIDI to Live at audio-buffer
boundaries, so single notes can arrive about one buffer late, more right after loading. On the
owner's Mac (Live 11.0.12, 2026-12-06) the average was 1 to 3 ms and the worst 16 to 41 ms. A
smaller audio buffer (Preferences > Audio) tightens it.

Scenarios (in `scripts/live-test-lib.mjs`): **factory** (seed 1234, factory settings) and
**rolls** (Roll 2 = 60 %, Hits 2, which adds grace notes after Snare hits).

## One-time setup

1. `npm run test:live -- install` copies the harness to
   `~/Music/Ableton/User Library/Remote Scripts/SeedRunnerHarness` on macOS, or
   `~\Documents\Ableton\User Library\Remote Scripts\SeedRunnerHarness` on Windows.
2. Restart Live.
3. In **Preferences > Link, Tempo & MIDI**, pick **SeedRunnerHarness** in a free **Control
   Surface** slot. Input and Output stay "None".
4. Make sure the current `device/Seed Runner.amxd` is in your User Library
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
- `--start-ms 50` and `--duration-ms 30` (tolerances)
- `--config D --save` writes `compat/results/<version>/D.json` for the
  [compatibility matrix](../../compat/matrix.json), where D is the config id from the
  compatibility plan.

Use an empty Live Set, or one you don't mind: the test adds and removes two tracks, and sets
the song position to the start. Your other tracks aren't touched, but Live's undo history
will show the steps.

## What it has found

- **Touching notes (fixed for 0.1.2):** with rolls on, a hit of a drum ended exactly when the
  next hit of the same drum started. Live then cut the first note short, or a note-off arriving
  in the same millisecond silenced the next note. Now hits of the same drum always end 2 ms
  before the next one, also across steps at Length 1.0.

- **A missing roll hit (open):** 1 of about 18 rolls runs on 0.1.2 missed one roll hit; it
  didn't happen again in the next 17 runs. Run with `--repeat 5 --save`: failing runs keep
  their raw notes in the saved report, so the next occurrence shows which hit and when.

## When it fails

The runner lists the first differences, e.g.
`cycle 2, note 5 (beat 1.250): velocity 90, expected 100`. Check Live's `Log.txt` for lines
starting with `SeedRunnerHarness`.

Common causes:

- an old device file in the User Library (rebuild and install);
- a time signature other than 4/4;
- another control surface also using port 9898.
