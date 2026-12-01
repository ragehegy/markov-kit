# Step 6: Build the UI, click by click

This is the detailed version of PATCH_GUIDE §6. It assumes steps 1–5 work: you hear
the pattern, and the all-kicks test survived a save and reload.

Work in this order. Test after each part before you start the next.

| Part | What you build | Required? |
|---|---|---|
| 6.0 | Basics you need for every part | read first |
| 6.1 | Display wiring (status text, step counter, refresh) | yes |
| 6.2 | Matrix grid and state table (built by script) | yes |
| 6.3 | Core controls (steps, seed, regenerate, ...) | yes |
| 6.4 | Macros (density, stickiness) | recommended |
| 6.5 | Roll panel | optional layer |
| 6.6 | Step-weight panel | optional layer |
| 6.7 | Layout in Presentation view | yes |
| 6.8 | Save and full test | yes |

---

## 6.0 Basics (read once)

### Editor modes
* **Unlocked** (padlock open, bottom-left of the window; toggle with **Cmd-E**): you can
  create, move, connect and delete objects. Clicking a button does nothing in this mode.
* **Locked**: you can click buttons, turn dials and type into number boxes. This is
  how the device behaves in Live.
* **Patching view vs Presentation view** (toggle with **Cmd-Opt-E**). Patching view
  shows every object and cord. Presentation view shows only the objects you chose to
  add to it, at their own positions. Live displays the Presentation view. Cords
  don't show in Presentation, but they still work.

### Creating things
| Key (unlocked, mouse over empty canvas) | Creates |
|---|---|
| **N** | object box: type its text (for example `live.dial`), then click an empty spot |
| **M** | message box: sends its text when clicked in locked mode |
| **C** | comment: plain text label |

If a box has a dashed outline after you click away, Max didn't recognize the text.
Double-click it and fix the typing.

### Connecting
Hover over an **outlet** (dark tab on the bottom edge) and drag to an **inlet** (tab
on the top edge). Hover over any tab to see a tooltip that says what it is. To delete
a cord, click it and press **Backspace**.

### Inspector
Select one object, then press **Cmd-I** (or click the **i** icon in the right
sidebar). The Inspector lists that object's settings. If there's a search field at
the top, use it to find a setting quickly, for example type `long` to find
Long Name.

The settings used below:

| Inspector setting | What it does |
|---|---|
| **Long Name** | Name Live shows in automation lanes. Must be unique in the device. |
| **Short Name** | Short label shown on the control in Live. |
| **Type** | Float / Int (0-255) / Enum. Note that **Int is limited to 0–255**. |
| **Range/Enum** | Two numbers `min max` for Float/Int, or a list of words for Enum. |
| **Unit Style** | How the number is displayed (Int, Float, ...). |
| **Initial** and **Initial Enable** | Default value used when the device is first added to a track. |
| **Scripting Name** | Name markov.js uses to find the object and update it. Type it exactly. |

### The "control → prepend → js" pattern
Almost every control here is wired the same way:

```
[live.numbox] ──► [prepend steps] ──► [js markov.js] LEFT inlet
```

`prepend steps` puts the word `steps` in front of the number, so the JS receives
`steps 16` and knows what changed. Build one example, check it, then duplicate it
(select both boxes, **Cmd-D**), change the duplicate's text and settings, and reconnect.

The JS left inlet gets many cords. That's normal. Put the JS box in the middle of
the canvas and leave space around it.

### Device size
The device view in Live is **169 pixels tall**. Width can be anything, and a wide
device is fine. The plan, left to right:

```
x: 0 ──────────── 460 ─────────── 850 ── 1010 ─── 1130 ───────── 1350 ─────── 1600
   [ states | matrix | sums ] [ lanes ]  [ core ]  [ macros ]    [ rolls ]   [ step weights ]
   └──────── built by the script (6.2) ─────────┘  └──────────── you place these (6.3–6.6) ──┘
```

---

## 6.1 Display wiring

