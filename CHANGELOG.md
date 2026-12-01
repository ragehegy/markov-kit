# Changelog

All notable changes to Markov Kit. Format: [Keep a Changelog](https://keepachangelog.com),
versions: [Semantic Versioning](https://semver.org).

## [Unreleased]

Planned for v0.1.0, waiting on the UI design session (see [docs/ROADMAP.md](docs/ROADMAP.md)).

## [0.1.0] - unreleased (draft)

First public release. Tested on Ableton Live 11 (Suite, or Standard with Max for Live) on macOS.

### Added

- Markov-chain drum pattern generator as a Max for Live MIDI effect: place it before a Drum
  Rack, press play.
- Up to 8 drums with name, MIDI note and a rest flag; an editable chance table for which drum
  follows which.
- Seeds: the same seed and settings always give the same pattern; Lock pattern on/off for a
  fixed groove or a new one every loop.
- Feel controls: Busy (more or less silence), Repeats (drums repeating), Length, Velocity.
- Rolls: per-drum chance of quick extra hits, with count, position and volume.
- Step-weight rules: make a drum more or less likely on chosen steps (typed, for example
  `Kick step % 4 == 0 x16`).
- Locked to Live's tempo and song position; incoming MIDI passes through.
- Every main control is a Live parameter: automation, Push and MIDI mapping.
- Info View help text on every control; Reset to factory state.
- Documentation for musicians, Live power users, curious readers and developers.
- Web simulator sharing the same engine.
