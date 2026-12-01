# Release plan: v0.1.x, then v0.2.0

Status: agreed with the owner (2026-12-02). Order: **v0.1.1** (fresh-eyes fixes) → a **stable
0.1.x with the testing setup** → **v0.2.0** (Clip output and the could-haves).

## Owner's decisions (2026-12-02)

| Question | Answer |
|---|---|
| Fresh-eyes fixes | Ship first as **v0.1.1**. |
| Could-have items | **All in v0.2.0**: Push banks, theme colours, roll sliders in %, version watcher + release-candidate flow. |
| Where Clip output writes | **Always a new clip**: the device never writes into a clip it didn't create. |
| A second clip | **Keep button** (2026-12-02): the device manages one clip; Keep hands it over to you and the next New / Apply starts a fresh one. |
| Live 12 / 13 | **No upgrade.** They stay "not tested yet" (community reports welcome). Tier 1 is Live 11 on macOS and Windows. |
| Testing setup | Built **after v0.1.1, on a stable 0.1.x, before v0.2.0 work starts.** |

## Stage 1: v0.1.1 (fresh-eyes fixes)

- Waits for the fresh-eyes results ([release/FRESH_EYES_TEST.md](../release/FRESH_EYES_TEST.md)).
- Docs and small device fixes only; no new features.
- Released the v0.1.0 way (manual checks + AbletonMCP load check), since the testing setup
  doesn't exist yet.

## Stage 2: stable 0.1.x with the testing setup

Steps from [COMPATIBILITY_PLAN.md](COMPATIBILITY_PLAN.md), applied to the 0.1 device:

| Step | Content |
|---|---|
| 1 | Static checks: ES5-only syntax, Max object allowlist with minimum versions, device metadata (the build declares Live 11.0 / Max 8.1.11 as the minimum), CI on macOS, Windows and Linux. |
| 2 | `compat/matrix.json`, the generated user-facing compatibility table, the compatibility-report issue template. |
| 3 | The in-Live test harness with the golden-pattern test. In 0.1.x the device only plays, so the harness records its MIDI on a second track and compares the notes with the Node engine. In v0.2.0 it also reads the clips the device writes. |
| 4 | Windows 11 pass on the owner's PC with the harness and the manual checklist; font or layout fixes if needed. |

Ends with a **v0.1.2** (or later 0.1.x) release that says "tested on Live 11, macOS and
Windows" and declares its minimum versions. That's the stable base v0.2.0 builds on.

## Stage 3: v0.2.0

| Item | What the user gets | Size / risk |
|---|---|---|
| **Clip output** | A **Play \| Clip** switch in Generate (Play stays the default). In Clip mode the device creates **its own clip** in the first empty slot of its track (adding a scene if there's none), named after the seed, loop length = Steps x Rate. New / Apply rewrite **only that clip**; clips you made, or ones you've taken over, are never touched. Lock is on while Clip is selected. | L. A 1 to 2 day **spike** first: create a clip and write, read and replace its notes from Max 8.1's JavaScript on Live 11.0.12 (`create_clip`, `add_new_notes`, `remove_notes_by_id`, `get_notes_extended`). Go / no-go. |
| Push banks | Two banks on Push: Main and Rolls. | S; needs `live.banks` checked in Max 8.1, else parameter order. |
| Theme colours | The device follows Live's light/dark theme. | S to M; needs `live.colors` checked in Max 8.1, else a two-palette fallback. |
| Roll sliders in % | Rolls read 0 to 100 %. | S |
| Version watcher + release candidates | Weekly check for new Live/Max versions; `v0.2.0-rc.N` pre-releases. | S (testing step 5) |

Order inside v0.2.0: spike → Clip output (with harness checks for clip notes) → could-haves →
`rc.1` as a GitHub pre-release → test matrix (Live 11, macOS and Windows) → `v0.2.0` →
maxforlive.com update.

Second clips (decided 2026-12-02): a **Keep** button. The device manages one clip at a time
(for example "Markov 1234"); New / Apply rewrite it. **Keep** hands that clip over to you (the
device stops managing it and never touches it again), and the next New / Apply creates a fresh
clip in the next empty slot. The spike also checks how the device remembers its clip across
saving and reopening the Set.

## Not planned yet

- Presets (later, when you say).
- Live 12 / 13 as tested versions (no upgrade); Live 10 and older (unsupported).
- Roadmap "Later" ideas: simulator import/export, accent curves, humanize, 2nd-order chains,
  node-graph view.
