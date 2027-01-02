# Live workflows

For people who want to automate Seed Runner, play it from hardware, or turn its output into
clips.

## How it follows Live's clock

- Seed Runner plays while Live's transport runs and follows the tempo, including changes.
- Every time you press Play, the pattern starts at step 1 on the bar where playback starts,
  and repeats every **Steps** steps from there in time with Live's bars. Play from the song
  start, from a marker mid-song or after Stop: you hear step 1 first. When the song loops back
  while playing, the pattern starts again from the loop start's bar (step 1 if the loop
  starts on a bar line). Jumping ahead while playing
  keeps the pattern going on the same grid.
- Start playback inside a bar (say on beat 3) and you hear the step that belongs on that beat
  of a pattern that started at the bar line.
- MIDI you play into the track passes through untouched, so you can play the Drum Rack on
  top of the pattern.

## Automation

Every knob, button and box in the Generate and Feel columns, and on the Map tab,
is a Live parameter, under the name it shows on the device (see [Controls](CONTROLS.md)):

- **Draw automation:** right-click a control > **Show Automation**, or pick it in the
  track's automation chooser.
- **Clip envelopes** work too, so a clip can push Busy up during a fill.
- Good targets: **Busy** and **Repeats** for build-ups, **Roll 1** to **Roll 8** for fills,
  **Seed** to jump between patterns you saved.

The chances (Chance tab), note names and pitches, and rules are not parameters. They are saved
with the Set but can't be automated. Neither can Pattern, Edit, Follow Rack and the editor tab.

## Push and MIDI controllers

- **Push:** select the track; the device's parameters appear on Push's encoders in three
  banks. **Main:** New, Lock, Busy, Repeats, Length, Velocity, Apply, Write. **Rolls:** Roll 1
  to 5, Hits, Where, Volume. **Clip:** Clip, Write, Steps, Rate. Write works only while
  **Clip** is on.
- **MIDI map:** press **Cmd-M** (MIDI Map Mode), click a control on the device, move a knob
  or press a pad on your controller, then press Cmd-M again. Mapping **New** to a pad
  gives you a "new pattern" button.
- **Key map:** **Cmd-K** works the same way with your computer keyboard.

## Write the pattern into a clip

1. Turn on **Clip**. The device goes silent; the pattern stays as it is.
2. In Session View, select an empty slot on Seed Runner's track (or a clip there).
3. Press **Write** once. An empty slot gets a new clip named after the seed, for example
   "Runner 1234". A clip that's already there keeps all your notes; Seed Runner adds its own.
4. Change the pattern (**New**, the knobs, the editor). Each change goes into the clip by
   itself, also while it plays. With **Auto** off, edits go in when you press **Apply**.
5. To write into another clip, select it and press **Write** again. The first clip keeps its
   notes.

**Undo** takes a write back. Notes you move or edit by hand are yours: the device doesn't touch
them again. [Controls](CONTROLS.md#generate) has every detail.

Turn **Clip** off to hear the device play again (stop the clip first, or you hear both).

## Record the device as it plays

To keep what the device plays live (with Lock off, a new pattern each loop):

1. Create a second MIDI track.
2. Set its **MIDI From** to the Seed Runner track, and the second chooser to **Post FX**.
3. Set **Monitor** to **Off** (so you don't hear it twice) and **arm** the track.
4. Record a clip on it for as many bars as you want.

Now you can edit the clip by hand, drag it to another track, or remove Seed Runner.

## Same pattern every time

With **Lock** on, the pattern depends only on: the seed, Steps, Start, the chances, the
notes, Busy, Repeats and the rules. Roll settings add grace notes but never change
which notes play. Save those settings (or save the Set) and the groove comes back exactly.

The [web simulator](../dev/SIMULATOR.md) uses the same engine: with the same seed, matrix and
macros it gives the same pattern (it has no rules or rolls yet).

## Several instances

You can run Seed Runner on as many tracks as you like. Each copy has its own settings and
saves them with the Set. Give them different seeds or rules for interlocking parts. To give
two of them the same chances, click **Copy** on one's Chance tab and **Paste** on the other's.
