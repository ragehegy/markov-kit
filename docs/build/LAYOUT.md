# Layout brief: what goes inside the device view, what stays in the patch

> **Superseded (2026-12-01).** This describes the original v0.1.0 layout. The device's layout now
> comes from [device/src/ui-layout.mjs](../../device/src/ui-layout.mjs), applied by
> `npm run build:device`; see [UI_REDESIGN.md](UI_REDESIGN.md). Kept for reference when building
> the patch from scratch.

Max has two views, and each object has a separate position in each one:

* **Presentation view**: what Live shows in the device strip. It is **169 px tall**,
  and Live cuts off anything below y = 169. Width has no limit.
* **Patching view**: every object and every cord. Live never shows it, so its size
  doesn't matter.

Rule: an object goes in Presentation only if a person **touches it or reads it**.
Everything that only moves messages stays in the Patching view.

---

## 1. Inside the 169 px (Presentation)

| Group | Objects |
|---|---|
| State table (builder) | `name_0..7` textedit, `note_0..7` number, `rest_0..7` toggle |
| Matrix (builder) | `cell_r_c` flonum ×64, `sum_0..7` comments |
| Pattern lanes (builder) | `lane_0..7` comments |
| Headers (builder) | 4 `mkvb_h_*` comments |
| Status strip | `status` comment, `start_name` comment, step `number` |
| Core | Steps, Seed, New Seed, Regenerate, Seeded, Auto Regen, States, Start, Rate, Velocity, Normalize |
| Macros | Density, Stickiness, Gate |
| Rolls | Roll 1–8, Roll Count, Roll Offset, Roll Velocity |
| Step weights | rule `textedit`, `umenu rules_menu`, Remove Rule, Clear Rules |
| Decoration | section header comments, optional `panel` backgrounds, text labels |

## 2. Outside (Patching view only, never in Presentation)

| Group | Objects |
|---|---|
| MIDI | `midiin`, `midiout`, `makenote`, `pack`, `midiformat`, `unpack 0 0 0 0`, `pipe 0 0 0 0`, `pack 0 0 0` |
| Clock | `live.thisdevice`, `metro 16n`, `transport`, `pack 0 0 0 0 0. 0 0`, `prepend pos` |
| Engine | `js markov.js` (Scripting Name `markov`), `pattr markovdata` |
| Display wiring | `route step refresh seedui`, `deferlow`, `refreshui` message, `loaded` message |
| Glue | every `prepend …`, every `t b`, every message box (`dice`, `regenerate`, `normalize`, `removerule`, `clearrules`), `prepend selectrule` |
| Tools | `js markov_ui_builder.js` and its `build` / `clean` messages (can be deleted after building) |

Quick check: if an object has no visible value or button for the user, it stays outside.

---

## 3. Presentation map (exact rectangles)

To set positions exactly, select an object in Presentation view, open the Inspector,
find **Presentation Rectangle**, and type `x y width height`. The builder already
placed everything from x 0 to x 850.

```
y  x→ 0        120             412   470            850 860       1004 1010   1064 1136          1326 1336              1600
0   ┌ headers ────────────────────────────────────────┐ ┌ CORE ────┐ ┌MACROS┐ ┌ ROLLS ─────────┐ ┌ STEP WEIGHTS ─────┐
16  │ states │ matrix 8×8      │ sums │ lanes (8 rows) │ │ Steps Seed│ │Density│ │ R1  R2  R3  R4 │ │ rule textedit     │
    │        │                 │      │                │ │ Dice Regen│ │       │ │                │ │                   │
66  │        │                 │      │                │ │ Seeded Aut│ │Sticky │ │ R5  R6  R7  R8 │ │ rules_menu        │
    │        │                 │      │                │ │ States Str│ │       │ │                │ │ Remove   Clear    │
116 │        │                 │      │                │ │ Rate  Vel │ │ Gate  │ │ Offs RVel Count│ │                   │
152 ├ status ··· step ─────────────────────────────────┤ │ Normalize │ │       │ │                │ │                   │
169 └──────────────────────────────────────────────────┘ └───────────┘ └───────┘ └────────────────┘ └───────────────────┘
```

Rows of the builder: TOP 16 + 8 × 17 = 152. That leaves **y 153–168** free for the status strip.

### Status strip (under the matrix)

| Object | Presentation Rectangle |
|---|---|
| `status` comment | `4 153 300 15` |
| label comment `step` | `310 153 30 15` |
| step `number` | `340 153 40 15` |

### Core (x 860–1004)

`live.numbox`, `live.toggle` and `live.button` don't show their names, so put a small
comment label (font size 9) next to or above each one.

| Object | Rect | Label comment |
|---|---|---|
| Steps numbox | `860 30 44 15` | `Steps` at `860 16 44 14` |
| Seed numbox | `908 30 92 15` | `Seed` at `908 16 60 14` |
| New Seed button | `860 50 15 15` | `New Seed` at `877 50 64 14` |
| Regenerate button | `944 50 15 15` | `Regen` at `961 50 44 14` |
| Seeded toggle | `860 70 15 15` | `Seeded` at `877 70 64 14` |
| Auto Regen toggle | `944 70 15 15` | `Auto` at `961 70 44 14` |
| States numbox | `860 104 44 15` | `States` at `860 90 44 14` |
| Start numbox | `908 104 30 15` | `Start` at `908 90 30 14` |
| `start_name` comment | `940 104 64 15` | (shows the state name) |
| Rate menu | `860 126 60 15` | (shows its value) |
| Velocity numbox | `924 126 40 15` | `Vel` at `966 126 30 14` |
| Normalize button | `860 148 15 15` | `Normalize` at `877 148 60 14` |
| Reset button | `944 148 15 15` | `Reset` at `961 148 44 14` |

