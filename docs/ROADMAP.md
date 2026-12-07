# Roadmap: from proof of concept to a public device

**Goal:** a free Max for Live device anyone can download from GitHub, drop on a
track in front of a Drum Rack, and learn to use from one page of docs. Deeper docs
exist for people who want to automate it, modify it, or work on the engine.

**Status (2026-12-01):** the PoC works in Live 11 Suite. The engine, macros, rolls
and step-weight rules all play, and they survive saving and reopening a Set. The web
prototype and the device produce the same pattern for the same seed (106 tests).
Everything is pushed to `main`.

## Decisions (2026-12-01)

| Topic | Decision |
|---|---|
| Name | **Seed Runner** (renamed from Markov Kit on 2026-12-07, ships with the next release; device file `Seed Runner.amxd`; repo `markov-kit` until it's renamed) |
| License | **MIT** |
| Supported for v0.1.0 | **Live 11 Suite (or Standard + Max for Live), macOS only.** Live 12 and Windows come later. |
| v0.1.0 scope | All phases 1 to 6, including polish and project hygiene |
| Publishing | **GitHub Releases** for the PoC. **maxforlive.com** is the next target and a **blocker** for the public launch: prompt the owner to create the listing when Phase 5 is reached (it needs their account). |
| Repo focus | The device and its docs come first; the web simulator is a secondary tool |
| Demo media | Open: screenshots and a GIF can be made by Claude; audio or video needs the owner |

Phases below are in order. Each phase ends with something shippable.

---

## Repository structure (recommended)

The repo opens on the device: a musician who lands on GitHub sees the download and a
"start here" link first. Code people find everything one level down.

```
markov-kit/
├── README.md               landing page: what it is, GIF, Download, "start here" per audience
├── LICENSE                 MIT
├── CHANGELOG.md
│
├── device/                 THE PRODUCT: the Max for Live device
│   ├── Seed Runner.amxd     latest frozen build (also attached to each GitHub Release)
│   ├── presets/            .adv presets (Four on the floor, Broken beat, ...)
│   ├── src/
│   │   └── markov.js       engine + device glue (ES5, the file the [js] object loads)
│   ├── tools/              one-shot patch scripts, not part of the device
│   │   ├── markov_ui_builder.js
│   │   └── markov_layout.js
│   └── test/               Node tests: parity with the simulator engine, layout script
│
├── docs/
│   ├── README.md           docs index: pick your path
│   ├── user/               musicians, producers, power users
│   │   ├── QUICK_START.md
│   │   ├── CONTROLS.md
│   │   ├── RECIPES.md
│   │   ├── RULES.md
│   │   ├── LIVE_WORKFLOWS.md
│   │   └── FAQ.md
│   ├── concepts/
│   │   └── MARKOV_BASICS.md
│   ├── build/              Max for Live developers (today's max-device/docs)
│   │   ├── ARCHITECTURE.md
│   │   ├── PATCH_GUIDE.md
│   │   ├── UI_WALKTHROUGH.md        (was STEP6_UI_WALKTHROUGH.md)
│   │   ├── LAYOUT.md                (was LAYOUT_BRIEF.md)
│   │   └── PRESENTATION_CHECKLIST.md
│   ├── dev/                code contributors
│   │   ├── CONTRIBUTING.md
│   │   ├── ENGINE.md
│   │   ├── SIMULATOR.md             (was docs/simulator-design.md)
│   │   └── RELEASING.md
│   ├── ROADMAP.md
│   └── assets/             screenshots, GIFs, diagrams used by the docs
│
├── simulator/              SECONDARY: the web prototype (design playground, engine reference)
│   ├── index.html
│   ├── src/                engine/, ui/, store.ts, main.ts (unchanged inside)
│   └── vite.config.ts
│
├── package.json            dev tooling only: vitest, vite, typescript (scripts for both parts)
├── tsconfig.json
└── .github/
    ├── workflows/test.yml  build + both test suites on push and PR
    └── ISSUE_TEMPLATE/     bug report, feature request
```

Why this shape:

* **`device/` is the first folder** and holds only what ships, plus its source and tests.
  The helper scripts move to `tools/` so nobody mistakes them for part of the device.
* **Docs are split by reader, not by component.** `user/` never mentions code; `build/` and
  `dev/` never explain what a kick drum is.
* **`simulator/` is clearly secondary** but still one command away (`npm run sim`). Its
  engine stays the reference the device tests compare against.
* **One `package.json` at the root** keeps a single `npm install` and `npm test` for
  everything, so contributors don't juggle two projects.
* **Committed `.amxd` plus Releases:** the file in `device/` is always the latest build;
  Releases keep every version with its changelog.

What the move touches (all mechanical, tests catch mistakes):

- [x] `git mv` folders; the device file is `device/Seed Runner.amxd`.
- [x] Device tests import the engine from `simulator/src/engine` instead of `src/engine`.
- [x] `vite.config.ts` and `vitest` configs point at the new roots; `npm test` runs both suites.
- [x] Fix every relative link in the docs (`npm run check:links`; CI will run it in Phase 6).
- [x] The device itself doesn't change: the frozen `.amxd` embeds `markov.js`, so users
      only need the `.amxd`.

---

## UI redesign (before Phase 4)

- [x] Owner approves [build/UI_REDESIGN.md](build/UI_REDESIGN.md).
- [x] Build it (layout data, `page` switching in markov.js, Page tab, name labels), update docs.
      Built without Max; Live loads it (checked via AbletonMCP).
- [x] Owner checks the new layout in Live ([MANUAL_STEPS.md](MANUAL_STEPS.md)): looks good.

- [x] Design session (owner, separate chat) from [design/DESIGN_BRIEF.md](design/DESIGN_BRIEF.md):
      handoff "UI v2, clip editor first" received 2026-12-01.
- [ ] Build UI v2 per [build/UI_V2_PLAN.md](build/UI_V2_PLAN.md): milestones 1-5 for v0.1.0
      (Play output, visual rules only); Clip output (milestone 6) moves to v0.2.0.

Owner's manual steps for every phase: [MANUAL_STEPS.md](MANUAL_STEPS.md).

---

## Phase 1: Release blockers (must be done before anyone downloads it)

- [x] **Ship a clean default state.** The frozen `device/Seed Runner.amxd`
      still holds test data (`Hat` state, a 0.50 cell, a Snare rule, status "seed 777").
      A fresh drop would load it.
  - [x] Add an `init` message to `markov.js` that restores the defaults (5 states,
        default matrix, no rules) and a test for it. Wired to a new **Reset** button.
  - [x] Unfreeze, send `init`, set every `live.*` control to its initial value, refreeze, save.
  - [x] Check: drop the device onto a **new track**. It must show Kick/Snare/Hats/Perc/Rest,
        Seed 1234, Steps 16, no rules.
- [x] **Version the device.** `v0.1.0` shows in the status line. The release asset is named
      `Seed Runner v0.1.0.amxd` (repo file stays `device/Seed Runner.amxd`).
- [x] **License:** add MIT `LICENSE`.
- [x] **Rename to Seed Runner** everywhere (device file, device title, docs). Keep "Ableton"
      and "Max" out of the name; use them only to say what it runs in.
- [x] **Restructure the repo** (see "Repository structure" below) before writing new docs,
      so links are written once.
- [x] **Release build process** written down in `docs/dev/RELEASING.md` (see Phase 3), so
      every release repeats the steps above.

## Phase 2: Device polish for musicians

- [x] **Info View text for every control.** Each `live.*` object has Info Title / Info Text
      in the Inspector. Live shows it in the Info View when you hover. This is the cheapest
      in-app help there is.
- [x] **Clear labels.** Rename Short Names users see in automation lanes
      (`Dice` to `New Seed`, `Norm` to `Normalize`, `R.Vel` to `Roll Vel`).
- [x] **Hint text under the rule box**: `e.g. Snare step % 4 == 2 x3 then Return`.
- [x] **Reset button** (sends `init`) so users can get back to a known start. (Done in Phase 1.)
- [x] **Colors and spacing:** keep Live's theme colors (the device follows the user's Live
      theme); section panels and spacing done in Phase 1.
