# UI redesign proposal (v0.1.0)

**Status: approved and built (2026-12-01).** Layout data: [device/src/ui-layout.mjs](../../device/src/ui-layout.mjs);
page switching: `page` in [markov.js](../../device/src/markov.js). Waiting for the owner's visual
check in Live ([MANUAL_STEPS.md](../MANUAL_STEPS.md)).

## Why

The current device view is about **1600 px wide** and spread over 8 separate blocks with
wide gaps. The pattern lanes alone take 380 px and are mostly empty. A first-time user meets
a 8x8 matrix, 11 roll controls and a rule box all at once, with labels like "Seeded" and
"Sticky" that only make sense after reading the docs.

## Goals

1. **About 1000 px wide** (-35%), no empty gaps.
2. **Play controls always visible**; deeper options one click away, never all at once.
3. **Plain-language labels** that say what a control does to the sound.
4. **Automation and saved Sets keep working**: parameter Long Names don't change, so
   existing automation and mappings still point at the same controls.

## Structure

```
x: 0           200 205      305 310               560 565 600 605                        985
   ┌ PLAY ─────┐ ┌ FEEL ────┐ ┌ PATTERN ───────────┐ ┌┐ ┌ PAGE (one at a time) ────────┐
   │ Markov Kit│ │ Busy  Rep│ │ Kick  x....x.x..x. │ │D│ │ Drums: names, notes, rest,   │
   │ status    │ │ (dial)(d)│ │ Snare .x....x..x.. │ │r│ │   next-drum chances (matrix)  │
   │[New pattern]│ Length Vel│ │ Hats  ............ │ │u│ │   Drums [5] Start [Kick]      │
   │ Apply Reset│ │ (dial)[..]│ │ Perc  ..x....... │ │R│ │   [Even out rows]             │
   │ ☑ Lock    │ │          │ │ ...                │ │o│ │ Rolls: one dial per drum,    │
   │ ☐ Auto    │ │          │ │                    │ │l│ │   Hits, Where, Volume         │
   │ Steps Rate│ │          │ │ step 5             │ │R│ │ Rules: text box, menu,        │
   │ Seed      │ │          │ │                    │ │u│ │   Remove, Clear all, examples │
   └───────────┘ └──────────┘ └────────────────────┘ └┘ └───────────────────────────────┘
height 169 px (Live's fixed device height)
```

| Section | Always visible? | Contents |
|---|---|---|
| Play | yes | Title, status line, **New pattern** (primary), Apply changes, Reset, Lock pattern, Auto apply, Steps, Rate, Seed |
| Feel | yes | Busy (Density), Repeats (Stickiness), Length (Gate), Velocity |
| Pattern | yes | One lane per drum **with its name**, step counter |
| Page tabs | yes | Drums / Rolls / Rules (vertical, one Live parameter "Page") |
| Drums page | when selected | State table, matrix with **drum names as column headers**, Drums (count), Start, Even out rows |
| Rolls page | when selected | One dial per drum, **labelled with the drum's name** (not "Roll 1"), Hits, Where, Volume |
| Rules page | when selected | Rule box, menu, Remove, Clear all, hint and two examples |

Removed from view: the row-sum column (Even out rows does the job), the per-section panels and
the big gaps.

## Label changes (what the user sees)

Long Names stay the same, so automation, MIDI mappings and saved Sets are unaffected.

| Now | Proposed | Why |
|---|---|---|
| New Seed | **New pattern** | says the result, not the mechanism |
| Regenerate | **Apply changes** | it applies edits |
| Seeded | **Lock pattern** | on = the pattern repeats |
| Auto | **Auto apply** | edits apply straight away |
| Density | **Busy** | left sparse, right busy |
| Sticky | **Repeats** | how often a drum repeats itself |
| Gate | **Length** | note length |
| Normalize | **Even out rows** | what it does to the matrix |
| States | **Drums** | how many drums |
| Roll 1 to 8 | **the drum's name** (Kick, Snare...) | which drum it rolls |
| Count / Offset / Roll Vel | **Hits / Where / Volume** | plain words |
| Transition matrix | **Next-drum chances** | the idea in four words |

## How it gets built (no Max editor needed, if all goes to plan)

| Step | Work | Risk |
|---|---|---|
| 1 | `device/src/ui-layout.mjs`: every object's new position and label, per section and page. `npm run build:device` applies it (same mechanism as the help text). | low |
| 2 | `markov.js` (test first): `page` message shows one page and hides the others (combined with the existing "hide unused drum slots"); lanes start with the drum name; roll dials and matrix columns get drum-name labels; long patterns are cut to fit. | medium |
| 3 | Build script adds the new objects and cords to the patch: the vertical **Page** tab (`live.tab`), its `prepend page` cord to the JS, and the name labels. | medium: a `live.tab` written by script instead of Max is new ground |
| 4 | Short names (dial labels) updated in `ui-text.mjs`; user docs and the build docs updated to the new layout and words. | low |
| 5 | Checks: all tests, the device loads in Live via AbletonMCP and lists the new **Page** parameter. Then **your visual check** (below). | n/a |

**Fallback for step 3:** if Live doesn't accept the script-written tab, you'd add it in Max
once (a 2-minute step with exact instructions), and the build does everything else.

## What you approve

- [ ] The structure above (sections, what's always visible, three pages).
- [ ] The label changes (or tell me which to keep).
- [ ] Removing the row-sum column.
