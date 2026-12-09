# Release plan: v0.1.x, then v0.2.0

Status: agreed with the owner (2026-12-02). Order: **v0.1.1** (fresh-eyes fixes) → a **stable
0.1.x with the testing setup** → **v0.2.0** (Clip output and the could-haves).

## Owner's decisions (2026-12-02)

| Question | Answer |
|---|---|
| Fresh-eyes fixes | Ship first as **v0.1.1**. |
| Could-have items | **All in v0.2.0**: Push banks, theme colours, roll sliders in %, version watcher + release-candidate flow. |
| Where Clip output writes | **Overwrite the selected clip, drum pitches only** (2026-12-05; replaces the earlier "own clip + Keep" idea). See "Clip output design" below. |
| When it writes | **Only on a Write button**, never on New / Apply. |
| Clip length | Longer clip: write only the pattern's length. Shorter clip: lengthen the clip to fit the pattern. |
| Play \| Clip switch | **Kept.** In Clip mode the device stays silent so hits aren't doubled. |
| Live 12 / 13 | **No upgrade.** They stay "not tested yet" (community reports welcome). Tier 1 is Live 11 on macOS and Windows. |
| Testing setup | Built **after v0.1.1, on a stable 0.1.x, before v0.2.0 work starts.** |

## Stage 1: v0.1.1 (fresh-eyes fixes) — released 2026-12-06 with finding 1; tester 2's findings go into a later 0.1.x

- Waits for the fresh-eyes results ([release/FRESH_EYES_TEST.md](../release/FRESH_EYES_TEST.md)).
- Docs and small device fixes only; no new features.
- Findings so far:
  1. (Windows 11, Live 12 **Standard** without the Max for Live add-on) The device won't load:
     expected, because Standard runs only Ableton's built-in Max for Live devices. Fix: make the
     requirement impossible to miss (bold line at the top of the README, Quick Start and the
     maxforlive.com text; a new FAQ entry linking Ableton's article; mention the free Live
     Suite trial). This ended the first tester's run (2026-12-05).
- Next: a second tester on Windows 11 + Live 12 **Suite** (or Standard with the add-on), which
  also gives the first Live 12 + Windows data point.
- Released the v0.1.0 way (manual checks + AbletonMCP load check), since the testing setup
  doesn't exist yet.

## Stage 2: stable 0.1.x with the testing setup

Steps from [COMPATIBILITY_PLAN.md](COMPATIBILITY_PLAN.md), applied to the 0.1 device:

| Step | Content |
|---|---|
| 1 ✅ 2026-12-06 | Static checks: ES5-only syntax (`compat-es5.test.ts`), Max object allowlist (`compat/max-objects.json`), the device saved by Max 8.1.11, no machine paths (`compat.test.ts`); CI on Ubuntu, macOS and Windows; LF line endings (`.gitattributes`). The device's own "minimum version" fields stay empty: Max 8.1.11 doesn't know them (they arrived later), so the minimum is declared in the docs and the compatibility table instead. |
| 2 ✅ 2026-12-06 | `compat/matrix.json` → `docs/user/COMPATIBILITY.md` (`npm run compat:docs`, checked in CI), the "Compatibility report" issue form. |
| 3 ✅ 2026-12-06 | The in-Live test harness with the golden-pattern test ([dev/LIVE_TEST.md](../dev/LIVE_TEST.md)); passes on config D. It found a real bug (hits of the same drum touching), fixed for 0.1.2. In 0.1.x the device only plays, so the harness records its MIDI on a second track and compares the notes with the Node engine. In v0.2.0 it also reads the clips the device writes. |
| 4 | Windows 11 pass on the owner's PC with the harness and the manual checklist; font or layout fixes if needed. 2026-12-06: fresh-eyes test passed on Live 12.4.16 Suite, Windows 11 on ARM (Parallels); the harness run on Windows (config C, Live 11) is still to do. |

