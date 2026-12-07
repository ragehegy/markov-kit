# Design handoff for v0.2.0 (record)

Received from the design session on 2026-12-06, in answer to
[DESIGN_BRIEF_V0_2_0.md](DESIGN_BRIEF_V0_2_0.md). Mockup and prototype:
https://claude.ai/artifact/NoWbk1DSpigXanxCDTE5Kz#artboard-7f1f2b4c5a3c

How it maps onto Live 11 / Max 8.1, and what's still open, is in
[../build/V0_2_0_PLAN.md](../build/V0_2_0_PLAN.md) ("Design handoff: adaptations").
The text below is the handoff as received.

---

# Handoff: Seed Runner 0.2.0 — UI changes on top of v2

This file lists what changes from the v2 handoff (`README.md`). Anything not mentioned here stays as in v2.

Reference files in this folder:

- `Seed Runner 0.2.0.dc.html`: the page with every state, the palettes, the Push banks, the control system and the wireframe.
- `Seed Runner Device 0.2.0.dc.html`: the working prototype. Its props show every state: `output`, `status`, `target`, `dirty`, `theme`, `showPattern`, `expanded`, `tab`, `drums`.

The prototype's generator is a stand-in. Keep the real engine.

Device size is unchanged:

- **Height:** 169 px.
- **Widths:** 176 default, 388 with Pattern, 456 with Edit, 668 with both.

---

## 1. Control system (applies to every control)

### Sizes

| Size | Height | Text | Radius | Used for |
|---|---|---|---|---|
| L | 22 | 11 px bold | 2 | New only |
| M | 16 | 9 px | 1 | Generate column: Seed, Lock, Apply, Auto, Steps, Rate. Also the editor tab bar. |
| S | 14 | 9 px | 1 | Write, Clip, Pattern, Edit, and everything inside the editor |
| XS | 12 | 9 px | 1 | Table rows in the Drums tab, and the step strip |

- All text is 9 px regular, except New.
- Values in fields use 9 px mono, centred.
- Labels are 9 px in the dim colour, never bold.

### Kinds

| Kind | Off / rest | On | Pressed | Controls |
|---|---|---|---|---|
| primary | accent fill, dark text | – | light accent flash | New |
| action | control bg, normal text | "waiting": accent text + 1 px accent outline | accent flash (accent fill, dark text) | Write, Apply, Even out, Add, Delete, Clear, Reset, −, + |
| toggle | control bg, dim text | accent fill, dark text | – | Lock, Auto, Clip |
| view | control bg, dim text | selected grey, selected text | – | Pattern, Edit |
| segment | control bg, dim text | selected grey, selected text | – | Chance·Rolls·Rules·Drums, Size·Edge, Every·Steps |
| field | control bg, mono value | – | drag / type | Seed, Steps, Hits, Every, from, Name, Note |
| menu | field + ▼ | – | click | Rate, Drum |
| disabled | darker bg, inactive text | – | no flash | Write while Clip is off |

What the three states mean:

- **Accent fill:** a mode is on.
- **Selected grey:** a view or option is shown.
- **Accent outline:** the control needs a press.

### Spacing and widths

- **Gaps:**
  - 4 px between separate controls in a row.
  - 1 px inside a segmented switch.
  - 4 px between rows in the Generate column.
  - 5 px between rows in the editor.
- **Generate column, 68 px inside width:**
  - Full width: 68.
  - Label + field: 20 + 4 + 44 (Seed).
  - Two halves: 32 + 4 + 32 (Steps | Rate).
  - Action + toggle: 40 + 4 + 24 (Apply | Auto, Write | Clip).
- **Fixed S widths in the editor:**
  - 14: − and +
  - 24: Every and from
  - 32: Size, Edge and Hits
  - 40: Reset
  - 48: Even out
  - 84: the Drum menu
  - Every other S control fills its row equally.
- **Padding:** 3 px left and right inside text controls.

---

## 2. Default device layout (176 × 169)

Positions are x, y and w × h in px, inside the device.

### Generate column (x 0–84, padding 6 top/bottom, 8 left/right)

