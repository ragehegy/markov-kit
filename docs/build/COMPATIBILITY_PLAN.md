# Compatibility and release-testing plan

How Seed Runner gets tested across operating systems, Live versions and Max versions before each
release, and how it keeps up when Ableton or Cycling '74 ship something new.

Status: agreed; owner's decisions in section 9. Built so far (2026-12-06): roll-out steps 1
to 3 (static checks, CI on three OSes, `compat/matrix.json`, the generated
[compatibility table](../user/COMPATIBILITY.md), the compatibility-report form, and the
[golden-pattern test in Live](../dev/LIVE_TEST.md), passing on config D).

## 1. The landscape

### Live and the Max it bundles

Live loads the Max version bundled with it unless the user picks a separately installed Max
in Preferences. Max for Live comes with Live Suite and is a paid add-on for Live Standard;
Intro and Lite can't run it.

| Live | Bundled Max | Notes |
|---|---|---|
| 9.x | Max 7 (installed separately) | Max 9 never supported; Max 8.1+ features missing. |
| 10.0 | Max 8.0.x | First Live with Max bundled. |
| 10.1.2+ | Max 8.1.0 (10.1.13: 8.1.3) | Refuses external Max older than 8.1. |
| 11.0.5+ | Max 8.1.11 | **Seed Runner's build baseline**: the device is saved by Max 8.1.11. |
| 11.1+ | Max 8.2 | Ableton's example of a "newer Max feature" cut-off. |
| 11.3.10+ | Max 8.5.5 | |
| 12.x | Max 9 (12.3.5: 9.0.10) | Max 9 is supported from Live 12 only. |
| 13.x | to confirm | Listed in Ableton's system requirements; check the first 13.x release notes. |

Max 9 keeps the classic `js`/`jsui` objects on the old ES5 engine for compatibility; the new
`v8`/`v8ui` objects are Max 9 only. Seed Runner uses only `js`/`jsui`, so the same file can run
on Max 8.1 through Max 9.

### Operating systems (Ableton's minimums)

| Live | macOS | Windows |
|---|---|---|
| 13 | 14.8.9 Sonoma and later (Apple silicon and Intel) | Windows 11 24H2+; Windows on ARM through Prism emulation |
| 12 | 11.7.10 Big Sur and later | Windows 10 22H2 or 11 22H2+; CPU with AVX2; Windows on ARM through Prism |
| 11 | 10.13 and later on Intel, 11.7.10 and later on Apple silicon (native from 11.1) | Windows 10 1909+, Windows 11 |
| 10 | 10.11.6 to 15 (Intel only; Rosetta on Apple silicon) | Windows 7, 8, 10 |

### What in Seed Runner depends on the version (from an audit of the device file)

| Feature | Why it matters | Risk |
|---|---|---|
| Saved by Max 8.1.11, x64 | Max 8.1+ opens it; Max 7 (Live 9) is unlikely to. | Low for Live 10.1+ |
| `minimum_live_version`, `minimum_max_version` are empty | Ableton asks authors to set them, but Max 8.1.11 (our minimum) doesn't know these fields, so setting them does nothing there. The minimum is stated in the docs and the compatibility table instead. | Documented |
| `jsui` + `mgraphics` drawing (4 views), `js` engine (ES5, `JSON`) | Same engine in Max 8 and 9. | Low |
| `live.thisdevice` + `setwidth` (fold-out panels) | Device width changing on the fly; checked on Max 8.1.11 only. | **Test on Live 10.1 / Max 8.1.0** |
| Colour messages (`textcolor`, `bordercolor`, `slidercolor`) | Present in Max 8.1; Live 11.1+ adds theme colours we don't use. | Low |
| Fonts `Arial` / `Arial Bold` in the drawn views | Present on macOS and Windows, but text widths differ. | **Check clipping on Windows** |
| `transport`, `metro`, `makenote`, `midiout`, `pattr` | Core objects, stable since Max 5. | Low |
| Remote-script test tooling (AbletonMCP) | Python 3 in Live 11+, Python 2.7 in Live 10. | Affects testing, not users |