**v0.1.2 released 2026-12-06** (owner's call: don't wait for Windows): the roll fix found by
the Live test, steps 1 to 3, tested on macOS (config D). Open from the Live test: 1 of about 18
rolls runs missed one roll hit; the runner now keeps raw notes of failing runs (`--repeat`)
to find the cause. **v0.1.3** adds step 4 (Windows on the owner's PC) and becomes the stable
base v0.2.0 builds on.

## Owner's device fixes (2026-12-06): proposed releases

Raised by the owner after the Windows / Live 12 test. Releases agreed with the owner
(2026-12-06): the v0.1.3 fixes ship **before** v0.2.0 work starts, so v0.2.0 builds on a base
where same settings always give the same pattern; the v0.2.0 items join the v0.2.0 design
brief and are built with the rest of v0.2.0.

| Fix | What's wrong now | Proposed fix | Release | Size / risk |
|---|---|---|---|---|
| **Drums count vs drum list** | A preset or Set can save **Drums** (Long Name `States`) one lower than the drums in its saved list (seen: "DnB groove", Drums 4, five drums incl. Rest). On load, `numstates()` and the `pattr` restore run in whichever order Max restores them; if Drums comes last, the last drum (here Rest) is dropped and the pattern changes. | The saved drum list wins: after a `pattr` restore, set the Drums control to the list's length without output (`set`), and ignore a `numstates` value that only echoes the restore. Find out how the two got out of step (likely the Drums control saved before a drum was added by the list). Test: restore in both orders gives the same drums. Re-save the DnB groove preset. | **v0.1.3** (bug: same settings can give a different pattern) | S to M; the root cause needs a look in Live |
| **Seed box colour** | The Seed number box's background doesn't match Live's own text/number fields. | Use the colours Live uses for its fields (stock `live.numbox` look, or the theme's field colour) instead of the current one; check light and dark themes. | **v0.1.3** if it's a fixed colour swap; the theme-following part goes with **Theme colours** in v0.2.0 | S |
| **Rules: Every / from as typed numbers** | On the Rules tab, Every and from are drawn numbers you can only drag; you can't click and type a value. | Overlay two `live.numbox` (or `textedit`) objects on the drawn view, shown only in Every mode, wired to the same `every`/`from` messages as the drag; keep the drag. | **v0.2.0** (part of the design handoff, needs layout work) | M |
| **Remove any drum, not just the last** | The Drums box only adds or removes at the end of the list; there's no way to remove a drum from the middle. | A remove (×) button per drum row on the Drums tab. The engine already removes any row and column (`removeStateFromMatrix(m, k)`); also shift the roll chances and the Start drum, delete everything tied to that drum (owner, 2026-12-06): its rules, its roll chance, and anything else that names it; keep exactly one Rest, then set the Drums box with `set`. Undo isn't free in Max, so ask or make it easy to re-add. | **v0.2.0** (new control, needs design) | S to M |
| **Copy / paste for the Chance table** | No way to copy chances between rows, drums or devices. | Copy and Paste buttons on the Chance tab that copy the **whole table** (owner, 2026-12-06), between Seed Runner devices in the same Live (shared through a Max global, not the system clipboard). If the two devices have a different number of drums, Paste is refused with a short message (owner agreed, 2026-12-06). | **v0.2.0** (new feature, needs design) | M |

## Stage 3: v0.2.0

| Item | What the user gets | Size / risk |
|---|---|---|
| **Clip output** | A **Clip** toggle (off = Play) and a **Write** button: the pattern goes into the selected clip on the device's track, replacing only the drum-pitch notes (details below). | L. A 1 to 2 day **spike** first, on Live 11.0.12 / Max 8.1.11 from the device's JavaScript: create a clip, read its notes, remove only some pitches, add notes, change loop length, and check that one Write is one undo step (`create_clip`, `get_notes_extended`, `remove_notes_by_id`, `add_new_notes`, `loop_end`). Go / no-go. |
| **Auto-map drum notes** (owner, 2026-12-07) | When the device loads, and when the Drum Rack on the same track changes its pads or kit, each drum's note is set from the Rack's pad names (details below). Manual note edits still work. | M. Spike: from the device's JavaScript on Live 11.0.12 / Max 8.1.11, find the first Drum Rack after the device (`can_have_drum_pads`), read `drum_pads` `note` and `name`, and observe pad/chain changes without polling. |
| **Drums tab renamed to Map** (owner, 2026-12-07) | The tab that lists the drums is called **Map**, a word Live users know from macros and modulators. It still fits when rows play synth notes or drive effect settings later. Drum names (Kick, Snare…) and Rest stay as they are. | S: tab label, Info View text, docs and screenshots. Goes to the design session with the other v0.2.0 UI changes. |
| Push banks | Two banks on Push: Main and Rolls. | S; needs `live.banks` checked in Max 8.1, else parameter order. |
| Theme colours | The device follows Live's light/dark theme. | S to M; needs `live.colors` checked in Max 8.1, else a two-palette fallback. |
| Roll sliders in % | Rolls read 0 to 100 %. | S |
| Version watcher + release candidates | Weekly check for new Live/Max versions; `v0.2.0-rc.N` pre-releases. | S (testing step 5) |

