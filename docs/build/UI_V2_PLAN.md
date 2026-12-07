# UI v2: implementation plan

Source: the design handoff "Seed Runner, device UI v2 (clip editor first)" from the design
session (Claude Design project, exported 2026-12-01). This plan maps it onto Live 11 / Max 8
and the existing engine. **Status: approved with the owner's decisions below (2026-12-01).**

## What the design changes

| Area | Today | v2 |
|---|---|---|
| Size | ~1000 px, always | **176 px** by default; **Pattern** and **Edit** fold out (388 / 456 / 668 px) |
| Main view of notes | text lanes in the device | **Live's clip editor** (new Clip output); a drawn step grid in the device on demand |
| Generate | buttons + status line | big **New**, Seed, Lock, Apply/Auto (Apply lights up when changes wait), Steps, Rate, **Play/Clip** |
| Feel | 3 dials + number | 2x2 knobs (Busy, Repeats bipolar; Length, Velocity) |
| Chance table | 64 number boxes | drawn **stacked bars** per drum, drag to edit (Size or Edge mode) |
| Rolls | 8 dials | one vertical slider per drum in its colour + Hits, Where, Volume |
| Rules | typed text | **visual editor**: drum, Every n from m or Steps, a step strip, Strength slider; click steps in the pattern view |
| Drums | table | rows with colour chip, name, note ("36 C1"), Rest and Start radios, drum count, Reset |
| Push | 8 controls in default order | two banks: Main and Rolls |

The engine (chance walk, macros, rules model, rolls, seeds) doesn't change. Rules keep the same
model (drum + every-n or step list + strength); only the way they're entered changes.

## Live 11 / Max 8 adaptations

Installed: **Live 11.0.12, Max 8.1.11**.

| Design says | On Live 11 / Max 8.1 | Impact |
|---|---|---|
| `v8ui` for custom drawing | `v8ui` is Max 9 only. Use **`jsui`** (same drawing model, ES5 JavaScript like `markov.js`). | None for users; drawing code is ES5. |
| Theme colours from `live.colors` | Availability in Max 8.1 to verify; fallback: read colours through stock objects or ship a dark/light palette. | Low |
| `live.banks` for Push banks | Availability in Max 8.1 to verify; fallback: order parameters so Push's default banks match. | Low |
| Bipolar Busy/Repeats arcs | Check `live.dial` can draw from centre; fallback: draw the two knobs in `jsui` (design already allows it). | Low |
| Clip output via `add_new_notes`, `remove_notes_by_id`, `get_notes_extended` | These exist from Live 11.0. Passing note lists from Max 8.1's JavaScript to Live's API needs a **spike** first. | **Medium: the one real technical risk** |
| "v1.4" version label in the prototype | Use the real version (v0.1.0 / next). | None |
| Roll 1-7 (rest has no roll) | Keep the 8 existing roll parameters (stable names for saved Sets and automation); show one slider per non-rest drum. | None |

## How it gets built (still no Max editor)

Same route as v1's redesign: `npm run build:device` edits the frozen device file.

- **Stock controls** (`live.text`, `live.tab`, `live.slider`, `live.numbox`, `live.menu`, `live.dial`):
  written into the patch by the build from a layout data file, like the Page tab was.
- **Drawn views** (pattern grid, chance bars, rules list, step strip, drum radios if needed):
  `jsui` objects whose code lives in `device/src/ui/*.js` and is embedded in the device by the build.
  The `.amxd` tool gains "add an embedded file".
- **Visual checks without your screen:** the drawing code is tested in Node against a small fake of
  Max's drawing API, and rendered to PNG previews, compared with the design's screenshots. Your
  visual check in Live stays the final gate.
- **Fold-out:** Pattern/Edit toggles send `setwidth` through `live.thisdevice` (with `deferlow`); the
  saved width is 176 so the device doesn't jump on load.

## Milestones

Each ends with tests, a build, a load check in Live via AbletonMCP, and a short visual check by you.

| # | Milestone | Contents | Size |
|---|---|---|---|
| 1 ✅ done (owner checked) | **Core strip (176 px)** | Generate and Feel columns, New/Lock/Apply/Auto states, Pattern/Edit fold-out, Push banks; old layout removed | M |
| 2 ✅ done (owner checked) | **Pattern view** | `jsui` step grid: drum colours, playhead, roll marks, 32-step pages, dimmed when changes wait; 1-based step numbers | M |
| 3 ✅ done (owner checked) | **Editor: Drums + Rolls** | Tab bar; drum rows with radios and note names; drum count and Reset; roll sliders per drum | M |
| 4 ✅ done (owner checked) | **Editor: Chance** | `jsui` stacked bars, Size and Edge drag modes, Even out, selected-row readout | M |
| 5 ✅ done (owner checked) | **Editor: Rules** | Rules list, drum menu, Every/Steps, step strip, Strength slider with the design's mapping; clicking steps in the pattern view edits the selected rule | L |
| 6 | **Clip output** | Spike first; then Play/Clip, write to the playing clip or create one, loop length, keep the user's own notes, Lock forced on in Clip mode | L, risk |
| 7 📝 docs done, media and presets later | **Docs and media** | User docs, screenshots and GIF for the new UI; presets; release drafts updated | M |

Order is chosen so each milestone is usable on its own; Clip output last because it's new
behaviour with the most risk, and the device works fully in Play mode without it.

## Milestone 1 notes (built 2026-12-01)

- Core strip as designed: New (accent fill), Seed, Lock, Apply + Auto, Steps, Rate; Busy, Repeats,
  Length, Velocity (now a dial); Pattern and Edit toggles fold out and set the device width.
