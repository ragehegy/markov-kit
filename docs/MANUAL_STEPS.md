# Owner checklist: the manual steps

Everything Claude can do through files, scripts, AbletonMCP or background tools, it does.
This list is what's left for you: decisions, listening, accounts, and the few clicks no tool
can make. Finish a block before the next phase starts.

Last updated: 2026-12-01.

## Right now

- [x] Save your `markov-test` Live Set (Cmd-S in Live). It has unsaved changes from earlier
      tests, including the device swap on track 1.
- [x] Hover over 3 or 4 controls on the device and check Live's **Info View** shows the
      help text (View > Info if it's hidden). Checked by the owner on 2026-12-01: fine.

## UI redesign

Before work starts:

- [x] Approve the structure and label changes in [build/UI_REDESIGN.md](build/UI_REDESIGN.md).

After Claude builds it:

- [x] In Live, delete Seed Runner from a track and drag it in again from the browser (Live
      keeps the old version loaded until you do), or reopen your Set.
- [x] Look at the new layout: does everything fit, is anything hard to read or click?
- [x] Click each page tab (Drums, Rolls, Rules) and check the right controls appear.
      Checked by the owner on 2026-12-01: looks good, the script-written tab works.
- [ ] Only if Claude reports the script-written tab failed: add it in Max following the
      2-minute instructions Claude gives you.

## UI v2, milestone 1 (core strip)

- [x] Reload the device (delete and re-add from the browser).
- [x] It opens 176 px wide: New, Seed, Lock, Apply/Auto, Steps/Rate on the left; Busy, Repeats,
      Length, Velocity knobs and Pattern / Edit buttons on the right.
- [x] Click **Pattern** and **Edit**: the device gets wider and shows the lanes / the old editor
      panel; turning them off shrinks it back. Try Edit with Pattern off (the editor moves left).
- [x] Change Steps: **Apply** lights up; click it and it dims. Untick **Lock**: the Seed turns orange
      and follows each new loop's seed; tick Lock and the groove stays.
      Checked by the owner on 2026-12-01: looks good.

## v0.2.1 (2026-12-14)

- [ ] Upload the new `docs/assets/social-preview.png` (says Seed Runner) in GitHub
      **Settings > General > Social preview** (no API for it).
- [ ] maxforlive.com: upload the v0.2.1 device and update the listing (Claude lists the
      fields that change when the release is out).

## v0.1.3 (2026-12-06)

- [x] GitHub Release v0.1.3 published 2026-12-06 with `Markov-Kit-v0.1.3.zip`.
- maxforlive.com: skipped for v0.1.3 (owner, 2026-12-06). The listing stays at 0.1.2 and is
  next updated with v0.2.0, unless the owner asks sooner.
- [x] macOS: the device in `User Library/.../Max MIDI Effect/Imported` updated to v0.1.3
      (Claude, 2026-12-06); DnB groove loads it.
- [ ] Windows: copy the v0.1.3 `Seed Runner.amxd` into the same `Imported` folder there.
- [ ] Re-save the DnB groove preset from v0.1.3, so its Drums value matches its drum list.
- [ ] Still open: the Windows pass on Live 11 (config C) with the Live test.

## v0.1.2 (2026-12-06)

- [x] maxforlive.com: upload the v0.1.2 `device/Seed Runner.amxd` and set the version to 0.1.2
      (the description from v0.1.1 stays). Checked 2026-12-06: the listing shows 0.1.2.
- [ ] When your Windows PC has Live 11 Suite: tell Claude, for the Windows pass (v0.1.3).
- [x] GitHub ruleset for `main`: replace the old required check with the three new ones
      ("Tests, build, docs, device (ubuntu-latest)", "(macos-latest)", "(windows-latest)").
      Checked 2026-12-06.

## v0.1.1 (2026-12-06)

- [x] maxforlive.com: upload the v0.1.1 `device/Seed Runner.amxd`, set the version to 0.1.1, and
      add the new first line of the description ("NEEDS LIVE SUITE, or Live Standard with the
      Max for Live add-on...") from [release/RELEASE_v0.1.0.md](release/RELEASE_v0.1.0.md).
- [ ] In your own Sets, re-add Seed Runner from the browser to get v0.1.1 (Edit > Drums shows
      the version).

## UI v2, milestone 7 (docs)

- [x] Skim [Quick start](user/QUICK_START.md), [Controls](user/CONTROLS.md) and
      [Rules](user/RULES.md) next to the device. Owner: done (2026-12-01).
- [x] Read the [Recipes](user/RECIPES.md) "Four on the floor" table and try it: Kick on
      steps 1, 5, 9, 13 every time. Owner: recipes OK (2026-12-01).
- [x] Approve the updated [CHANGELOG](../CHANGELOG.md) and
      [release drafts](release/RELEASE_v0.1.0.md) text (publishing approved 2026-12-01).

## UI v2, milestone 5 (rules editor)

- [x] Reload the device (Claude left a fresh copy on a new MIDI track), **Edit** > **Rules**: a
      hint says "Add a rule…"; Add, Delete and Clear sit below the list.
- [x] **Add**: "Kick · every 4 · ×2" appears, selected; the editor shows Kick, Every 4 from 1,
      and the strip lights steps 5, 9, 13. With **Pattern** open, those steps get orange rings.
- [x] ◀ ▶ changes the drum; drag the Every / from numbers up and down; **Steps** and strip
      clicks toggle single steps (step 1 stays locked).
- [x] Drag **Strength** fully left: it reads "Never", the rings and strip turn red; at the tick
      it reads "No change"; fully right reads "×16". Apply (or Auto) changes the pattern.
- [x] In the Pattern panel, click a step on the rule's row (toggles it) and on another drum's
      row (the rule moves there).
- [x] Add 2 or 3 rules, click between them in the list, Delete one, then Clear. Save and reopen
      the Set: the rules come back.
      Checked by the owner on 2026-12-01: looks good.

## UI v2, milestone 4 (chance bars)

- [x] Reload the device, **Edit** > **Chance**: one coloured bar per drum, initials on wide
      segments, the footer reads "After Kick: K 5 S 20 ...".
- [x] Click a row: its name turns bold white and the footer shows that row.
- [x] **Size**: drag a segment left/right, it shrinks/grows and the row rebalances; release, and
      Apply lights up (or the pattern changes with Auto on).
- [x] **Edge**: drag inside a segment, only it and its right neighbour change.
- [x] **Even out** still works.

## UI v2, milestone 3 (Drums and Rolls editor)

- [x] Reload the device, click **Edit**: a 280 px editor with tabs Chance, Rolls, Rules, Drums.
- [x] **Drums:** colour chips match the pattern view; notes show "36 C1"-style; clicking another
      **Start** radio moves the start drum; **Rest** toggles (clicking the active one clears it);
      changing **Drums** adds/removes rows at once; **Reset** works; the version shows bottom right.
- [x] **Rolls:** one coloured slider per drum, none for Rest; Hits, Where, Volume on the right.
- [x] **Chance** and **Rules** still show the older controls (replaced in milestones 4 and 5).
- [x] Owner checked 2026-12-01: looks good, but labels overlapped (Seed, Steps/Rate, drum rows).
- [x] After the fix: Seed label reads in full, Steps/Rate labels aren't cut, Rate shows "1/16",
      drum names and notes aren't clipped.

## UI v2, milestone 2 (pattern view)

- [x] Reload the device, press play, click **Pattern**.
- [x] A grid shows one coloured row per drum (no Rest row), step numbers from 1, the playing
      step's column lit and its number orange; it moves with the music.
- [x] Turn the Snare roll up (Edit > Rolls): Snare hits get a dark notch on the right.
- [x] Change Steps: the grid dims until you click Apply. Set Steps to 64: it shows 32 at a time
      and turns the page with the playhead.
      Checked by the owner on 2026-12-01: looks good.

## Phase 2 leftover: presets (later, when you say so; not part of v0.1.0)

- [ ] On the device's title bar, click the **Save Preset** (floppy disk) button and save a
      preset called `Template`. Tell Claude. Claude generates the real presets from it.
- [ ] Listen to each generated preset and say which to keep.

## Phase 3 leftover: demo media (later, when you say so)

- [x] Claude took the screenshots and the GIF in the background (2026-12-01) on a demo track
      ("Seed Runner demo", 909 Core Kit): `docs/assets/quick-start-device.png`,
      `controls-overview.png`, `hero.gif` (16 real frames, one per step, 64 BPM).
- [x] Rules screenshot: the owner clicked **Rules** (the tab doesn't take background clicks);
      Claude added three rules and took `docs/assets/rules-page.png` (2026-12-01).
- [x] ~~Delete the demo track~~: not needed, the owner moves on to new Live Sets.
- [x] ~~Record a 20-second audio or screen+audio clip~~: skipped for v0.1.0, the owner does
      audio in a later phase (2026-12-01).
- [ ] Approve the screenshots and the GIF.

## Phase 4: testing

Claude's part is done (2026-12-01): fresh install, two copies, tempo jumps, full parameter
ranges, Reset via automation, all in Live via AbletonMCP; time signatures, mid-song start and
note lengths in automated tests. You:

- [x] **Stuck notes:** turn a Roll slider up, press stop while it plays, several times. No note
      should keep sounding. Owner: OK (2026-12-01).
- [x] **CPU:** put the device on 4 tracks, play, and check Live's CPU meter (top right) stays
      low. Owner: OK (2026-12-01).
- [x] **Listen:** play each recipe from the [Recipes](user/RECIPES.md) page. Does it sound like
      the description? Owner: OK (2026-12-01).
- [ ] **Fresh eyes:** ask someone who hasn't seen the project to follow the
      [Quick start](user/QUICK_START.md) alone. Note where they get stuck. In progress
      Tester 1 (Windows 11, Live 12 Standard, no Max for Live) stopped at install: Standard
      can't load the device (finding logged for v0.1.1, 2026-12-05). Find tester 2 with
      Windows 11 + Live 12 Suite (or Standard + Max for Live add-on). Step-by-step guide: [release/FRESH_EYES_TEST.md](release/FRESH_EYES_TEST.md).

## Phase 5: publishing

- [x] Approve the `CHANGELOG.md` and the release text Claude drafts. Owner: publishing
      approved (2026-12-01).
- [x] Approve creating the `v0.1.0` tag and GitHub Release (public). Published 2026-12-01:
      https://github.com/ragehegy/markov-kit/releases/tag/v0.1.0 (`Markov-Kit-v0.1.0.zip`).
- [x] Approve the GitHub repo description and topics. Approved and set by Claude (2026-12-01).
- [x] Social preview image (uploaded by the owner, 2026-12-01): Claude makes it (`docs/assets/social-preview.png`, 1280 x 640) and
      prompts you; then upload it in **Settings > General > Social preview** (no API for it).
- [x] **Make the repository public** (done by the owner, 2026-12-01) (Settings > General > Danger Zone > Change visibility).
      It's private, so the README, docs, release download and issue links all fail for
      anyone else, including the maxforlive.com listing.
- [x] **Launch blocker:** maxforlive.com listing created and the device uploaded by the owner
      (2026-12-01): https://maxforlive.com/library/device/17588/markov-kit Claude updates its description and guide when asked.
- [x] Update the maxforlive.com listing (owner, 2026-12-01: v0.1.0 file, images and text). Upload
      `device/Seed Runner.amxd` and the images, and paste the text (or use the Claude prompt)
      from [release/RELEASE_v0.1.0.md](release/RELEASE_v0.1.0.md#3-maxforlivecom-listing-owner-updates-it-with-their-account).

## Phase 6: project hygiene

- [ ] Approve the issue templates in [.github/ISSUE_TEMPLATE](../.github/ISSUE_TEMPLATE):
      bug report, feature request, and a config that points questions to the docs. You see
      them on GitHub under **Issues > New issue** (once the repo is public).
- [x] CI approved and added (2026-12-01).
- [x] Protect `main` with a ruleset (active, admin bypass works; checked 2026-12-01). GitHub only allows this on a **public** repo (or with
      GitHub Pro), so make the repo public first:
      1. On github.com, open the repo > **Settings** > **Rules** > **Rulesets**.
      2. **New ruleset** > **New branch ruleset**.
      3. **Ruleset name:** `main`. **Enforcement status:** Active.
      4. **Bypass list:** **Add bypass** > **Repository admin** (that's you), so you and Claude
         can still push straight to `main`.
      5. **Target branches:** **Add target** > **Include default branch**.
      6. **Branch rules:** keep **Restrict deletions** and **Block force pushes** ticked. Tick
         **Require a pull request before merging** (Required approvals: 0) and **Require status
         checks to pass**, then **Add checks** and pick **Tests, build, docs, device** (it shows
         after CI has run once on the public repo).
      7. **Create**. Others' pull requests now need green CI before merging; `main` can't be
         deleted or force-pushed.

## Every time the device changes

- [ ] After Claude runs `npm run build:device`, reload the device in Live
      (delete and re-add, or reopen the Set) to hear the new version.
