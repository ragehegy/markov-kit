# Markov Kit

A free Max for Live device that writes drum patterns with a Markov chain. Put it in
front of a Drum Rack, press play, and it plays a groove that follows your rules: how
likely each drum is to follow another, how busy the pattern is, where the accents fall.
Same seed, same groove, every time.

**Status:** working proof of concept, heading to v0.1.0. Tested on **Live 11 (Suite, or
Standard with Max for Live) on macOS**. See the [roadmap](docs/ROADMAP.md).

## Get it

Download [device/Markov Kit.amxd](device/Markov%20Kit.amxd) and drag it onto a MIDI track,
before a Drum Rack. Press play.

## Start here

| You are... | Read |
|---|---|
| A musician or producer | [Device README](device/README.md) (quick start and user guides are coming in v0.1.0) |
| Curious how it works | [Architecture](docs/build/ARCHITECTURE.md) |
| Building or changing the Max patch | [Patch guide](docs/build/PATCH_GUIDE.md), [UI walkthrough](docs/build/UI_WALKTHROUGH.md) |
| Working on the engine or the simulator | [Simulator design](docs/dev/SIMULATOR.md) |

## What's in this repo

| Folder | What it is |
|---|---|
| [device/](device/) | The Max for Live device: the `.amxd`, its source (`src/markov.js`), patch tools and tests |
| [docs/](docs/) | Documentation, split by reader: `user/`, `concepts/`, `build/`, `dev/` |
| [simulator/](simulator/) | A web app for designing patterns in the browser. Same engine, same seeds |

## For developers

```bash
npm install
npm test             # all tests: device + simulator
npm run sim          # open the web simulator
npm run check:links  # check relative links in the docs
```

## License

MIT