This is how the JS shows the current step and status, and how it refreshes the UI
safely.

1. **N** → `route step refresh seedui` → click away. It has 4 outlets.
2. Connect **js outlet 2** (the 3rd outlet from the left) → **route left inlet**.
3. **N** → `number` (a plain Max number box, not a live object). Connect
   **route outlet 0** → number inlet. This shows the current step.
4. **N** → `deferlow`. Connect **route outlet 1** → deferlow inlet.
5. **M** → `refreshui`. Connect **deferlow outlet** → this message box's inlet, then
   connect the **message box outlet** → **js LEFT inlet**.
   This sends UI refreshes from the timing thread back to the UI thread. Without it,
   the UI wouldn't update in unseeded mode.
6. Leave **route outlet 2** (`seedui`) unconnected for now. It gets connected in 6.3.
7. Make two comments (**C**), type any placeholder text (for example `status`), and
   set their **Scripting Name** in the Inspector:
   * first comment: `status`
   * second comment: `start_name`
   The JS overwrites their text. Make the `status` comment wide (drag its right edge
   to about 220 px), because it shows text like `changed: press Regenerate  seed 1234`.

**Test:** lock (Cmd-E), click your `loaded` message box from step 1. The status
comment should change to `ok  seed 1234`. If it doesn't, check the Scripting Name
spelling, and look in the Max Console for `no UI object named 'status'`.

---

## 6.2 Matrix grid and state table (built by script)

Wiring 64 matrix cells and 24 state controls by hand takes about an hour, so a script
does it.

1. Select `[js markov.js]`, open the Inspector, and check **Scripting Name** = `markov`.
   The script finds the JS by this name.
2. Somewhere empty: **N** → `js markov_ui_builder.js` → click away. It has 1 inlet
   and 0 outlets.
3. **M** → `build`, and **M** → `clean`. Connect both message boxes' outlets to the
   builder's inlet.
4. Open **Window → Max Console** so you can see what the script reports.
5. Lock (Cmd-E) and click **`build`**. The console should end with
   `builder: done. Save the device (Cmd-S).`
   * A few `builder: skipped attribute (...)` lines are OK. They mean a cosmetic
     setting such as font size or presentation position didn't apply. Copy them
     to me if there are many.
   * `no object with Scripting Name 'markov' found` means step 1 is wrong. Fix it,
     click `clean`, then click `build` again.
6. Unlock and scroll right in patching view. Around **x ≈ 900** there are now
   about 190 new objects: number boxes, small text fields, toggles, `prepend`
   boxes and comments, already connected to the JS. **Don't rearrange them in patching view.**
7. Press **Cmd-Opt-E** (Presentation view). If the presentation step worked,
   you see at the top left:
   * **States** (left): 8 rows of `name | note | rest-toggle`. Rows past the
     5th are blank or `-` (unused slots).
   * **Matrix** (middle): a 5×5 block of numbers. The other cells are hidden because
     only 5 states are active.
   * **Row sums**, then **Pattern lanes** (right): text such as `x...x..x`.

   If the objects aren't in Presentation (the view is empty), the builder's
   presentation call failed. In patching view, drag a selection box around all the
   new objects, then right-click → **Add to Presentation**, and arrange them in
   Presentation view yourself.
8. Click your `loaded` message box (locked) once more. Every cell now shows a
   value and the lanes show the pattern.
9. You can now delete the builder object and its two message boxes: unlock, select
   them, Backspace. The objects it built stay.

**Test (locked):**
* Click a matrix cell, type `0.9`, press Enter. That row's sum readout changes
  (for example `sum 1.850`), and `status` says `changed: press Regenerate`.
* Click a name field, type `BigKick`, press Enter. The console shows nothing, and
  `dump` shows the new name.
* Change a note number. The pad played for that state changes on the next hit.

How it works: when you type in a cell, the cell sends its value through its
`[prepend cell r c]` box to the JS. The JS saves it (through the pattr from step 5)
and redraws the cells by Scripting Name.

