# Presentation checklist

> **Superseded (2026-12-01).** This describes the original v0.1.0 layout. The device's layout now
> comes from [device/src/ui-layout.mjs](../../device/src/ui-layout.mjs), applied by
> `npm run build:device`; see [UI_REDESIGN.md](UI_REDESIGN.md). Kept for reference when building
> the patch from scratch.

Everything that should be in the device view, by group. **33 controls** you made by
hand, plus the builder's grid. The labels, headers and panels come from
`markov_layout.js` (or make them yourself from [LAYOUT.md](LAYOUT.md)).

## Fast way: let the script do it

1. Put `markov_layout.js` next to `Seed Runner.amxd` (already copied there).
2. In the unlocked patch: **N** → `js markov_layout.js`. Make three message boxes
   (**M**) `check`, `layout`, `tidy`, and connect each one to its left inlet.
3. Lock (Cmd-E), click **check**. The Max Console prints the list below with a
   count per group and `MISSING` for anything it can't find.
4. Fix any MISSING ones: for live.* objects, check the **Long Name** in the
   Inspector (it must match this list exactly, with the same spaces and capitals).
5. Click **layout**. It adds every found control to Presentation at its spot,
   makes the labels, headers and two background panels, and prints the checklist again.
6. Click **tidy**. Any `prepend`, `t`, `route`, message box and other wiring
   objects that ended up in Presentation are taken out.
7. Cmd-Opt-E to look, then save. You can delete the layout js and its messages
   afterwards. Running `layout` again is safe: it replaces its own labels.

`clean` deletes the labels/headers/panels it made, if you want to start over.

## The list (to tick by hand)

| Group | Count | Objects (Long Name for live.*, Scripting Name otherwise) |
|---|---|---|
| Status strip | 2 | `status` comment, `step_num` number box (from `route` outlet 0) |
| Core | 13 | Steps, Seed, New Seed, Regenerate, Seeded, Auto Regen, States, Start, `start_name` comment, Rate, Velocity, Normalize, Reset |
| Macros | 3 | Density, Stickiness, Gate |
| Rolls | 11 | Roll 1, Roll 2, Roll 3, Roll 4, Roll 5, Roll 6, Roll 7, Roll 8, Roll Offset, Roll Velocity, Roll Count |
| Step weights | 4 | `rule_entry` textedit, `rules_menu` umenu, Remove Rule, Clear Rules |
| **Total** | **33** | |

The script finds the step number box and the rule textedit by themselves when there
is only one plain `number` and one `textedit` that the builder didn't make. If you
have more, give them the Scripting Names `step_num` and `rule_entry`.

Already in Presentation from the builder (don't select them again): 8 name boxes,
8 note boxes, 8 rest toggles, 64 matrix cells, 8 row sums, 8 lanes, 4 headers.

## Never in Presentation

`prepend`, `t b`, message boxes, `route`, `deferlow`, `js`, `pattr`, `metro`,
`transport`, `pack`, `unpack`, `pipe`, `makenote`, `midiformat`, `midiin`,
`midiout`, `live.thisdevice`, `print`.
