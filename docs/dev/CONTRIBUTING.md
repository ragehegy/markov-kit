# Contributing

Thanks for helping. This page covers setup, the checks every change must pass, and where
things go.

## Setup

```bash
git clone https://github.com/ragehegy/markov-kit.git
cd markov-kit
npm install
npm test
```

Node 20.19+ or 22.12+ (what Vite needs). To work on the device itself you also need Live 11 (Suite, or Standard +
Max for Live) on macOS.

## Commands

| Command | What it does |
|---|---|
| `npm test` | All tests: device + simulator |
| `npm run test:device` / `npm run test:sim` | One side only |
| `npm run build` | Type-checks and builds the simulator |
| `npm run sim` | Opens the web simulator |
| `npm run build:device -- --install` | Rebuilds `device/Seed Runner.amxd` from source and installs it in Live |
| `npm run check:links` | Checks every relative link in the docs |
| `npm run preview:views -- out.html` | Renders the device's drawn views (jsui) from the real engine, no Max needed |

## Before you open a pull request

- [ ] Tests first: a failing test, then the fix or feature.
- [ ] `npm test`, `npm run build` and `npm run check:links` pass.
- [ ] Engine changes keep device/simulator parity ([ENGINE.md](ENGINE.md)).
- [ ] `device/src/markov.js` stays ES5.
- [ ] If the device changed, `npm run build:device` was run and the new `.amxd` is committed.
- [ ] User-facing changes are in the docs ([docs/user/](../user/)) and help text
      ([device/src/ui-text.mjs](../../device/src/ui-text.mjs)).

## CI

Every push to `main` and every pull request runs [.github/workflows/ci.yml](../../.github/workflows/ci.yml)
on GitHub: install, tests, simulator build, doc links, coverage (80% minimum on statements,
branches, functions and lines) and a check that `device/Seed Runner.amxd` matches its source
(if it fails, run `npm run build:device` and commit the device). Ableton Live can't run on
CI, so checks inside Live stay manual (see [RELEASING.md](RELEASING.md)).

## Where things go

| You're changing... | Edit |
|---|---|
| How patterns are generated | `simulator/src/engine/` and `device/src/markov.js` (both) |
| Device behavior only (MIDI, clock, UI glue) | `device/src/markov.js` |
| Help text or control names | `device/src/ui-text.mjs`, then `npm run build:device` |
| Objects or cords in the Max patch | In Max, see [RELEASING.md](RELEASING.md) §3 |
| The web simulator UI | `simulator/src/ui/` |
| Docs for musicians | `docs/user/` |

## Style

- Immutable data: return new objects, never modify inputs.
- Small files and functions; clear names.
- Plain, concrete language in docs and help text. Say what the control does to the sound.

## Commits

[Conventional commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`,
`refactor:`, `test:`, `chore:`.

## Reporting bugs

Open an issue with your Live version, macOS version, what you did, what you expected and
what happened. A Live Set that shows the problem helps most.
