# Live workflows

For people who want to automate Markov Kit, play it from hardware, or turn its output into
clips.

## How it follows Live's clock

- Markov Kit plays while Live's transport runs and follows the tempo, including changes.
- The pattern is locked to the song position: step 0 of the pattern always falls on
  bar 1 of the song, and it repeats every **Steps** steps from there. Start playback in
  the middle of the song and you hear the step that belongs there.
- MIDI you play into the track passes through untouched, so you can play the Drum Rack on
  top of the pattern.

## Automation

Every knob, button and box in the Play and Feel sections and the Drums and Rolls tabs is a
Live parameter. Automation lanes and MIDI mapping use the parameter names, shown in brackets
in [Controls](CONTROLS.md) (for example **Busy** is "Density"):

- **Draw automation:** right-click a control > **Show Automation**, or pick it in the
  track's automation chooser. Lanes use the full names (for example "Density").
- **Clip envelopes** work too, so a clip can push Density up during a fill.
- Good targets: **Density** (Busy) and **Stickiness** (Repeats) for build-ups, **Roll 1** to
  **Roll 8** for fills, **Seed** to jump between patterns you saved.

The matrix, state names and rules are not parameters. They are saved with the Set but can't
be automated.

## Push and MIDI controllers

- **Push:** select the track; the device's parameters appear on Push's encoders in banks,
  with short names (New Pattern, Apply, Busy, Repeats, Roll 1...).
- **MIDI map:** press **Cmd-M** (MIDI Map Mode), click a control on the device, move a knob
  or press a pad on your controller, then press Cmd-M again. Mapping **New pattern** to a pad
  gives you a "new pattern" button.
- **Key map:** **Cmd-K** works the same way with your computer keyboard.

## Record the pattern as a clip

The device writes MIDI in real time; to keep it as a clip:

1. Create a second MIDI track.
2. Set its **MIDI From** to the Markov Kit track, and the second chooser to **Post FX**.
3. Set **Monitor** to **Off** (so you don't hear it twice) and **arm** the track.
4. Record a clip on it for as many bars as you want.

Now you can edit the clip by hand, drag it to another track, or remove Markov Kit.

## Same pattern every time

With **Lock pattern** on, the pattern depends only on: the seed, Steps, Start, the chance
table, the drums, Busy, Repeats and the rules. Roll settings add grace notes but never change
the drums. Save those settings (or save the Set) and the groove comes back exactly.

The [web simulator](../dev/SIMULATOR.md) uses the same engine: with the same seed, matrix and
macros it gives the same pattern (it has no rules or rolls yet).

## Several instances

You can run Markov Kit on as many tracks as you like. Each copy has its own settings and
saves them with the Set. Give them different seeds or rules for interlocking parts.