- [ ] **Presets:** 3 to 5 `.adv` presets (Four on the floor, Broken beat, Sparse hats,
      Fills). Plan: the owner saves **one** preset from Live as a template (one click on the
      device's Save button); the build script then generates the rest from recipes, so no
      screen control is needed. Do this after the recipes in Phase 3 are written.
- [x] **Build without Max:** `npm run build:device` edits the frozen `.amxd` directly
      (embeds `markov.js`, applies all UI text, resets the factory state). See
      [dev/RELEASING.md](dev/RELEASING.md).

## Phase 3: Documentation by audience

One landing page routes each reader to the docs written for them.

| Audience | What they want | Docs |
|---|---|---|
| Musicians / producers | Install it, get a groove in 2 minutes, change the feel | Quick start, Controls, Recipes, FAQ |
| Ableton power users | Automate it, map it to Push or a controller, record clips, get the same pattern every time | Live workflows, Rules reference |
| Curious / tech savvy | Understand what a Markov chain is and why the matrix does what it does | Concepts explainer, web simulator |
| Max for Live developers | Open the patch, change it, rebuild it | Patch architecture, building from source (existing guides) |
| JS / TS developers | Work on the engine, add features, keep parity | Engine architecture, testing, contributing, releasing |

Where each doc lives: see **Repository structure** below.

### Checklist

- [x] Root `README.md` rewritten as a landing page (device first, web simulator second).
- [x] `docs/README.md` index by audience.
- [x] `user/QUICK_START.md` with requirements stated up front: **Live 11 Suite, or Live 11
      Standard with the Max for Live add-on, on macOS.** Live Intro/Lite can't run it.
- [x] `user/CONTROLS.md`, `user/RECIPES.md`, `user/RULES.md`, `user/LIVE_WORKFLOWS.md`, `user/FAQ.md`.
      Recipe example patterns are generated by the real engine (seed 1234).
- [x] `concepts/MARKOV_BASICS.md` (link the web simulator as a playground).
- [x] `dev/CONTRIBUTING.md`, `dev/ENGINE.md`, `dev/RELEASING.md`.
- [ ] Screenshots and one short GIF of the device playing. Audio/video demo: skipped for
      v0.1.0, owner records it in a later phase.
      Deferred to the demo-media pass (owner's call). Spots are marked in the docs with
      `<!-- screenshot: ... -->` / `<!-- hero image ... -->` comments: `grep -rn "screenshot:\|hero image" docs README.md`.

## Phase 4: Test before publishing

- [x] Fresh install: loaded from the browser into a new Set, every parameter at its factory
      value (AbletonMCP, 2026-12-01). Frozen device carries its own `markov.js`.
- [x] Live 11 on macOS (supported target): all checks above ran there. Live 12 and Windows are out of scope for v0.1.0;
      the docs say so.
- [x] Two instances in one Set: changing one leaves the other at its defaults (Live, via MCP);
      the patch has no send/receive/value objects (test).
- [x] Tempo changes (60 and 174 BPM while playing, in Live), 3/4, 6/8 and 7/8 time and mid-song
      start (clock tests in `device/test/timing.test.ts`).
- [x] Stop transport during a roll: no stuck notes. Device side tested (every note and roll hit
      has a finite length inside its step); owner confirmed in Live (2026-12-01).
- [x] Every control accepts its full range as a Live parameter (min/max set and read back via
      MCP while playing); Reset sent through the parameter restores all defaults.
- [x] CPU check with the device on 4 tracks (owner: OK, 2026-12-01; code side: 8 drums x 512 steps x 32 rules
      builds in under 50 ms, and nothing runs between steps except one table lookup).
- [ ] Someone who hasn't seen the project follows `QUICK_START.md` alone (**owner**, in progress
      2026-12-01).

## Phase 5: Publish

- [x] Tag `v0.1.0`; GitHub Release with the device zipped (`Seed Runner.amxd` inside; GitHub turns spaces in asset names into dots) and a short changelog (2026-12-01). Presets come later.
- [x] `CHANGELOG.md` (draft, updated for UI v2 on 2026-12-01). Release text, repo settings
      and the maxforlive.com listing are drafted in [release/RELEASE_v0.1.0.md](release/RELEASE_v0.1.0.md).
- [x] GitHub repo description and topics (set 2026-12-01). Social preview image uploaded
      (2026-12-01).
- [x] Repository public (owner, 2026-12-01); `main` protected by a ruleset.
- [x] **BLOCKER for public launch: maxforlive.com listing.** Created and device uploaded by the
      owner (2026-12-01) and updated to v0.1.0 with the new file, images, description and guide.

## Phase 6: Project hygiene (can run alongside)

- [x] GitHub Actions ([ci.yml](../.github/workflows/ci.yml)): tests, simulator build, doc links,
      coverage floor (80%) and "device matches source" on every push to `main` and every PR.
- [x] Issue templates: bug report (Live version, OS, steps) and feature request.
- [x] Coverage report: `npm run coverage` (85% statements, 81% branches; markov.js runs in a VM
      so it's covered by behavior tests, not measured).

## Later (after v0.1.0)

- Release order (agreed 2026-12-02): **v0.1.1** fresh-eyes fixes → **stable 0.1.x** with the
  testing setup and Windows tested → **v0.2.0** Clip output (always its own clip), Push banks,
  theme colours, rolls in %, version watcher, drum notes auto-mapped from the Drum Rack. See [build/V0_2_0_PLAN.md](build/V0_2_0_PLAN.md)
  and [build/COMPATIBILITY_PLAN.md](build/COMPATIBILITY_PLAN.md).
- Live 12 / 13: not tested (no upgrade licence); community reports welcome. Live 10: unsupported.

- **States that drive parameters** (owner's idea, parked until v0.2.0 is stable): a state
  can map to any Live parameter, like the LFO's Map, switching it on/off with a hold time.
  Stays a MIDI effect unless research says otherwise. See
  [build/IDEA_STATE_MAPPING.md](build/IDEA_STATE_MAPPING.md).
- Import and export patterns between the web simulator and the device (same seed, same groove).
- Accent curve as a new rule type.
- Per-hit velocity and humanize.
- 2nd-order chains.
- Node-graph view of the matrix (jsui).