---

## 6.3 Core controls

Make each row of the table below.

1. **N** → object name → click away.
2. Inspector: set the settings in the table.
3. Create the wiring object(s) in the "Wire through" column.
4. Connect control outlet → wire object → **js LEFT inlet**.

**Seed and Steps must be Type Float** because Int stops at 255. Their Unit Style
is set to **Int** so they still display whole numbers. The JS rounds the values.

| # | Object | Long Name / Short Name | Type | Range/Enum | Unit Style | Initial (tick Initial Enable) | Wire through |
|---|---|---|---|---|---|---|---|
| 1 | `live.numbox` | Steps / Steps | Float | `1 512` | Int | 16 | `[prepend steps]` |
| 2 | `live.numbox` | Seed / Seed | Float | `0 16777215` | Int | 1234 | `[prepend seed]` |
| 3 | `live.button` | New Seed / Dice | – | – | – | – | `[t b]` → message `dice` |
| 4 | `live.button` | Regenerate / Regen | – | – | – | – | `[t b]` → message `regenerate` |
| 5 | `live.toggle` | Seeded / Seeded | (Enum, default) | – | – | 1 | `[prepend seeded]` |
| 6 | `live.toggle` | Auto Regen / Auto | (Enum, default) | – | – | 0 | `[prepend autoregen]` |
| 7 | `live.numbox` | States / States | Int (0-255) | `2 8` | Int | 5 | `[prepend numstates]` |
| 8 | `live.numbox` | Start / Start | Int (0-255) | `1 8` | Int | 1 | `[prepend start]` |
| 9 | `live.menu` | Rate / Rate | Enum | `1/4 1/8 1/16 1/32` | – | 2 | `[prepend ratemenu]` |
| 10 | `live.numbox` | Velocity / Vel | Int (0-255) | `1 127` | Int | 100 | `[prepend velocity]` |
| 11 | `live.dial` | Gate / Gate | Float | `0.05 1.` | Float | 0.5 | `[prepend gate]` |
| 12 | `live.button` | Normalize / Norm | – | – | – | – | `[t b]` → message `normalize` |
| 13 | `live.button` | Reset / Reset | – | – | – | – | `[t b]` → message `init` (factory reset) |

Wiring details for the buttons (rows 3, 4, 12):

```
[live.button] ──► [t b] ──► [message dice] ──► js LEFT inlet
```

* `t b` (the `trigger` object) turns whatever the button sends into a bang, which
  makes the message box send its text. Create it with **N** → `t b`, then the message
  box with **M** → `dice`.

Extra cord for Seed:
* **route outlet 2** (`seedui`, from 6.1) → **Seed live.numbox left inlet**.
  When you press Dice, the JS picks a random seed and sends it to the Seed box. The
  Seed box takes the new value (so Live saves it) and sends `seed <n>` back to the JS,
  which regenerates. Make sure this goes into the **numbox**, not into the prepend.

Put the `start_name` comment from 6.1 next to the Start numbox. It shows the name of
the start state.

**Test (locked, Live playing):**
* Change Steps from 16 to 7. Status shows `changed: press Regenerate`. Click
  Regenerate: the loop is now 7 steps (the step counter counts 0–6).
* Click Dice: the Seed number changes and the pattern changes immediately.
* Type the old seed `1234` back into Seed: the original pattern returns, exactly.
* Switch Seeded off: every loop is now different, and status shows each new seed.
* States 5 → 6: a 6th row appears in the state table and the matrix grows to 6×6.
* Rate 1/16 → 1/8: the pattern plays at half speed.

---

## 6.4 Macros

| Object | Long / Short Name | Type | Range | Unit Style | Initial | Wire through |
|---|---|---|---|---|---|---|
| `live.dial` | Density / Density | Float | `-1. 1.` | Float | 0 | `[prepend density]` |
| `live.dial` | Stickiness / Sticky | Float | `-1. 1.` | Float | 0 | `[prepend stickiness]` |

