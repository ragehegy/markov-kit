# Quick start

Get a groove out of Markov Kit in about two minutes.

## What you need

- **Ableton Live 11 Suite**, or **Live 11 Standard with the Max for Live add-on**.
  Live Intro and Lite can't run Max for Live devices.
- **macOS.** That's what v0.1.0 is tested on. Live 12 and Windows aren't tested yet.
- Any drum instrument. A **Drum Rack** works out of the box.

## 1. Install

1. Download [Markov Kit.amxd](../../device/Markov%20Kit.amxd) (on GitHub, click the file, then
   the download button).
2. Put it somewhere you'll find it again. The easiest place is Live's User Library:
   drag the file onto **Places > User Library** in Live's browser.

## 2. Set up a track

1. Create a **MIDI track** and load a **Drum Rack** on it (any kit from the browser).
2. Drag **Markov Kit** onto the same track, **in front of** the Drum Rack. MIDI effects
   always sit to the left of the instrument; Live puts it there for you.

<!-- screenshot: Markov Kit in front of a Drum Rack, default state (docs/assets/quick-start-device.png) -->

## 3. Press play

Press Live's **Play**. You hear a kick, snare, hats and percussion pattern, 16 steps long,
looping in time with Live.

The status line under the device's title reads `v0.1.0  ok  seed 1234`.
`seed 1234` is the number the pattern was built from. The same seed always gives the
same pattern.

## 4. Change the groove

Try these one at a time while it plays:

| Do this | What happens |
|---|---|
| Click **New pattern** | A new random pattern. Its seed shows in the **Seed** box. |
| Turn **Busy** left or right | Fewer or more hits (more or less silence). |
| Turn **Repeats** right | Drums repeat themselves more, like runs of hats. |
| Click the **Rolls** tab, turn the **Snare** dial up | Snare hits get quick extra hits after them. |
| Change **Steps** to 12 or 32 | A shorter or longer loop. |

Most changes wait for you: the status line says `changed: click Apply`. Click
**Apply changes** to hear them, or tick **Auto apply** so every change applies straight away.

## 5. Keep what you like

- Saving your Live Set saves everything: knobs, drums, the matrix and your rules.
- Write down the **seed** of a pattern you like. Typing it back into **Seed** brings the
  pattern back, as long as the other settings are the same.
- Lost? Click **Reset** to go back to the factory state.

The right-hand panel has three tabs: **Drums** (sounds and the chance table), **Rolls**
(extra hits) and **Rules** (step weights). Only one shows at a time.

## Next

- [Controls](CONTROLS.md): what every control does.
- [Recipes](RECIPES.md): settings for four-on-the-floor, backbeats, sparse and busy grooves.
- [Rules](RULES.md): put a drum on (or keep it off) chosen steps.
- [Live workflows](LIVE_WORKFLOWS.md): automation, Push and MIDI controllers, recording clips.
- [FAQ](FAQ.md): when something doesn't sound right.

Tip: hover the mouse over any control and read Live's **Info View** (bottom-left of Live's
window; show it with **View > Info**). Every control explains itself there.