Design first: [design/DESIGN_BRIEF_V0_2_0.md](../design/DESIGN_BRIEF_V0_2_0.md) goes to a separate design session;
its concept is adapted before building. Order inside v0.2.0: design concept → spike → Clip output (with harness checks for clip notes) → could-haves →
`rc.1` as a GitHub pre-release → test matrix (Live 11, macOS and Windows) → `v0.2.0` →
maxforlive.com update.

## Clip output design (agreed 2026-12-05)

**Modes.** Play (default) = the device plays the pattern live, as in v0.1. Clip = the device
is silent and the **Write** button is active; the clip plays the notes.

**Flow.**
1. Shape the groove as usual (New, knobs, rules, rolls, Apply). Nothing is written.
2. Select a clip slot on the device's track (a clip or an empty slot).
3. Press **Write**.
   - Existing clip: notes on the drum pitches (the notes set on the Drums tab; Rest has none)
     are removed **within the pattern's length** from the clip start, and the pattern is
     written there with rolls and velocities. Other pitches, the clip name and colour stay.
     If the clip is **shorter** than the pattern, its length and loop end are extended to fit.
     If it's **longer**, only the first pattern-length is written; the rest is untouched.
   - Empty slot: a new clip of Steps x Rate, named after the seed ("Runner 1234").
4. Launch and edit the clip in Live as usual. Write again any time to replace the drum
   notes; Cmd-Z undoes a Write. Another variation = select an empty slot and Write.

**Edge cases.**

| Case | Behaviour |
|---|---|
| Nothing selected | Write uses the first empty slot on the device's track and selects the new clip. |
| Clip selected on another track | Nothing is written; a hint says "Select a clip on this track". |
| Lock off | Write takes the pattern showing at that moment. |
| Arrangement View | Not in v0.2.0 (Session clips only; drag them to the Arrangement). |

**To confirm in the spike:** that one Write is a single undo step, that the device can see
the selected slot (`highlighted_clip_slot`), and that extending a clip doesn't move its
start or warp settings.

## Spike results (2026-12-07, Live 11.0.12 / Max 8.1.11, macOS)

Run from the device's own JavaScript (`tests/spike/spike-v020.js`, built into a throwaway
copy of the device by `scripts/spike-device.mjs`, loaded by the Live test harness).

**Clip output: go.**

| Question | Answer |
|---|---|
| Create a clip in an empty slot | `create_clip 4` works. |
| Add notes | `add_new_notes` takes a plain JS object `{notes: [...]}`; no dict object needed. |
| Read notes | `get_notes_extended` returns a JSON string with `note_id`s; parse it. |
| Replace only some pitches | `remove_notes_by_id` with the ids of the drum pitches; the other pitch (60) stayed. |
| Lengthen a clip | Setting `loop_end` and `end_marker` to 8 gave length 8; `start_marker` and `loop_start` stayed 0. |
| Name the clip | `name` = "Runner 1234" works. |
| See the selected slot | `live_set view highlighted_clip_slot` gives the slot path. |
| Undo | Live has no `begin_undo_step` in 11.0.12. One Undo took back **everything the device changed since the last user action** (here: creating the clip and the Write together). In real use the Write press is a user action, so one Write is one undo step; the in-Live check with a real button press goes in the v0.2.0 test list. |
| Speed | Setup 50 ms, Write 17 ms (3 notes). |

**Auto-map drum notes: go.** Run with `node scripts/spike-device.mjs drums` (harness v2 loads
the first factory kit, here the 505 Core Kit, after the device and empties pad C1 halfway).

| Question | Answer |
|---|---|
| Find the Drum Rack | Walk the device's own track: `devices N` with `can_have_drum_pads` = 1. |
| Read pads | 128 `drum_pads`; a pad with `chains` is filled; `note` and `name` give e.g. 36 "Bassdrum". All 128 read in **71 ms**, so do it once on load and on a change, never per step. |
| Notice a change | An observer on the Rack's `chains` fired when a pad was emptied (also each pad's `chains` and `name`: an emptied pad's name becomes its note name, "C1"). Observers fire twice when set up (id, then the value); skip those. No polling needed. A whole new kit replaces the Rack device, so also observe the track's `devices`. |
| Real pad names | "Bassdrum", "Snaredrum", "Handclap", "Closed Hi Hat", "Rimshot", "Conga Lo", "Tom Lo", "Ride". The matching now handles words joined together ("Snaredrum", "Handclap"), keeps BD/SD/HH/CP as whole words only, and Perc also matches Rim, Conga, Bongo, Shaker, Cowbell, Tambourine and Timbale. All eight default notes map on the 505 kit (test in `auto-map.test.ts`). |