**Test:** turn Auto Regen on (row 6 in 6.3) so you can hear changes right away.
Density toward +1 gives fewer rests (busier). Toward −1 gives more rests. Stickiness
toward +1 makes states repeat. The matrix cells **don't change**, because macros
only affect the draw.

---

## 6.5 Roll panel (grace notes)

Eight dials, one per state slot (row 1 = slot 1 of the state table), plus three
global controls.

| Object | Long / Short Name | Type | Range | Unit Style | Initial | Wire through |
|---|---|---|---|---|---|---|
| `live.dial` | Roll 1 / Roll 1 | Float | `0. 1.` | Float | 0 | `[prepend rollchance 0]` |
| `live.dial` | Roll 2 / Roll 2 | Float | `0. 1.` | Float | 0 | `[prepend rollchance 1]` |
| … | … | … | … | … | … | … |
| `live.dial` | Roll 8 / Roll 8 | Float | `0. 1.` | Float | 0 | `[prepend rollchance 7]` |
| `live.numbox` | Roll Count / Count | Int (0-255) | `1 4` | Int | 1 | `[prepend rollcount]` |
| `live.dial` | Roll Offset / Offset | Float | `0. 0.95` | Float | 0.5 | `[prepend rolloffset]` |
| `live.dial` | Roll Velocity / R.Vel | Float | `0.05 1.` | Float | 0.55 | `[prepend rollvel]` |

Use Unit Style **Float**, not Percent: Percent expects 0–100 and would show `1.00 %` for full.

**Careful:** in the prepend boxes the numbers run **0–7**, while the names run 1–8.
`Roll 1` uses `prepend rollchance 0`.

Fast way: build Roll 1 completely, then select the dial and its prepend and press
**Cmd-D** seven times. For each copy, change the Long and Short Name, double-click
the prepend and change the number, then connect the prepend to the JS.

Grace-note output wiring is from step 3 (`js outlet 1 → unpack → pipe → pack →
makenote`). If you skipped it, build it now (PATCH_GUIDE §3, item 4). Otherwise rolls
are computed but never play.

**Test:** set Roll 2 (Snare) to 100%. Every snare hit now gets a quieter
second hit halfway through the step. Offset moves it, Count adds more hits, and
Roll Velocity sets how loud they are. The **main pattern doesn't change** while you
move these dials. In the lanes, rolled hits show as `r` instead of `x`.

---

## 6.6 Step-weight panel

Build these objects and cords:

```
[textedit]  ─────────────────────────────────────────────► js LEFT inlet
[umenu] (Scripting Name: rules_menu) outlet 0 ──► [prepend selectrule] ──► js LEFT inlet
[live.button "Remove Rule"] ──► [t b] ──► [message removerule] ──► js LEFT inlet
[live.button "Clear Rules"] ──► [t b] ──► [message clearrules] ──► js LEFT inlet
```

Step by step:

1. **N** → `textedit`. In the Inspector:
   * **Lines**: `1`
   * look for the Return/Enter behavior setting (named `keymode`, shown as
     something like "Return Key" or "Keymode") and set it so **Return sends** the text.
   * Make the box about 220 px wide.
   * Connect textedit **outlet 0 (left)** → js LEFT inlet. No prepend: textedit
     already sends `text ...`, and the JS treats that as a rule.
2. **N** → `umenu`. Inspector: **Scripting Name** = `rules_menu`. Width about 220 px.
   The JS fills this menu with your rules.
3. **N** → `prepend selectrule`. Connect **umenu outlet 0** (left, the item number) →
   prepend → js LEFT inlet. The JS remembers which rule you picked.
4. `live.button`, Long Name `Remove Rule`. Connect it → `[t b]` → **M** `removerule`
   (no number) → js LEFT inlet. The JS removes the rule it remembered.
5. (Older version of this guide used `[i]` and `[prepend removerule]`. Delete them: the
   JS rebuilds the menu after every change, the menu jumps back to item 1, and `[i]`
   kept the old number, so Remove deleted the wrong rule.)
