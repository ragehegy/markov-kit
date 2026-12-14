# Quick start

Get a groove out of Seed Runner in about two minutes.

> **Needs Live Suite, or Live Standard with the Max for Live add-on.** It doesn't run in Live
> Standard, Intro or Lite on their own: those can't load Max for Live devices from outside Ableton.
> Not sure which edition you have? **About Live** shows it (in the Live menu on macOS, the Help menu on Windows). No Suite? Ableton's
> free 30-day trial of Live Suite runs Seed Runner.

## What you need

- **Ableton Live 11 or newer**: Suite, or Standard with the Max for Live add-on.
  Live Intro and Lite can't run Max for Live devices.
- **macOS.** Tested on Live 11 on macOS. Windows: v0.1.2 was tried on Live 12 Suite on
  Windows 11 (ARM, in Parallels) and worked; Windows on a regular PC isn't tested yet (see
  [Compatibility](COMPATIBILITY.md)).
- A **Drum Rack** works out of the box. A synth works too: see
  [With a synth](#with-a-synth).

## 1. Install

1. Download [Seed Runner.amxd](../../device/Seed%20Runner.amxd) (on GitHub, click the file, then
   the download button), or get the zip from the
   [latest release](https://github.com/ragehegy/markov-kit/releases/latest).
2. Put it somewhere you'll find it again. The easiest place is Live's User Library:
   drag the file onto **Places > User Library** in Live's browser.
3. Want the groove presets from the zip too (DnB groove, House, Trap, Jungle break, Lo-fi
   beat, Breakbeat, Half-time)? Put `Seed Runner.amxd` and the `.adv` files together in your
   User Library's `Presets/MIDI Effects/Max MIDI Effect` folder. The presets look for the
   device there.

## 2. Set up a track

1. Create a **MIDI track** and load a **Drum Rack** on it (any kit from the browser).
2. Drag **Seed Runner** onto the same track, **in front of** the Drum Rack. MIDI effects
   always sit to the left of the instrument; Live puts it there for you.
3. Seed Runner reads the Drum Rack's pad names and gives each note its pad: Kick goes to
   the kick, Snare to the snare, and so on. If a pad's name doesn't say what it is, see
   [It plays the wrong notes](FAQ.md#no-sound-or-wrong-sound).

![Seed Runner in front of a Drum Rack (Garage Kit), factory state](../assets/quick-start-device.png)

## 3. Press play

Press Live's **Play**. You hear a kick, snare, hats and percussion pattern, 16 steps long,
looping in time with Live.

The device opens as a narrow strip: **Generate** on the left, **Feel** on the right. The
**Seed** box shows `1234`, the number the pattern was built from. The same seed always gives
the same pattern.

Click **Pattern** (bottom right) to see it: one row per note (Kick, Snare, Hats, Perc), one
cell per step, with the step playing now lit up.

## 4. Change the groove

Try these one at a time while it plays:

| Do this | What happens |
|---|---|
| Click **New** | A new random pattern. Its seed shows in the **Seed** box. |
| Turn **Busy** left or right | Fewer or more hits (more or less silence). |
| Turn **Repeats** right | Notes repeat themselves more, like runs of hats. |
| Click **Edit**, then the **Rolls** tab, raise the **Snare** slider | Snare hits get quick extra hits after them. |
| Change **Steps** to 12 or 32 | A shorter or longer loop. |

Most changes wait for you: **Apply** lights up orange and the pattern view dims. Click
**Apply** to hear them, or turn on **Auto** so every change applies straight away.

## 5. Keep what you like

- Saving your Live Set saves everything: knobs, notes, chances and your rules.
- Write down the **seed** of a pattern you like. Typing it back into **Seed** brings the
  pattern back, as long as the other settings are the same.
- Lost? **Edit** > **Map** > **Reset** goes back to the factory state.

The editor (**Edit**) has four tabs: **Chance** (what's likely to play next), **Rolls**
(extra hits), **Rules** (favour or block a note on chosen steps) and **Map** (names, pitches,
rest and start note). Only one shows at a time.

## With a synth

Seed Runner plays MIDI notes, so any instrument works. Put it in front of a synth instead of a
Drum Rack, then open **Edit** > **Map** and set each note's **Note** to a pitch that suits the
sound (for example C3, D#3, G3 and A#3). Rename the notes if you like. **Follow Rack** has
nothing to follow without a Drum Rack, so the notes stay where you set them.

## Next

- [Controls](CONTROLS.md): what every control does.
- [Recipes](RECIPES.md): settings for four-on-the-floor, backbeats, sparse and busy grooves.
- [Rules](RULES.md): put a note on (or keep it off) chosen steps.
- [Live workflows](LIVE_WORKFLOWS.md): automation, Push and MIDI controllers, recording clips.
- [FAQ](FAQ.md): when something doesn't sound right.

Tip: hover the mouse over any control and read Live's **Info View** (bottom-left of Live's
window; show it with **View > Info**). Every control explains itself there.