**Theme colours (`live.colors`):** not checked yet; it's a Max object, so it needs a patch
change, not only JavaScript.

## Clip output: built (2026-12-07)

- **Controls:** `Clip` (live.text toggle, automatable, default off) and `Write` (live.text
  button, automatable so Push can press it) at the bottom of the Generate column, wired
  `prepend clipmode` / `prepend write` into `markov.js`. The Generate column follows the
  handoff's rects, except the Seed box stays 52 px wide (44 px doesn't fit 8 digits; its label
  shrinks to 20 px instead).
- **Engine:** `clipNotes(dev)` turns the pattern showing into clip notes (rolls as extra notes
  inside their step, each note ending where the step's next hit starts). In Clip mode the device
  sends no notes.
- **Write:** to the selected slot if it's on this track, else the first empty slot here; a slot
  on another track shows "Select a clip on this track". An empty slot gets a new clip named
  "Runner <seed>"; an existing clip loses only its notes on the pitches the device plays,
  inside the pattern length from the clip start, and is lengthened if shorter.
- **Look:** Write is dim while Clip is off, accent text and outline while the clip lags the
  pattern showing, plain when it matches; the pattern view gets a 1 px accent frame while it
  lags. The message line (68 x 20, above Write) shows "Nothing written yet" (dim), the last
  Write's outcome until anything changes, or the accent hint; hidden while Clip is off; not
  stored with the Set.
- **Tests:** `clip-notes.test.ts`, `clip-write.test.ts` (fake Live with clip slots),
  `pattern-view.test.ts` (frame). Still to check in Live: one Write = one undo step with a real
  button press, and the layout of the new controls.
- **After review (2026-12-08):** a new clip is selected in Live (`live_set view`
  `highlighted_clip_slot` set by id; checked in the spike). Changing Rate puts the clip behind.
  The device remembers, per clip, the pitches its last Write put there and clears those too,
  so a drum whose note changed (by hand or by auto-map) leaves no old notes; this memory is
  not saved with the Set. The clip is lengthened when the part after its start marker or its
  loop is shorter than the pattern. If Live makes no clip, the line says "Write failed". Write
  runs a moment after the press (a Task), because a press from automation or Push arrives as
  a Live notification. Kept as designed: with Lock off in Clip mode the pattern still changes
  every cycle, and Write takes the one showing; a highlighted slot on another track shows the
  hint rather than writing elsewhere.
- **Re-review (2026-12-08):** a shorter pattern (fewer steps, faster Rate) leaves no old tail:
  notes the last Write put in a clip are cleared over that Write's length too, and a clip the
  device made shrinks to the pattern (loop end first, then end marker; checked in the spike).
  In someone else's clip only the device's old notes go; the clip keeps its length. Write's
  Task is kept in a module variable (Max may drop an unreferenced Task). Known limits, kept
  for now: "matches" is tracked for the device, not per clip (Write to clip A, select clip B,
  and B looks up to date); with Lock off in Clip mode the pattern still changes every cycle
  (pausing it is a design question for the owner); the device's memory of its notes is lost
  when the Set reopens.
- **Owner's Clip/Write fixes (2026-12-08):** these limits are fixed. The device remembers,
  per clip slot on its track, the notes the last Write put there (pitch and time), the
  pattern's length and a hash of it, and whether it made the clip; this is saved with the Set
  (after the "notes mapped" flag; the 8 most recent slots). Write's "up to date" look follows
  the clip Write would go to now: Live can't observe `highlighted_clip_slot`, so the device
  watches `selected_scene` and `selected_track` (choosing a slot changes them; spike). Before
  writing, it removes the drums' notes inside the new pattern (as designed) and exactly the
  notes its last Write put there, so notes added by hand at an old pitch stay. It shortens
  only a clip it made that still has the name it gave. It finds its track through any racks
  (`canonical_parent` until the type is `Track`), so Write works inside a rack. With Lock off,
  the pattern no longer changes every cycle while Clip is on (the device is silent there):
  Write takes the pattern showing, and New makes another. The Clip hover text could say so;
  that wording goes to the design session.
- **Fourth review (2026-12-08):** a memory now knows its clip by the clip's id this session
  and, after a Set or preset loads (ids change), by its content: the clip still reaches past
  the pattern and at least half of the notes written are where they were. A rename keeps the
  memory; an Undo of the Write, another clip in the slot or memory from another Set doesn't
  match. A clip moved by a new scene keeps its memory. Notes are kept at their time in the
  clip with the start marker used, so moving the start marker after a Write still clears the
  old notes. Only a clip the device made, with its loop and end as the device left them,
  shrinks. A preset, Hot-Swap or Undo on a running device keeps the session's memory; saved
  memory only fills slots the session knows nothing of. Hashes stay below 2^24 (pattr floats)
  and a Write with more than 1024 notes is remembered for the session only. The Write look
  follows edits, renames and Undo in the target clip (its `notes` and `name` are watched).

## Roll sliders in %: built (2026-12-07)

Roll 1 to 8 are live.sliders from 0 to 100 (unit "%d"); `rollchance` takes percent and stores
a share of 1, so the engine and saved state are unchanged. A "Roll chance %" label sits above
the sliders. The golden test in Live (rolls scenario, Roll 2 = 60) passes on Live 11.0.12.

**After review (2026-12-08):** old Sets and presets are converted after all (this replaces the
2026-12-06 decision), because the owner's "DnB groove" preset (Snare 0.4, Hats 0.2) would load
with no rolls. The sliders stay float so a 0-to-1 value survives the load. Saved data without
the "notes mapped" flag is from before v0.2.0: while it loads, a roll value of 1 or less is
multiplied by 100 (whichever of the sliders and the data Live restores first), the slider
shows the new value, and the data is stored again so it converts once. Automation recorded on
the old range isn't converted (CHANGELOG says so).

**Fourth review (2026-12-08):** the device keeps each slider's value as Live sent it. Values
that came with old data convert: all of them while a Set loads; on a running device (preset,
Hot-Swap, Undo) those from the 1.5 s before the data and those that arrive while the
conversion is open. A value the user set earlier stays (Undo to old data doesn't make 1 %
into 100 %). A newer value replaces a queued conversion, our own value comes back within
1e-3 (a 32-bit float), and new data during a conversion takes the sliders as they are. The
data is stored again only if a value converted; old data that converted nothing is stored as
new before a roll of 1 % or less counts. Deleting the device stops the conversion.
Checked in Live 11.0.12 the same day: DnB groove loads with Roll 2 = 40, Roll 3 = 20, 32
steps and Velocity 110; Reset then puts every Live parameter back (Rolls 0, Seed 1234, 16
steps, Velocity 100), so `pushLiveDefaults` reaches Live's parameters.

**Re-review, checked in Live 11.0.12 (2026-12-08):** a copy of the owner's DnB groove preset
pointed at the new device first loaded with Roll 2 = 0.4 and Roll 3 = 0.2 on Live's side,
although the device had converted them inside: Live puts its saved values back over anything a
slider is set to while the device loads, and `set` never reaches Live. The device now sends
the converted values to the sliders 1 s after the load (`float`, which Live keeps): Live then
reads Roll 2 = 40 and Roll 3 = 20, and the stored data ends with the flag, so it converts once.
A preset recalled on a running device keeps converting for 0.5 s, so sliders arriving after
its data convert too. The sliders show "%d %%" (e.g. "40 %"). Dev builds saved between the
flag (594572d) and this change hold 0-to-1 rolls with the flag and don't convert; only matters
for presets saved while testing v0.2.

## Push banks: built (2026-12-07)

Two banks saved in the patch's parameter list (`parameterbanks`, the way Max stores a
live.banks setup): **Main** (New, Lock, Busy, Repeats, Length, Velocity, Apply, Write) and
**Rolls** (Roll 1 to 5, Hits, Where, Volume). Checked in Live 11.0.12 from the device's own
JavaScript: `get_bank_count` = 2, names Main and Rolls, 8 parameters each. **Adaptation:** the
handoff names the eighth Rolls dial "Roll Vol"; Roll Velocity keeps its existing short name
"Volume" instead (it fits Push's 8 characters, and renaming it would change a short name that
saved automation and mappings show). (Superseded 2026-12-08: the owner asked for Clip on Push, now a third bank.) Clip isn't in a bank (as in the handoff), so on Push the
Write dial does nothing until Clip is turned on on the device.

