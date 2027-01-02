# Seed Runner

[![CI](https://github.com/ragehegy/markov-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/ragehegy/markov-kit/actions/workflows/ci.yml)

**A free Max for Live device that writes patterns with a Markov chain, for a Drum Rack or any
instrument.**

> **Needs Live Suite, or Live Standard with the Max for Live add-on.** It doesn't run in Live
> Standard, Intro or Lite on their own: those can't load Max for Live devices from outside Ableton.

Put it in front of a Drum Rack (or a synth), press play, and it plays a groove that follows your
rules: which note tends to follow which, how busy it is, where the accents land. Same seed,
same groove, every time.

![Seed Runner playing in Live: the pattern view follows the playhead](docs/assets/hero.gif)

- **Grooves with habits, not noise:** each step depends on the one before, so patterns feel
  played, not random.
- **Shape it, don't program it:** drag the chances of what plays next, turn Busy and
  Repeats, add rolls to any note.
- **Rules for the steps that matter:** "kick on every beat", "no snare on the downbeats",
  set with a few clicks and shown right on the pattern.
- **Small until you need more:** a narrow strip of controls, with the pattern view and the
  editor folding out when you want them.
- **Repeatable:** a seed number brings any pattern back. Or unlock it for a new groove every
  bar.
- **Plays with Live:** follows tempo and song position; its controls can be automated and
  MIDI-mapped, and the main ones sit in three Push banks.
- **Writes clips:** turn on Clip and press Write, and the pattern goes into a Live clip and
  follows every change. Your own notes in the clip stay.
- **Follows your Drum Rack:** each note finds the pad whose name matches (Kick, Snare, Hats...),
  and follows along when you swap the kit.

**Status:** v0.2.1, tested on **Live 11 (Suite, or Standard + Max for Live) on macOS**, and
tried on Live 12 Suite on Windows 11. See [Compatibility](docs/user/COMPATIBILITY.md).

Seed Runner was called **Markov Kit** up to v0.1.3. What's new in v0.2.1: six more groove
presets (House, Trap, Jungle break, Lo-fi beat, Breakbeat, Half-time), Play always starts the
pattern at step 1, and names and labels on the device show in full. v0.2.0 brought clip
writing, notes that follow your Drum Rack, removing any note and copying chances between
devices. Full list: [CHANGELOG](CHANGELOG.md).

## Get it

1. Download the zip from the **[latest release](https://github.com/ragehegy/markov-kit/releases/latest)**
   and unzip it. It holds `Seed Runner.amxd` and seven groove presets (where to put them:
   [Quick start](docs/user/QUICK_START.md#1-install)).
2. Drag it onto a MIDI track, in front of a Drum Rack.
3. Press play.

Then read the **[Quick start](docs/user/QUICK_START.md)** (two minutes).

## Documentation

| You are... | Start here |
|---|---|
| A musician or producer | [Quick start](docs/user/QUICK_START.md), [Recipes](docs/user/RECIPES.md), [FAQ](docs/user/FAQ.md), [Compatibility](docs/user/COMPATIBILITY.md) |
| A Live power user | [Live workflows](docs/user/LIVE_WORKFLOWS.md), [Rules](docs/user/RULES.md) |
| Curious how it works | [Markov basics](docs/concepts/MARKOV_BASICS.md) |
| Building Max for Live devices | [Patch guide](docs/build/PATCH_GUIDE.md), [Architecture](docs/build/ARCHITECTURE.md) |
| A developer | [Contributing](docs/dev/CONTRIBUTING.md), [Engine](docs/dev/ENGINE.md) |

All docs: [docs/](docs/README.md). Plan: [Roadmap](docs/ROADMAP.md).

## What's in this repo

| Folder | What it is |
|---|---|
| [device/](device/) | The device: `Seed Runner.amxd`, its source (`src/`), patch tools and tests |
| [docs/](docs/) | Documentation, split by reader |
| [simulator/](simulator/) | A web app to explore the same engine in the browser |
| [scripts/](scripts/) | Build tools: device builder, `.amxd` reader/writer, link checker |

## For developers

```bash
npm install
npm test                           # device + simulator tests
npm run sim                        # open the web simulator
npm run build:device  # rebuild the device from source and install it in Live
```

See [Contributing](docs/dev/CONTRIBUTING.md).

## License

[MIT](LICENSE). Ableton Live and Max for Live are products of Ableton AG; Max is a product
of Cycling '74. Seed Runner isn't affiliated with either.