| Element | Rect | Class | Notes |
|---|---|---|---|
| New | 8,6 · 68×22 | L primary | Was 30 px tall |
| Seed label | 8,32 · 20×16 | label | |
| Seed | 32,32 · 44×16 | M field | Value centred (was right-aligned and touching the label) |
| Lock | 8,52 · 68×16 | M toggle | No longer greyed in Clip |
| Apply / Auto | 8,72 · 40×16 / 52,72 · 24×16 | M action / M toggle | |
| Steps / Rate labels | 8,92 / 44,92 · 32×9 | label | |
| Steps / Rate | 8,103 / 44,103 · 32×16 | M field / M menu | |
| Message | 8,125 · 68×20 | text | Up to 2 lines, text centred vertically (see §3) |
| Write | 8,149 · 40×14 | S action | New |
| Clip | 52,149 · 24×14 | S toggle | New; replaces the v2 Play \| Clip tab |

Separator at x 84, 1 px.

### Feel column (x 85–176, padding 4 top, 2 left/right, 6 bottom)

- **Knobs:** the 2 × 2 grid (cells 43 × 56) is centred in the space above the footer.
- **Footer** at y 149, S height: Pattern | Edit, two view buttons of equal width with a 4 px gap.
  - Hover and Info View text, Pattern: "Show or hide the pattern view: the steps the device plays, with the playhead and roll marks."
  - Hover and Info View text, Edit: "Show or hide the editor: chance table, rolls, rules and drums."

### Pattern view

- **Drum rows:** 11 px tall each, the height of their 9 px names (was 18 px). Rows are centred in the view.
- **Step-number line:** stays 9 px, with 8 px numbers.
- **Not written to the clip:** in Clip mode, a 1 px accent frame goes around the whole view.
- **Rule rings:** boost (strength ≥ 1) is a 1 px solid accent ring. Weaker or never (strength < 1) is a 1 px **dashed** ring in the high-contrast text colour. No more red.

### Editor

Same structure as v2, with the sizes from §1 (tab bar M, everything else S, tables XS).

**Rolls tab:**

- A new 10 px header line, **Roll chance %**, sits above the sliders.
- Each slider shows a whole number from 0 to 100, with no % sign. It's a live.slider with unit style Custom "%d", range 0–100.
- Info View text: "Roll chance for <drum>: n %".
- Drum names stay 4 letters.

**Version label:** v0.2.0.

---

## 3. Clip output

**The Clip toggle:**

- **Default:** off. Off means Play, the behaviour of earlier versions.
- **Off (Play):** the device plays the pattern live. Write is disabled: dim, with no flash. The message line is hidden.
- **On (Clip):** the device is silent. The user still shapes the pattern (New, knobs, rules, Apply) and presses Write to put it into a Live clip.
- **Lock:** works in both modes. With Lock off in Clip mode, Write takes the pattern showing at that moment.

**Write target:** the clip slot selected in Live, on the same track as the device.

| Selection | Result | Message |
|---|---|---|
| A clip on this track, at least as long as the pattern | Only the notes at the drums' pitches are replaced, from the clip start to the pattern's length. Other notes stay, and so does anything after the pattern's length. | Written to clip |
| A clip on this track, shorter than the pattern | The clip is lengthened to fit, then written as above. | Clip lengthened |
| An empty slot on this track, or nothing selected | A new clip, named after the seed (for example "Runner 1234"). | New clip created |
| A clip or slot on another track | Nothing is written. | Select a clip on this track |

- "The drums' pitches" means the Note of every drum that isn't Rest or "off".
- Write can be pressed again at any time.
- Live's Undo takes a Write back.
- Write writes the pattern showing. Pending edits that haven't been applied are not included.

**Write button states (in Clip mode):**

- **Accent text and outline (waiting):** the clip doesn't match the pattern showing. This covers nothing written yet, and any change since the last Write, including instant controls (Length, Velocity, rolls, drum notes).
- **Plain text:** the last Write matches the pattern showing.
- **Accent flash when pressed:** same as New and every other action.

**Message line (above Write):**

- One area of 68 × 20 px, up to two lines, text centred vertically.
- **Colours:**
  - Dim: Nothing written yet.
  - Normal text: the outcome of the last Write.
  - Accent text: Select a clip on this track.
- **After a Write:** it shows that Write's outcome.
- **When it clears:** as soon as anything changes:
  - any parameter
  - the pattern (New, Apply, Auto, Lock-off loops)
  - the chance table, rules or drums
  - turning Clip off

  After that the line stays empty. The Write outline and the pattern frame show that the clip is behind.
- **Before the first Write in Clip mode:** it shows **Nothing written yet**, which clears only with a Write.
- **Hidden** while Clip is off.
- **Not stored with the set:** a reopened set starts at "Nothing written yet".