**Owner, 2026-12-08:** a third bank, **Clip** (Clip, Write, Steps, Rate), so Write works from
Push alone. Checked in Live 11.0.12 through the spike: 3 banks, Clip = Clip, Write, Steps,
Rate.

## Design handoff: adaptations (2026-12-06)

The design session's answer is recorded in [design/HANDOFF_V0_2_0.md](../design/HANDOFF_V0_2_0.md)
(mockup: https://claude.ai/artifact/NoWbk1DSpigXanxCDTE5Kz#artboard-7f1f2b4c5a3c). It
matches the agreed Clip design and adds a control system (sizes L/M/S/XS, kinds, spacing) and a
retouched default layout. How each part maps onto Live 11.0 / Max 8.1:

| Handoff item | On Live 11.0 / Max 8.1 | Risk |
|---|---|---|
| **Clip** toggle + **Write** (S, bottom of Generate), message line 68 x 20 above Write | `live.text` toggle and button as parameters; message line drawn or a comment set by `markov.js`; Write disabled with `active 0` while Clip is off. | Low |
| Write "waiting" outline, pattern-view accent frame when the clip is behind | `markov.js` keeps a fingerprint of the last written pattern (incl. Length, Velocity, rolls, notes) and compares. | Low |
| Write behaviour (selected slot, drum pitches only, lengthen, new clip, other track, Undo) | As agreed; proved in the **spike**. | Medium (the spike) |
| Widths 176 / 388 / 456 / 668 | Panels become 212 and 280 px (today 213 and 281). | Low |
| Control sizes, Generate column rects, New 22 px, Seed value centred, 2x2 knob grid centred | Layout data in `ui-layout.mjs`; existing overlap tests extended. | Low |
| Pattern rows 11 px, centred | `pattern_view.js`. | Low |
| Rule rings: boost solid accent, weaker/never **dashed** high-contrast (no red) | Drawn as short segments in `jsui` (no reliance on a dash API). | Low |
| Rolls: "Roll chance %" header, sliders 0 to 100 "%d", Info text per drum | New label; slider range and unit style. **Changes the parameter range**, see decision below. | Medium |
| **Theme following** (roles light/dark, drum colours per theme chosen by background lightness) | Stock `live.*` objects follow the theme themselves. For drawn views and our own colour messages, read Live's theme through `live.colors` (available on Max 8.1) and pass the roles to the `jsui` views; plain `comment` labels become `live.comment` so they follow too. Runtime check: the theme can change while the Set is open. | Medium |
| Values in **9 px mono** | Possible in drawn fields; `live.numbox`/`live.menu` use Live's own font. Use mono where we draw, Live's font elsewhere. | Low |
| **Push banks** Main / Rolls, "Roll Vol" short name | `live.banks` (from Max 8 / Live 10). | Low |
| Info View texts for Clip, Write, Pattern, Edit, rolls | `ui-text.mjs`. | Low |
| Version label v0.2.0 | `VERSION` in `markov.js`. | None |

**Roll range 0–1 → 0–100 (decided 2026-12-06):** switch straight to 0–100, with no conversion
of old Sets. Nobody uses v0.1 Sets yet; the owner re-adds the device in their own Sets.

Spike list, updated: create, read and replace clip notes; lengthen a clip; one Write = one undo
step; see the selected slot; read theme colours with `live.colors` and react to a theme change;
read a Drum Rack's pad names and notes and observe kit changes.

## Rename to Seed Runner (owner, 2026-12-07)

The owner picked **Seed Runner** (was Markov Kit): seeds and runners are the two ways plants
spread, the Seed box starts each pattern, and the name doesn't say drums. It ships with the
next release. Clips written by Clip output are named **"Runner 1234"** (the seed), so the seed
stays visible in a narrow clip slot.

**Done in the repo (branch `claude/project-thread-nkj5w5`):**
- `device/Seed Runner.amxd` (the file name is the title Live shows). The build names the
  patcher inside the file `Seed Runner.amxd`, points Max's project folder at
  `Seed Runner Project/code`, and writes the description as "Seed Runner v…". A test checks
  that no "Markov Kit" is left inside the device.
- `--install` copies `Seed Runner.amxd` to the User Library; CI, tests and the Live test
  harness (`tests/live-harness/SeedRunnerHarness`) use the new name.
- Package name `seed-runner`, issue templates, Info View text, all current docs. History
  (old changelog entries, the v0.1.0 release notes, the compatibility log) keeps the old name.
- `markov.js` keeps its name: it's the engine, and it describes the method.

**Migration for saved Sets and presets.** Live finds a Max for Live device by its file name, so
Sets and presets saved with Markov Kit look for `Markov Kit.amxd`.
1. `--install` adds `Seed Runner.amxd` and never deletes `Markov Kit.amxd`.
2. Keep `Markov Kit.amxd` in the User Library until each Set using it has Seed Runner put in
   and is saved again. Settings don't carry over between the two files (same as the roll
   range change, decided 2026-12-06: nobody relies on v0.1 Sets yet).