6. `live.button`, Long Name `Clear Rules`. Connect it → `[t b]` → **M** `clearrules` → js
   LEFT inlet.
7. Add a comment above it all: `Step weights (bias the draw, matrix untouched)`.

**Test (locked, Auto Regen on):**
* Click the textedit, type `Kick step in [4 8 12] x0` and press Return. The rule
  shows in the menu. Kick never plays on steps 4, 8 and 12. The matrix cells
  stay the same.
* Type `Snare step % 4 == 2 x8` and press Return. Snare becomes very likely on
  steps 2, 6, 10 and 14.
* Choose a rule in the menu and click Remove Rule: that rule disappears and the
  menu shows the rule now in its place. A newly added rule is selected
  automatically.
* Type something wrong (`blah`) and press Return. The console shows
  `markov.js: rule rejected: ...`, and nothing else changes.

---

## 6.7 Layout in Presentation view

Exact rectangles for every control, and a tidy plan for the Patching view: [LAYOUT.md](LAYOUT.md).
To do this whole step with a script and get a checklist: [PRESENTATION_CHECKLIST.md](PRESENTATION_CHECKLIST.md).

1. Select every control you made in 6.1 and 6.3–6.6 (live.* objects, status and
   start_name comments, the step `number`, textedit, umenu, buttons). Shift-click to add
   to the selection. **Don't select** `prepend`, `t b`, `i`, `route`, `deferlow` or the
   message boxes. Those are wiring and should stay hidden.
2. Right-click → **Add to Presentation**.
3. **Cmd-Opt-E** to switch to Presentation view. Drag everything into place following
   the plan in 6.0: core section right of the lanes (around x 860), then macros,
   rolls and step weights. Keep everything inside the **top 169 px**.
4. Add section headers with **C** (for example `CORE`, `MACROS`, `ROLLS / GRACE NOTES`,
   `STEP WEIGHTS`), and add them to Presentation too.
5. Optional: make the two optional layers look separate. **N** → `panel`, size it
   behind the Rolls group, add it to Presentation, and with it selected choose
   **Arrange → Send to Back**. Give it a slightly different color in the Inspector
   (**Fill Color**). Do the same for Step Weights.
6. Check that **Open in Presentation** is ticked (View → Patcher Inspector). You did
   this in step 5.

---

## 6.8 Save and full test

1. **Cmd-S** in the editor, then close the editor window. The device in Live now shows
   your Presentation layout.
2. In Live: make a recognizable setup. For example: Steps 12, Seed 777, Roll 2 at 100%,
   rule `Kick step in [4 8] x0`, rename state 3 to `Hat`, and one matrix cell changed.
   Click Regenerate.
3. Save the Live Set, open a new empty Set, then reopen yours.
4. Check that everything came back: knob values, state names, matrix cell, rule in
   the menu, and the **same pattern** when you press play.
5. Right-click a knob → **Show Automation**. It should show your Long Name (for example
   "Density"), and you can draw automation for it.

If a knob value comes back but the JS seems to ignore it (for example the pattern
plays 16 steps while Steps shows 12), the `live.*` objects aren't sending their
restored values on load. Tell me, and I'll give you the fix: wiring
`live.thisdevice` to bang each control.

### Common problems

| What you see | Likely cause |
|---|---|
| Control moves but nothing happens | cord goes into the JS **right** inlet; it must go into the left one |
| Console: `unknown message 'xyz'` | typo in a prepend or message box text |
| Seed/Steps stop at 255 | Type is Int; switch to Float with Unit Style Int |
| Two controls share one automation name | duplicate Long Name; Max adds `[1]`, so rename it |
| UI doesn't update in unseeded mode | 6.1 step 5 (deferlow → refreshui) missing |
| Grid empty after reload | click your `loaded` box; if that fixes it, check the `live.thisdevice` → `loaded` cord |