## 2. Support policy

| Tier | Meaning | Who tests | Configs |
|---|---|---|---|
| **1: Supported** | Fully tested every release; bugs block the release. | Automated + owner | Current Live major and the one before (13, 12), plus Live 11 while it's the baseline. macOS Apple silicon, Windows 11 x64. |
| **2: Works, best effort** | Smoke-tested every release; bugs fixed when practical. | Automated smoke | Live 11.3 on Intel macOS (or Rosetta), Windows 10, Windows on ARM (Prism), an external standalone Max. |
| **3: Community** | Not tested by us; reports welcome. | Users, via the compatibility-report issue | Anything else Ableton supports. |
| **Unsupported** | Won't load, isn't Max for Live capable, or out of scope. | — | **Live 10** (owner's decision), Live 9 and older, Live Intro and Lite, Live Standard without the Max for Live add-on. The device declares Live 11.0 / Max 8.1.11 as its minimum. |

Rules that keep this sustainable:

- **One build for everyone.** The device keeps being saved at the baseline Max (8.1.11 today)
  and uses no feature newer than its declared minimum. A feature from a newer Max only goes in
  behind a run-time check (`max.version`), with a fallback for older versions.
- **Declared minimums.** The build writes `minimum_live_version` and `minimum_max_version`
  into the device, and the docs and the maxforlive.com listing say the same.
- **Rolling window.** When a new Live major is out, it becomes Tier 1 within one release; the
  oldest Tier 1 major drops to Tier 2 with a note in the CHANGELOG. Raising the baseline (say to
  Max 8.5) is a minor-version decision, announced one release ahead.

## 3. The test matrix

Testing every combination isn't possible (4 Live majors x their minors x 2+ OSes x Max choices),
so each release runs a fixed set of **anchor configs**. Together they cover each Live major,
each OS family, each Max engine (8.1, 8.5, 9) and both CPU architectures at least once.

| # | OS | Live | Max | Tier | Depth |
|---|---|---|---|---|---|
| A | macOS latest, Apple silicon | 13 latest | bundled | 1 | Full |
| B | macOS latest, Apple silicon | 12 latest | bundled 9.x | 1 | Full |
| C | Windows 11 x64 (owner's own PC) | 11 and the newest licensed | bundled | 1 | Full |
| D | macOS, Apple silicon (Rosetta) or Intel | 11.0.x | bundled 8.1.11 (baseline) | 1 | Full |
| E | macOS or Windows 10 | 11.3 latest | bundled 8.5.x | 2 | Smoke |
| G | any Tier 1 OS | 12 latest | external standalone Max 9 latest | 2 | Smoke |
| H | Windows 11 on ARM (Prism) | 12 or 13 | bundled | 2 | Smoke |
| I | one Tier 1 config | — | — | 1 | Push 2/3 and MIDI mapping, manual |

**Full** = every test layer below. **Smoke** = layers 0 to 2 only.

## 4. Test layers

| Layer | What | Where it runs | Automated |
|---|---|---|---|
| 0. Static checks | ES5-only syntax in `markov.js` and the jsui files; an allowlist of Max objects, each with the Max version that introduced it (a new object fails the check until it's added with its version); device metadata (baseline `appversion`, minimum versions set); no OS-specific paths. | CI, every push | Yes |
| 1. Engine and build | The 226 existing tests, plus running the build and tests on macOS, Windows and Linux runners (catches line-ending and path problems in the tooling). | CI, every push | Yes |
| 2. In-Live smoke | A small test harness drives Live: new track, load the device, read every parameter and its default, set each to its min and max, play 2 bars at seed 1234, **record the MIDI output and compare it to the notes the Node engine predicts for the same seed**, Reset, delete the track. Writes a JSON report. | Each anchor config | Yes (one command) |
| 3. Visual | Screenshots of the strip and each editor tab, compared with the reference images for that OS; differences flagged for a human look (fonts differ by OS, so the reference is per OS). | Tier 1 configs | Capture automated, review manual |
| 4. Manual checklist | About 15 minutes: page tabs, chance-bar drags, rules editor and pattern clicks, Apply/Auto, save and reopen the Set, undo, two instances, MIDI map, Push. | Tier 1 configs | No |
| 5. Soak | 30 minutes of playback with tempo changes, 4 instances, stop/start during rolls: CPU meter, stuck notes, Max Console errors. | One Tier 1 config per release | Partly |

The **golden-pattern test** in layer 2 is the strongest check: the engine is deterministic, so
any OS, Live or Max difference that changes timing, notes or velocities shows up as a diff
against the Node prediction, with no listening needed.

### The test harness (layer 2)

- A Live **control-surface script** kept in the repo (`tests/live-harness/`), written to run on
  both Python 2.7 (Live 10) and Python 3 (Live 11+). It listens on a local port and runs one
  scripted scenario, using only the Live API: create track, load device, set parameters,
  route MIDI to a recording track, record, read clip notes, clean up.
- A Node runner (`npm run test:live -- --config A`) sends the scenario, collects the report and
  compares notes with `markov.js` run in Node.
- Results go into `compat/results/<version>/<config>.json`.
- Until the harness exists, AbletonMCP covers part of it (load, parameters, playback),
  as done for v0.1.0.

## 5. Machines and licences

| Need | Options | Recommendation |
|---|---|---|
| macOS Apple silicon (A, B, D via Rosetta) | Your Mac (arm64, macOS 26) | Use it; install Live 12/13 next to 11. |
| macOS Intel (D, E, F) | An older Intel Mac; a cloud Mac (MacStadium, AWS EC2 Mac) | An old Intel Mac if available; otherwise Rosetta on your Mac covers most of it. |
| Windows 11 x64 (C) | A mini PC; a cloud Windows VM; a tester's PC | **Owner's own x64 PC** (decided). Uses a second Live authorization. |
| Windows on ARM (H) | Parallels or VMware Fusion on your Mac | Parallels on your Mac (Live 12+ supports Windows on ARM through Prism). |
| Live licences | Your Live 11 Suite; Live 12/13 upgrade; 30-day trials | Check in your Ableton account which versions your licence covers and how many computers it authorizes. Trials work for one-off checks, not for every release. |
| Max | Bundled with Live; standalone Max runs devices without a paid licence | Install standalone Max 9 for config G. |
| Push | Your Push, if any | Manual layer only. |

## 6. Keeping up with new versions

- **Version watcher (CI, weekly).** A scheduled job reads Ableton's Live release-notes pages and
  Cycling '74's Max release list. It compares the versions with `compat/matrix.json` and opens
  a GitHub issue "New Live 13.0.4: run the compatibility smoke" with the checklist. It never
  changes code by itself.
- **Compatibility manifest.** `compat/matrix.json` lists every config, its tier and the last
  version tested with its result. A script turns it into `docs/user/COMPATIBILITY.md` (a table
  users can read) and a README line. A release can't be tagged while a Tier 1 row is failing.
- **Betas.** Join Ableton's beta programme and run the layer 2 smoke on each new major beta, so
  problems show up before users get the release.
- **New major Live or Max.** Smoke within a week of release; if it passes, add it as Tier 1 in
  the next release; if it fails, publish a known-issue note and a patch release.
- **Community reports.** A "Compatibility report" issue template (OS, Live version and edition,
  Max version, works / problems), labelled by environment and fed into the manifest.

## 7. Release flow with testing

1. Feature freeze on `main`; update CHANGELOG.
2. Tag a release candidate (`v0.2.0-rc.1`) and publish it as a GitHub **pre-release**.
3. Run the anchor matrix: automated layers on every config, manual layers on Tier 1. Results
   go into `compat/results/0.2.0-rc.1/`.
4. Fix, then cut `rc.2` if needed. Invite community testers to the pre-release through the
   compatibility-report template.
5. When every Tier 1 row passes and Tier 2 issues are known, tag `v0.2.0`. The release notes
   include the tested-configs table from the manifest.
6. Update the maxforlive.com listing (file, minimum versions, "tested on" line).

Time per release, once built: about 10 minutes of automated smoke per config, about
20 minutes of manual checks per Tier 1 config, and a 30-minute soak. Roughly 2 to 3 hours.

## 8. Roll-out (what to build, in order)

| Step | Content | Size |
|---|---|---|
| 1 | Static checks: ES5 parse check, object allowlist with min versions, device metadata (set the minimum versions in the build); CI on macOS, Windows and Linux. | S, 1 day |
| 2 | `compat/matrix.json`, generated `COMPATIBILITY.md`, compatibility-report issue template, the support policy in the user docs. | S, 1 day |
| 3 | The Live test harness with the golden-pattern test; run it on configs D and B on your Mac. | M, 3 to 5 days |
| 4 | Windows config C (PC or tester) and Parallels config H; Live 13 config A; external Max config G. | M, depends on machines |
| 5 | Version watcher job and the release-candidate flow in RELEASING.md. | S, 1 day |

Decisions for you:

1. **Supported versions.** Should Live 10 be Tier 2 (best effort) or unsupported? (Live 9 stays
   unsupported either way.)
2. **Windows machine.** Will you use a PC, a trusted tester, or a cloud VM?
3. **Licences.** Which Live versions does your account cover?
4. **Scope.** Should all of this land before v0.2.0, or steps 1 and 2 now and the rest alongside
   Clip output?

## 9. Decisions (2026-12-02)

| Question | Owner's answer | Effect |
|---|---|---|
| Live 10 | **Unsupported** | Minimum declared as Live 11.0 / Max 8.1.11; config F dropped; the harness only needs Python 3. |
| Windows | **Own x64 PC** | Config C on that PC; Windows on ARM stays Tier 2 in Parallels. |
| Licences | **Live 11 Suite only** | Configs A and B (Live 13, 12) need a Live upgrade licence; 30-day trials work once per computer, so they can't cover every release. Until then, Tier 1 is Live 11 on macOS and Windows, and Live 12/13 are Tier 3 (community) with "not tested yet" in the docs. |
| When to build it | **After v0.1.1, on a stable 0.1.x, before v0.2.0** (steps 1 to 4); step 5 in v0.2.0 | See [V0_2_0_PLAN.md](V0_2_0_PLAN.md). |
| Live upgrade | **No** | Tier 1 = Live 11 on macOS and Windows; Live 12/13 stay Tier 3. |

## Sources

- Ableton: [Recommended Max versions](https://help.ableton.com/hc/en-us/articles/209772305-Recommended-Max-versions),
  [Max for Live bundled in Live](https://help.ableton.com/hc/en-us/articles/360000036850-Max-for-Live-bundled-in-Live),
  [Supporting older Live versions with your Max for Live device](https://help.ableton.com/hc/en-us/articles/4406321223186-Supporting-older-Live-versions-with-your-Max-for-Live-device),
  [Live Minimum System Requirements](https://help.ableton.com/hc/en-us/articles/115001663530-Live-Minimum-System-Requirements).
- Ableton release notes: [Live 10](https://www.ableton.com/en/release-notes/live-10/) (10.0, 10.1.2, 10.1.13),
  [Live 11](https://www.ableton.com/en/release-notes/live-11/) (11.0.5, 11.3.10),
  [Live 12](https://www.ableton.com/en/release-notes/live-12/) (12.3.5).
- Max 9 JavaScript engines: [Max 9 product page](https://cycling74.com/products/max-9),
  [Sound On Sound review](https://www.soundonsound.com/reviews/cycling-74-max-9),
  [Cycling '74 forum: JS versions](https://cycling74.com/forums/any-plans-to-update-support-for-recent-versions-of-js/replies/1).