3. The release notes and the maxforlive.com text say "Seed Runner (formerly Markov Kit)" for
   v0.2.0 and the release after, so people searching the old name find it.
4. To check in Live during the v0.2.0 test: the device title shows "Seed Runner", and
   unfreezing creates `Seed Runner Project` (not `Markov Kit Project`).

**Outside the repo (need the owner's OK, at release time):**
- Rename the GitHub repo `ragehegy/markov-kit` to `seed-runner`. GitHub redirects the old
  URLs and git remotes; then update the links in the docs (they still say `markov-kit`) and
  the local remote.
- maxforlive.com listing 17588: change the title to Seed Runner when v0.2.0 is uploaded (the
  owner's rule: no uploads before v0.2.0). The listing URL slug may stay `markov-kit`.
- Release asset name: `Seed-Runner-v<version>.zip`.

## Wording for v0.2.0 (agreed with the owner, 2026-12-07)

The device stops saying "drum" for a row, so it reads right with a synth too. Full list, row by
row (what each text says now and the agreed text): the Claude Doc
[Seed Runner: drum wording audit for v0.2.0](https://claude.ai/artifact/2Pc9tJiSPk9B55uq4iQC13).

- **One row is a "note"** where the device says drum today. A broader word can come with the
  audio-effects work (states that drive parameters).
- **Roll stays** everywhere (no "ratchet").
- **Control and parameter names stay** (automation, Push, MIDI mapping keep working), with one
  exception: the Normalize button's label goes back from "Even Out" to **Normalize**.
- **Default notes stay** Kick, Snare, Hats, Perc, Rest, Tom, Ride, Clap.
- **Tabs:** Chance | Rolls | Rules | **Map**. Map page footer label: **Notes**.
- **Chance page:** heading "Plays after..."; row and column names "Playing now" / "Plays next";
  bar and cell hover texts say "note".
- **Hover help** (`device/src/ui-text.mjs`): 14 controls and 14 other objects reworded with
  "note", "hit" and "roll"; technical words go (State, Transition, Step Weight, matrix); the
  Rest box no longer names the old "Density" control.
- **Device description:** "Seed Runner v0.2.0: plays a pattern by chance, each step picking the
  next. Put it before a Drum Rack or any instrument and press play. Same seed, same pattern."
- **Rule error:** "rule needs a note name".
- **Code:** the editor page key "drums" becomes "map"; script names and the saved state
  ("markovdata") stay so saved Sets keep their settings.
- **Docs:** README tagline, Quick start (add a "With a synth" step), Controls, Rules, FAQ (new
  "Can I use it with a synth?"), Markov basics, issue templates, the web simulator labels,
  the maxforlive.com text and the reel lines use the same words. Screenshots are retaken after
  the UI change.

Visible labels (tabs, the Chance heading, the Map footer, the Normalize button) go to the design
session with the other v0.2.0 UI changes; hover text and docs need no design step.

Until the tab is renamed, the Page help says "Drums: names, notes, rest and start" and the Edit
help says "rolls, rules and the notes"; both switch to "Map" with the tab. The Repeats help keeps
"(Stickiness)" in its title, because that is the name Live shows for its automation.

## Auto-map drum notes (approved by the owner, 2026-12-07)

- **Where:** only a Drum Rack on the same track, after the device. Third-party drum plugins
  don't expose pad names, so with no Drum Rack nothing changes.
- **Matching:** each note's name is matched to a filled pad's name as whole words,
  case-insensitive, with aliases (Kick: Kick, Kickdrum, Bassdrum, Bass Drum, BD, KD; Snare:
  Snare, Snaredrum, SN, SD; Hats: Hat, Hihat, HH, CH, OH; Clap: Clap, Handclap, CP; Perc: Perc,
  Rim, Rimshot, Conga, Bongo, Shaker, Cowbell, Tambourine, Timbale; Tom, Ride and custom names
  by name). "Tom" never matches inside "Custom". The best pad wins: a closed hat over an open
  or pedal hat, a plain snare over a snare rim or ghost; equal fits go to the lower pad. A pad
  is used by one note only. Rest is never mapped. Works well on Ableton's factory kits; custom
  pad names may not match.
- **When:** on device load, a drum keeps its saved note if that pad is still filled, so saved
  Sets and presets don't change; drums whose pad is empty are mapped by name. When the kit or
  pads change, every drum is mapped again by name.
- **No match:** the note keeps its current pitch, unless another note just took that pad; then
  it moves to the lowest free filled pad, so two notes never play the same pad.
- **Manual edits:** a hand-set note stays until the next kit or pad change.
- **Pattern:** notes don't feed the sequence, so the same settings still give the same pattern.
- **Built (2026-12-07):** `startAutomap()` in `markov.js` runs after load: it finds the first
  Drum Rack after the device, maps in "load" mode, and watches the track's `devices` (a new
  Rack maps again; other devices don't) and the Rack's `chains` (a pad filled or emptied maps
  again). Changes are mapped once they settle (150 ms Task), outside Live's notification.
  Tested in Node against a fake Live (`device/test/fakeLive.ts`); to check in Live: put Seed
  Runner before a factory kit, open the Drums page, swap the kit.
- **After review (2026-12-08):** the saved data ends with a "notes mapped" flag (0 in the
  factory state; data saved before v0.2.0 has none and counts as mapped), so a fresh device
  maps by name even when its default notes all sit on filled pads. Devices and pads wait on
  separate timers. Each filled pad's `name` is watched too, so a new sample on a pad maps
  again (to confirm in Live). Reset maps the factory notes from the Rack. Not covered: a Drum
  Rack nested inside another rack, and reading pads is still one call per pad (about 70 ms,
  only on load and changes).
- **Second review (2026-12-08):** the Rack and its pads are reached by id (`id N`, pad ids
  from the Rack's `drum_pads`), so a device inserted before the Rack doesn't matter. A pad
  change maps only when the Rack or a filled pad's note or name really changed (a signature),
  so mapping no longer depends on when Live calls an observer back. The spike confirmed in
  Live 11.0.12 that `id N` paths read and observe, that `drum_pads` lists all 128 pad ids,
  and that Live calls back while an observer is set up (both events arrive before
  `property` returns). Deleting the device stops every observer and wait. Still open: a
  v0.1 Set whose notes move marks the Set changed when it opens; a drum with no matching pad
  can land on the lowest free filled pad, whatever its sample.
- **Fourth review (2026-12-08):** the load window ends on the first mapping that finds filled
  pads (10 s at most), not after a fixed 2 s. Data restored on a running device (preset,
  Hot-Swap, Undo) maps to the Rack once it settles: saved notes on filled pads stay when the
  data says they were mapped, the others map by name. The DnB groove preset is saved as not
  mapped, so it follows the kit it lands on.
- **Re-review (2026-12-08):** until the first mapping since the Set or its saved data loaded,
  a mapped device maps in "load" mode (saved notes on filled pads stay), so a Rack, pads or
  data that arrive after `loaded()` can't remap hand-set notes. Until the Follow Rack switch
  (approved UI) lands, a real pad change (new sample, renamed pad) still maps every note.
- **Tests:** the matching is a pure function in `markov.js` with unit tests (factory kit
  names, aliases, no match, one pad per drum, Rest skipped); the Live harness checks load and
  kit-swap on a real Drum Rack.
- **UI:** may need a small on/off toggle or a "mapped from Rack" hint; this goes to the
  design session before building.

## Not planned yet

- States that drive parameters (map a state to any Live parameter): parked until v0.2.0 is
  stable, see [IDEA_STATE_MAPPING.md](IDEA_STATE_MAPPING.md).
- Presets (later, when you say).
- Live 12 / 13 as tested versions (no upgrade); Live 10 and older (unsupported).
- Roadmap "Later" ideas: simulator import/export, accent curves, humanize, 2nd-order chains,
  node-graph view.

## Approved design: built (2026-12-09)

The design approved on 2026-12-08 (project files, design/seed-runner-0.2.0) is built:
wording (Map, Plays after…, Playing now / Plays next, Notes, Normalize, Edit hover), the
remove-note × with its Remove button, Chance Copy / Paste (a Max `Global` shared by every Seed
Runner in Live; the result shows on the Chance readout line), typed Every / from (Max `number`
boxes over the drawn fields, shown only for an Every rule), and Follow Rack (a stored,
non-automatable live.text, on by default; with it off auto-map does nothing).

Adaptations: Every / from use Max's `number` box rather than `live.numbox` (no parameter
needed; it drags and takes typing), so they show no accent outline while typing. The Rules
editor has no separate "Drum" label to rename; its empty-state hint now says "note". The
"no pad matched" hover is on the Note box's general hover text, since Max can't change one
box's hover at run time.
