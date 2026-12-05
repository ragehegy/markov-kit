# Release drafts for v0.1.0

**Status:** GitHub Release published 2026-12-01 (approved by the owner). The maxforlive.com
listing text below is still to be pasted in by the owner.

## 1. GitHub Release text

**Title:** Markov Kit v0.1.0

**Body:**

> **Markov Kit** is a free Max for Live device that writes drum patterns with a Markov chain.
> Put it in front of a Drum Rack, press play, and shape the groove's habits instead of
> programming every hit. Same seed, same groove, every time.
>
> **Download:** `Markov Kit v0.1.0.amxd` below. Drag it onto a MIDI track, before a Drum Rack.
>
> **Requirements:** Ableton Live 11 Suite, or Live 11 Standard with Max for Live, on macOS.
> Live 12 and Windows aren't tested yet.
>
> **Start here:** [Quick start](https://github.com/ragehegy/markov-kit/blob/main/docs/user/QUICK_START.md)
>
> **What's in it:** a compact strip with a fold-out pattern view and editor; drag-to-edit
> chances of which drum comes next, up to 8 drums; seeds and pattern lock; Busy / Repeats /
> Length / Velocity feel controls; per-drum rolls; click-to-edit step rules; tempo and
> song-position lock; full Live automation and mapping; hover help on every control. Full list: [CHANGELOG](https://github.com/ragehegy/markov-kit/blob/main/CHANGELOG.md).
>
> Found a bug or have an idea? [Open an issue](https://github.com/ragehegy/markov-kit/issues/new/choose).

**Assets:** `Markov Kit v0.1.0.amxd` (copy of `device/Markov Kit.amxd`), presets when ready.

## 2. GitHub repository settings (owner approval needed)

- **Description:** Free Max for Live device that writes drum patterns with a Markov chain.
  Ableton Live 11, macOS.
- **Topics:** `max-for-live`, `ableton-live`, `ableton`, `markov-chain`, `drum-machine`,
  `generative-music`, `midi`, `music-production`, `step-sequencer`
- **Website:** link to `docs/user/QUICK_START.md` until there's a site.
- **Social preview image:** 1280 x 640, device screenshot + name. Made in the demo-media pass.

## 3. maxforlive.com listing (owner updates it with their account)

**Live:** https://maxforlive.com/library/device/17588/markov-kit (created by the owner,
2026-12-01; updated to v0.1.0 the same day with the values below).

**File to upload:** `device/Markov Kit.amxd` in this repo
(`~/projects/markov-kit/device/Markov Kit.amxd`). It's byte-identical to the copy in your User
Library and to the one inside `Markov-Kit-v0.1.0.zip` on the GitHub Release.

**Images to upload:** `docs/assets/controls-overview.png` (main image), `rules-page.png`,
`quick-start-device.png`, and `hero.gif` if the site takes GIFs.

Fields as the site asks for them; paste and adjust.

- **Device name:** Markov Kit
- **Version:** 0.1.0
- **Device type:** MIDI Effect
- **Live version:** Live 11 (Suite, or Standard + Max for Live)
- **Max version:** Max 8 (bundled with Live 11)
- **Category / tags:** Sequencer, Generative, Drums, Probability, Markov, Rhythm
- **License:** MIT (free)
- **Website / source:** https://github.com/ragehegy/markov-kit
- **Short description (one line):**
  Drum patterns from a Markov chain: shape the groove's habits, not every hit.
- **Description:**

  ```text
  NEEDS LIVE SUITE, or Live Standard with the Max for Live add-on. It doesn't run in Live Standard, Intro or Lite on their own.

  Markov Kit writes drum patterns for any Drum Rack. Each step depends on the one before, following chances you drag into shape: after a kick, how likely is a snare? Turn Busy for more or less silence, Repeats for runs of hats or kicks, add rolls to any drum, and click rules onto the pattern to put a kick on every beat or keep the snare off the downbeats.

  Every pattern comes from a seed: the same seed and settings always play the same groove, so you can explore freely and come back to the one you liked. Unlock it for a new groove every bar.

  Locked to Live's tempo and song position. Every control can be automated or mapped to Push. Hover any control for help in Live's Info View. Free and open source (MIT).

  HOW TO USE
  1. Create a MIDI track with a Drum Rack (any kit).
  2. Drag Markov Kit onto the track, in front of the Drum Rack.
  3. Press play: a 16-step groove plays in time with Live.
  4. New = a new pattern. Busy and Repeats shape it. Lock keeps it; the Seed number brings it back.
  5. Pattern shows the hits; Edit opens four tabs:
     Chance - drag which drum is likely to come next
     Rolls - quick extra hits per drum
     Rules - make a drum more or less likely on chosen steps
     Drums - names, MIDI notes, rest and start drum
  6. Most edits wait for Apply (it lights up), or turn on Auto.

  Requirements: Live 11 Suite, or Live 11 Standard with the Max for Live add-on, on macOS. Live Standard, Intro and Lite without Max for Live can't load it. Live 12 and Windows aren't tested yet. Want to try it without Suite? Ableton's free 30-day Live Suite trial works.

  Quick start, full docs and issues: https://github.com/ragehegy/markov-kit
  ```

### Prompt for Claude (claude.ai with Claude in Chrome, or paste into any Claude chat)

```text
I'm updating my device listing on maxforlive.com: https://maxforlive.com/library/device/17588/markov-kit
I'm logged in. Open the listing's edit page and fill in the form with the values below. Don't
upload files and don't submit: I'll upload the device file and images myself, then review and
save. If a field isn't on the form, skip it; if the form has a field not listed here, leave it
as it is and tell me.

Device name: Markov Kit
Version: 0.1.0
Device type: MIDI Effect
Live version: Live 11
Max version: Max 8
Tags: Sequencer, Generative, Drums, Probability, Markov, Rhythm
License: MIT / free
Website: https://github.com/ragehegy/markov-kit
Short description: Drum patterns from a Markov chain: shape the groove's habits, not every hit.
Description: <paste the Description block from docs/release/RELEASE_v0.1.0.md here>
```