**Info View texts:**

- **Clip:** "Off: the device plays the pattern. On: the device is silent; press Write to put the pattern into a clip."
- **Write:** "Write the pattern into the clip selected on this track. Only the drums' notes are replaced, and a shorter clip is lengthened. On an empty slot, a new clip is made. Live's Undo takes it back."

---

## 4. Follow Live's theme (light and dark)

- **Stock live.\* objects:** follow the theme by themselves.
- **Custom-drawn parts** (pattern view, step strip, chance bars, rules list): take each role's colour from Live's theme. The hex values below are the prototype's stand-ins for those roles.
- **Drum colours:** the only fixed colours, with one set per theme. Choose the set by how light Live's background is.

### UI roles

| Role | Dark | Light |
|---|---|---|
| Device background | #2f2f2f | #d0d0d0 |
| Display background (pattern, bars, lists) | #191919 | #f4f4f4 |
| Control background | #1c1c1c | #e8e8e8 |
| Empty step / beat step | #212121 / #282828 | #e0e0e0 / #d4d4d4 |
| Text, normal | #d2d2d2 | #1d1d1d |
| Text, dim (labels, "Nothing written yet") | #9a9a9a | #555555 |
| Text, selected, on selected grey | #ffffff on #5a5a5a | #000000 on #a8a8a8 |
| Text, inactive (Apply up to date, Write disabled) | #5f5f5f | #8a8a8a |
| Separators / title-bar line | #232323 / #151515 | #b0b0b0 / #9a9a9a |
| Accent fill (New, toggles on, pressed flash) | #ff9c3a, text #161616 | #ff9c3a, text #161616 |
| Accent line (knob arcs, outlines, rings, pattern frame) | #ff9c3a | #a85200 |
| Accent text (waiting, seed unlocked, playhead number, warning message) | #ff9c3a | #8a3c00 |
| Disabled bg / text (Write while Clip is off) | #262626 / #5f5f5f | #dadada / #9a9a9a |
| Playhead column / ring on a hit | #3a3a3a / white 90 % | #c6c6c6 / black 85 % |
| Rule ring, boost | solid accent line | solid accent line |
| Rule ring, never / weaker | dashed #e8e8e8 | dashed #000000 |
| Dimmed state (changed, not applied) | pattern at 50 % opacity | same |

### Drum colours

These are fixed. The letter colour is for the letters drawn inside the chance bars.

| Drum | Dark (letter) | Light (letter) |
|---|---|---|
| Kick | #e0707f (dark) | #c0505f (white) |
| Snare | #ddcc77 (dark) | #8f7f1f (dark) |
| Hats | #7fb03a (dark) | #117733 (white) |
| Perc | #88ccee (dark) | #2a8ab8 (dark) |
| Tom | #8a7ae6 (dark) | #332288 (white) |
| Clap | #d060a8 (dark) | #99307a (white) |
| Ride | #2fb8b0 (dark) | #177f70 (white) |
| Rest | #6b6b6b (white "–") | #b0b0b0 (dark "–") |

How the colours were chosen and checked:

- They are based on a colour-blind-safe set.
- Each drum is at least 3.5:1 against the display background.
- Each letter is at least 4.5:1 against its segment.
- Colour is never the only cue: pattern rows are labelled, chance segments carry a letter, and roll and rule items carry names.

---

## 5. Push banks

Two banks of 8, in encoder order, with short names of 8 characters or fewer.

- **Main:** New · Lock · Busy · Repeats · Length · Velocity · Apply · Write
- **Rolls:** Roll 1 · Roll 2 · Roll 3 · Roll 4 · Roll 5 · Hits · Where · Roll Vol

How they behave:

- Roll n follows drum n. With the default 5 drums, Roll 5 has no drum.
- "Roll Vol" is the Push short name for Volume. On the device the label stays "Volume".
- Write does nothing on Push while Clip is off.

Not in a bank: Seed, Auto, Steps, Rate, Drums, Reset, Even out, Roll 6–8, Clip. They remain automatable and mappable.

---

## 6. Parameter list changes

- **Output:** now the **Clip** toggle, default off. It was the Play \| Clip tab, default Clip. It stays Automated and Stored.
- **Write:** new. Momentary.
- **Roll 1–8:** range is 0–100 with unit style "%d". Was 0–1.
- **Stored only:** Pattern and Edit. They are still not automatable.
