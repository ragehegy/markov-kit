# Roadmap: from proof of concept to a public device

**Goal:** a free Max for Live device anyone can download from GitHub, drop on a
track in front of a Drum Rack, and learn to use from one page of docs. Deeper docs
exist for people who want to automate it, modify it, or work on the engine.

**Status (2026-12-01):** the PoC works in Live 11 Suite. The engine, macros, rolls
and step-weight rules all play, and they survive saving and reopening a Set. The web
prototype and the device produce the same pattern for the same seed (106 tests).
Everything is pushed to `main`.

Phases below are in order. Each phase ends with something shippable.

---

## Phase 1: Release blockers (must be done before anyone downloads it)

- [ ] **Ship a clean default state.** The frozen `max-device/release/Markov Drum.amxd`
      still holds test data (`Hat` state, a 0.50 cell, a Snare rule, status "seed 777").
      A fresh drop would load it.
  - [ ] Add an `init` message to `markov.js` that restores the defaults (5 states,
        default matrix, no rules) and a test for it.
  - [ ] Unfreeze, send `init`, set every `live.*` control to its initial value, refreeze, save.
  - [ ] Check: drop the device into a **new empty Set**. It must show Kick/Snare/Hats/Perc/Rest,
        Seed 1234, Steps 16, no rules.
- [ ] **Version the device.** Show `v0.1.0` in the device (status line or a small comment)
      and in the file name: `Markov Drum v0.1.0.amxd`.
- [ ] **License.** Pick one (MIT is the simplest for code and the device) and add `LICENSE`.
- [ ] **Name check.** Keep "Ableton" and "Max" out of the device name and logo; use them
      only to say what it runs in ("a Max for Live device for Ableton Live").
- [ ] **Release build process** written down in `docs/dev/RELEASING.md` (see Phase 3), so
      every release repeats the steps above.

## Phase 2: Device polish for musicians

- [ ] **Info View text for every control.** Each `live.*` object has Info Title / Info Text
      in the Inspector. Live shows it in the Info View when you hover. This is the cheapest
      in-app help there is.
- [ ] **Clear labels.** Rename Short Names users see in automation lanes
      (`Dice` to `New Seed`, `Norm` to `Normalize`, `R.Vel` to `Roll Vel`).
- [ ] **Hint text in the empty rule box**, for example `e.g. Snare step % 4 == 2 x3`.
- [ ] **Reset button** (sends `init`) so users can get back to a known start.
- [ ] **Colors and spacing** pass: one accent color, section panels, readable at 100% zoom.
- [ ] **Presets:** 3 to 5 `.adv` presets (Four on the floor, Broken beat, Sparse hats,
      Fills), saved from Live.

## Phase 3: Documentation by audience

One landing page routes each reader to the docs written for them.

| Audience | What they want | Docs |
|---|---|---|
| Musicians / producers | Install it, get a groove in 2 minutes, change the feel | Quick start, Controls, Recipes, FAQ |
| Ableton power users | Automate it, map it to Push or a controller, record clips, get the same pattern every time | Live workflows, Rules reference |
| Curious / tech savvy | Understand what a Markov chain is and why the matrix does what it does | Concepts explainer, web simulator |
| Max for Live developers | Open the patch, change it, rebuild it | Patch architecture, building from source (existing guides) |
| JS / TS developers | Work on the engine, add features, keep parity | Engine architecture, testing, contributing, releasing |

### Target structure

```
README.md                      landing page: what it is, GIF, Download button, "start here" per audience
docs/
  README.md                    docs index by audience
  user/
    QUICK_START.md             install, first groove, 5 screenshots          (musicians)
    CONTROLS.md                every control in plain words                  (musicians)
    RECIPES.md                 settings for common grooves                   (musicians)
    RULES.md                   rule syntax with examples                     (power users)
    LIVE_WORKFLOWS.md          automation, Push/MIDI mapping, record to clip (power users)
    FAQ.md                     troubleshooting, requirements                 (everyone)
  concepts/
    MARKOV_BASICS.md           states, matrix, seed, macros, explained with pictures
  max/                         moved from max-device/docs/
    ARCHITECTURE.md, PATCH_GUIDE.md, STEP6_UI_WALKTHROUGH.md,
    LAYOUT_BRIEF.md, PRESENTATION_CHECKLIST.md
  dev/
    CONTRIBUTING.md            setup, tests, code style, PR process
    ENGINE.md                  engine layers, parity rule, where code lives
    RELEASING.md               the release checklist as a repeatable process
  simulator-design.md          (existing, web prototype design)
```

### Checklist

- [ ] Root `README.md` rewritten as a landing page (device first, web simulator second).
- [ ] `docs/README.md` index by audience.
- [ ] `user/QUICK_START.md` with requirements stated up front: **Live 11 or 12 Suite, or
      Standard with the Max for Live add-on.** Live Intro/Lite can't run it.
- [ ] `user/CONTROLS.md`, `user/RECIPES.md`, `user/RULES.md`, `user/LIVE_WORKFLOWS.md`, `user/FAQ.md`.
- [ ] `concepts/MARKOV_BASICS.md` (link the web simulator as a playground).
- [ ] Move `max-device/docs/*` to `docs/max/` and fix links.
- [ ] `dev/CONTRIBUTING.md`, `dev/ENGINE.md`, `dev/RELEASING.md`.
- [ ] Screenshots and one short GIF of the device playing; a 20-second audio or video demo.

## Phase 4: Test before publishing

- [ ] Fresh install on a clean User Library (no loose `.js` files next to it).
- [ ] Live 11 **and** Live 12; macOS **and** Windows (ask a tester for Windows).
- [ ] Two instances in one Set (no shared state between them).
- [ ] Tempo changes, 3/4 and 7/8 time, starting playback mid-song.
- [ ] Stop transport during a roll: no stuck notes.
- [ ] Every control automated from an arrangement lane.
- [ ] CPU check with the device on 4 tracks.
- [ ] Someone who hasn't seen the project follows `QUICK_START.md` alone.

## Phase 5: Publish

- [ ] Tag `v0.1.0`; GitHub Release with the `.amxd`, presets and a short changelog.
- [ ] `CHANGELOG.md`.
- [ ] GitHub repo description, topics (`max-for-live`, `ableton-live`, `markov-chain`,
      `drum-machine`, `generative-music`), social preview image.
- [ ] Optional: list it on maxforlive.com and link back to the repo.

## Phase 6: Project hygiene (can run alongside)

- [ ] GitHub Actions: run both test suites and the build on every push and PR.
- [ ] Issue templates: bug report (Live version, OS, steps) and feature request.
- [ ] Coverage report for the engine and device tests.

## Later (after v0.1.0)

- Import and export patterns between the web simulator and the device (same seed, same groove).
- Accent curve as a new rule type.
- Per-hit velocity and humanize.
- 2nd-order chains.
- Node-graph view of the matrix (jsui).