- Placeholders until later milestones: Pattern shows the text lanes (24 steps); Edit holds the v1
  Drums/Rolls/Rules panel, Reset now in the Drums page footer.
- Apply lights up (accent text and border) while edits wait; Seed turns accent while unlocked and
  shows the playing seed; locking keeps it. The status line is hidden.
- Not yet: Push banks (`live.banks` availability in Max 8.1 to check), separators, the Play/Clip
  switch (v0.2.0). Colours for Apply/Seed/New are fixed values matching Live's dark theme.

## Milestone 7 notes (docs, 2026-12-01)

- User docs rewritten for UI v2: Controls (Generate, Feel, Pattern, the four editor tabs), Quick
  start, Rules (the visual editor, 1-based steps, examples as drum / steps / strength), Recipes
  (rules as tables), FAQ, Live workflows (automation uses the names shown on the device), Markov
  basics. README bullets, CHANGELOG and the v0.1.0 release drafts match.
- Still open: screenshots and the GIF (demo-media pass, `<!-- screenshot: ... -->` markers show
  where they go) and presets. Both wait for the owner's go.
- Typed rules (`rule <text>`) still work as a message to markov.js, but the user docs no longer
  mention them.

## Milestone 5 notes (built 2026-12-01)

- `device/src/ui/rules_view.js` ([jsui]) is the whole Rules page. On the left is the rule list
  ("Kick · every 4 · ×16", with a colour chip; it scrolls past 8 rules), with **Add / Delete / Clear**
  below it. On the right is the editor for the selected rule:
  - drum ◀ ▶ (a device can't open pop-up menus, so the arrows step through the drums, Rest included);
  - **Every | Steps**;
  - "Every [n] from [m]" (drag up or down);
  - a 16-step strip (step 1 is locked to the start drum; a "Steps 17–32 ▸" pager when longer);
  - **Strength**, with the design's mapping: 0–25 % = never..no change in .05 steps, then log
    ×1..×16 in .25 steps, with a tick at "no change".
- The per-rule fields are not Live parameters: they belong to whichever rule is selected, so
  automating them would jump between rules. Rules are still saved with the Set as before.
- Messages into markov.js:
  - `ruleadd`: the first drum, every 4, ×2, selected;
  - `ruleedit i <json>`: every field is checked; a bad edit is refused and the view resets;
  - `selectrule`, `removerule` and `clearrules` as before.
- Pattern view: on the Rules page (with Edit open) it rings the selected rule's steps (accent =
  boost, red = weaken or never). Clicking a step sends `patternclick <drum> <step>`: on the rule's
  own drum this toggles the step; on another drum it moves the rule there. Step 1 never changes.
- The typed-rule entry, the menu and the Remove/Clear buttons are out of view. They stay in the
  patch as parameters, and markov.js still takes `rule <text>`.

## Milestone 4 notes (built 2026-12-01)

- `device/src/ui/chance_view.js` ([jsui]) draws one stacked bar per drum (incl. Rest), initials on
  segments of 12 % or more, selected row bold white, footer "After Kick:  K 5  S 20 ...".
- Drag: **Size** (segment weight changes by row sum / 160 per px, row rebalances) or **Edge**
  (border between two neighbours; only they change; total kept). The view sends `setrow r w...`
  to markov.js once, on mouse release; markov.js validates it (one weight per drum, >= 0, not all 0).
- Header: "Next drum after…", **Size | Edge** (stored, not automatable) and **Even out**.
- The 64 number boxes are out of view (still in the patch). Not done: the col-resize mouse
  cursor in Edge mode (jsui can't set it in Max 8.1 the way the design shows).

## Milestone 3 notes (built 2026-12-01)

- Editor is 281 px (6 px padding, 268 inner): tab bar **Chance | Rolls | Rules | Drums** over the
  content area. Device widths: 176 / 389 / 457 / 670.
- **Drums:** colour chip ([jsui] `drum_chips.js`), name (8 characters max), note number with its
  name ("C1", "off" below 0), Rest and Start radios (Start radios keep the Start parameter in step;
  its number box is out of view), drum count, Reset, version.
- **Rolls:** the 8 Roll parameters are now vertical sliders coloured per drum; the rest drum's
  slider is hidden; Hits, Where, Volume on the right. Slider values show 0.00 to 1.00 (the
  parameters stay 0 to 1 so saved Sets keep working), not the design's "%".
- **Chance / Rules:** earlier controls resized to fit until milestones 4 and 5.
- Drum colours live in markov.js and pattern_view.js (a test keeps them equal).

## Milestone 2 notes (built 2026-12-01)

- `device/src/ui/pattern_view.js` ([jsui], ES5) draws the grid; markov.js sends it a model
  (`model <json>`) on every refresh, and the clock's step number goes straight into it.
- Rows per non-rest drum in the design's hues, 1-based step numbers (every 4, every 8 above 16),
  playhead column and its number in accent, white ring on a hit under the playhead, roll notch,
  32-step pages with a "33–64" label, 50 % while edits wait.
- `npm run preview:views -- <out.html>` renders the drawn views from the real engine (no Max);
  previews matched the design's screenshot before the Live check.
- Text lanes and the step box are out of view. Clicking steps to edit rules comes with milestone 5.

## Owner's decisions (2026-12-01)

1. **Release scope:** v0.1.0 ships milestones 1 to 5 (new UI, Play output). **Clip output
   (milestone 6) is v0.2.0.** Milestone 7 (docs and media) covers whatever ships.
2. **Default output: Play.** A fresh device plays live and never touches clips until the user
   picks Clip. (Changes the design's default; Lock is forced on only while Clip is selected.)
3. **Rules are visual only.** The typed-rule field is dropped; the visual editor covers every rule
   the text form could express. Rules saved in existing Sets keep working (same model).
