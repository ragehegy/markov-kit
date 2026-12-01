# v0.2.0 plan (draft for discussion)

Theme: **Clip output, plus the compatibility groundwork**. v0.1.0 plays patterns live; v0.2.0
can also write them into a Live clip, and it's the first release to go through the testing
setup in [COMPATIBILITY_PLAN.md](COMPATIBILITY_PLAN.md).

## What's in it

### Must have

| Item | What the user gets | Size / risk |
|---|---|---|
| **Clip output** (UI v2 milestone 6) | A **Play \| Clip** switch in Generate (Play stays the default). In Clip mode the pattern is written as notes into the clip playing on the track (or a new clip in the selected empty slot), loop length = Steps x Rate. New / Apply rewrite only the notes the device wrote; notes you added by hand stay. Lock is forced on while Clip is selected. You then edit, arrange or export it like any clip. | L, the one real technical risk: passing note lists from Max 8.1's JavaScript to Live's clip API (`add_new_notes`, `remove_notes_by_id`, `get_notes_extended`, all from Live 11.0). A 1 to 2 day **spike** decides go / no-go first. |
| **Fresh-eyes fixes** | Whatever the current test finds (docs or device). | S to M, unknown until the results are in. Could ship early as v0.1.1. |
| **Declared minimum: Live 11.0 / Max 8.1.11** | Live warns users on older versions; docs and listing say the same. | S |
| **Windows tested** | Windows 11 moves from "not tested" to supported, on your own PC. | M (machine setup + a test pass, possible font fixes) |
| **Testing setup, steps 1 to 3** | Static checks and CI on 3 OSes, the compatibility table in the docs, the in-Live golden-pattern test. | S + S + M |

### Could have (pick during the discussion)

| Item | Note |
|---|---|
| Push banks (Main, Rolls) | Needs `live.banks` in Max 8.1 checked. |
| Theme colours (follow Live's light/dark theme) | Needs `live.colors` in Max 8.1 checked; today the colours are fixed for the dark theme. |
| Roll sliders shown in % | Small display change. |
| Version watcher and release-candidate flow (testing step 5) | Cheap; useful from v0.2.0 on. |

### Not in v0.2.0

- Presets (you asked to keep them for later).
- Live 12 / 13 as tested versions: needs a Live upgrade licence. Until then they're "not
  tested yet" (community reports welcome).
- Live 10 and older: unsupported (decided).
- Roadmap "Later" items: simulator import/export, accent curves, humanize, 2nd-order chains,
  node-graph view.

## Order of work, and where testing fits

| Phase | Content | Why here |
|---|---|---|
| **0. Now** | Testing steps 1 and 2: ES5 and object-allowlist checks, minimum versions written by the build, CI on macOS / Windows / Linux, `compat/matrix.json` + the user-facing compatibility table, compatibility-report issue template. Fresh-eyes fixes when the results arrive (v0.1.1 if they matter to users). | Cheap (about 2 days), and it guards every change that follows, including the Clip work. |
| **1. Clip spike** | Prove note writing and reading from the device on Live 11.0.12 / Max 8.1.11: write 16 steps, read them back, remove only our notes. Go / no-go. | The biggest unknown; decide before building anything around it. |
| **2. In-Live test harness** (testing step 3) | Golden-pattern test: device plays seed 1234, the harness checks the notes against the Node engine. | Built right after the spike because Clip output makes it simpler: the device writes its own clip, the harness reads the notes back, so no MIDI-recording track is needed. The same test then guards Clip mode itself. |
| **3. Clip output build** | Play \| Clip switch, clip writing and rewriting, loop length, keeping the user's notes, docs. | Uses the spike's method and the harness for regression checks. |
| **4. Windows** | Set up your PC (Live 11 Suite, second authorization), run the harness and the manual checklist, fix fonts or layout if needed. | Needs the harness to make the pass quick and repeatable. |
| **5. Release candidate** | `v0.2.0-rc.1` as a GitHub pre-release, run the matrix (Live 11 on macOS and Windows), fix, tag `v0.2.0`, update maxforlive.com. Optionally add the version watcher. | First release through the full process. |

Rough size: phases 0 to 2 about a week; phase 3 one to two weeks depending on the spike;
phases 4 and 5 a few days plus your test time.

## Questions for you

1. Should the fresh-eyes fixes ship as **v0.1.1** first, or roll into v0.2.0?
2. Which **could-have** items go in?
3. Clip output: should it **write into the playing clip / selected slot** (the design), or always
   create a new clip so nothing of yours is ever touched?
4. Do you plan to **upgrade to Live 12/13**? If so, they become Tier 1 in v0.2.0; if not, they stay
   community-tested.