### Macros (x 1010–1064)

`live.dial` shows its own name, so it needs no label. The default size is 44 × 48.

| Object | Rect |
|---|---|
| Density | `1010 16 44 48` |
| Stickiness | `1010 66 44 48` |
| Gate | `1010 116 44 48` |

### Rolls (x 1136–1326)

| Object | Rect |
|---|---|
| Roll 1 … Roll 4 | `1140 16 44 48`, `1186 16 44 48`, `1232 16 44 48`, `1278 16 44 48` |
| Roll 5 … Roll 8 | `1140 66 44 48`, `1186 66 44 48`, `1232 66 44 48`, `1278 66 44 48` |
| Roll Offset dial | `1140 116 44 48` |
| Roll Velocity dial | `1186 116 44 48` |
| Count label comment | `1232 118 40 14` |
| Roll Count numbox | `1232 134 40 15` |
| optional `panel` background | `1136 0 190 169`, then **Arrange → Send to Back** |

### Step weights (x 1336–1600)

| Object | Rect |
|---|---|
| rule `textedit` | `1340 16 256 32` |
| `umenu rules_menu` | `1340 54 256 18` |
| Remove Rule button + label | `1340 78 15 15`, `Remove` at `1357 78 50 14` |
| Clear Rules button + label | `1440 78 15 15`, `Clear` at `1457 78 50 14` |
| optional `panel` background | `1336 0 264 169`, Send to Back |

Section headers (`CORE`, `MACROS`, `ROLLS`, `STEP WEIGHTS`): comments at y 0, height 14,
over the left edge of each group. In Core, the Steps/Seed labels already use y 16,
so that header fits.

---

## 4. Patching view: tidy zones

Patching positions only matter for your own reading. This plan keeps cords short:

```
x: 20               320                 620                  900 ───────────────────► 2300
   ┌ A: MIDI ──────┐ ┌ B: CLOCK ───────┐ ┌ C: ENGINE ────────┐ ┌ E: builder objects (auto) ┐
   │ midiin        │ │ live.thisdevice │ │                   │ │ name/note/rest + prepends │
   │   │           │ │ metro 16n       │ │  [js markov.js]   │ │ cell_r_c + prepends       │
   │   ▼           │ │ transport       │ │  ▲in0  ▲in1       │ │ sums, lanes               │
   │ midiout ◄─┐   │ │ pack … prepend  │ │  out0..4          │ └───────────────────────────┘
   │ midiformat│   │ │   pos ─────────────► in0              │
   │ pack      │   │ └─────────────────┘ │ route  deferlow   │
   │ makenote ◄────────────── out0 ──────│ pattr markovdata  │
   │ pipe/unpack ◄─────────── out1 ──────│                   │
   └───────────────┘                     └───────────────────┘
y 400+: ┌ D: CONTROLS ─ one column per control: [control] above its [prepend …] ┐
        │ every prepend cord goes up into js in0                                │
        └───────────────────────────────────────────────────────────────────────┘
```

### Optional: fewer cords into the js

Your hand-built controls (zone D) send about 35 cords into one inlet. To avoid the
spaghetti, use a wireless send:

1. **N** → `r tojs`. Connect its outlet → **js LEFT inlet**. Make only one of these.
2. Wire each prepend / message box in zone D into its own `[s tojs]` instead of a
   long cord to the js.

This behaves the same: `s`/`r` passes the message straight through, on the same
thread. Leave the builder's cords as they are. Pick a name nobody else uses (`tojs`
is local enough, but `---tojs` makes it unique per device instance, which is safer if
you run two copies of the device in one Live Set).

---

## 5. Connection summary (all cords in the device)

```
midiin ─────────────────────────────────────────────────────────────► midiout
live.thisdevice ─► [loaded] ─────────────────────────────────────────► js in0
metro ─► transport ─► pack ─► prepend pos ───────────────────────────► js in0
controls ─► prepend/t b/msg ─► (s tojs → r tojs) ───────────────────► js in0
textedit (rule) ─────────────────────────────────────────────────────► js in0
umenu ─► prepend selectrule ─────────────────────────────────────────► js in0
Remove ─► t b ─► [removerule] ───────────────────────────────────────► js in0
pattr markovdata out ────────────────────────────────────────────────► js in1

js out0 ─► makenote ─► pack ─► midiformat ─► midiout
js out1 ─► unpack ─► pipe ─► pack 0 0 0 ─► makenote
js out2 ─► route step refresh seedui
              ├ out0 ─► step number
              ├ out1 ─► deferlow ─► [refreshui] ─► js in0
              └ out2 ─► Seed live.numbox (not its prepend)
js out3 ─► metro (interval / quantize)
js out4 ─► pattr markovdata in
```

Before you save, check two things:

1. In Presentation view, nothing reaches below y 169.
2. In Live, scroll the device sideways: every group is visible, and no `prepend`
   appears in the device strip.
