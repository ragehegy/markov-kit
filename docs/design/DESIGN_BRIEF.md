# Seed Runner: UI design brief

## Prompt to paste into the design session

> You're a product designer who knows music software, especially Ableton Live's own devices.
> Below is a brief for **Seed Runner**, a drum-pattern generator that lives inside Ableton Live.
> It works today but its interface is a grid of boxes added one by one. Design a new interface
> from scratch: decide the structure, grouping, hierarchy, which controls are always visible
> and which are tucked away, and how a musician moves through it. Use patterns from Ableton's
> devices and modern music UIs where they fit. You're free to change *how* a function is
> presented or operated (for example, replacing typed text with something visual), as long
> as every function in the brief stays reachable. Don't copy the current layout. Respect the
> hard limits. Deliver what's asked in "What we need back".

---

## 1. What it is

Seed Runner is a **drum pattern generator**. It sits in front of a drum instrument in Ableton
Live and plays drum patterns in time with the song. Instead of programming each hit, the user
shapes the *habits* of the groove: after a kick, how likely is a snare? How busy should it be?
Should drums repeat? The device then plays a pattern that follows those habits.

Every pattern comes from a **seed** number: the same seed with the same settings always gives
the same pattern, so users can explore, find a groove they like, and get it back later.

## 2. Who uses it

| User | Wants | Visits |
|---|---|---|
| Producer / beatmaker (main audience) | A good groove fast, then nudge its feel. Doesn't want to read a manual. | New pattern, feel knobs, the pattern itself |
| Live power user | Automate it, map it to a controller, record its output | Everything that can be automated |
| Sound designer / tinkerer | Fine control over which drum follows which, and on which steps | The chance table, rules, rolls |

Most sessions: drop it in, press play, hit "new pattern" a few times, turn two or three feel
knobs, maybe lock a seed. Deeper editing is occasional.

## 3. Hard limits (non-negotiable)

1. **Height: 169 pixels**, fixed. Every Ableton device in the device chain is this tall.
   Nothing can scroll vertically.
2. **Width: as narrow as possible.** It shares a horizontal chain with other devices (the drum
   instrument, effects). Ableton's own devices are typically 200 to 600 px wide. The current
   design is about 1000 px; less is better. Showing only part of the controls at a time
   (pages, tabs, an expand/collapse toggle, a focused editor area) is allowed and encouraged.
3. **Look and feel of Ableton Live:** flat, compact, small type (about 9 to 11 px), no
   decoration. Colors follow the user's Live theme (light or dark), so design with Live's own
   palette roles: background, panel, text, accent/highlight, inactive.
4. **Building blocks available** (what Ableton devices are made of): rotary knobs with a
   value readout, sliders (horizontal or vertical), on/off buttons and toggles, momentary
   buttons, number boxes (click and drag or type), drop-down menus, tab bars / segmented
   switches, text labels, short text input fields, lists, and custom drawn areas (grids,
   graphs, step displays) that can be clickable. Mouse interaction: click, drag, scroll,
   double-click. No hover menus or pop-up windows inside the device.
5. **Hover help exists:** Live shows a description of any control in its Info View when the
   mouse is over it. Labels can be short; they don't have to explain everything.
6. **Hardware:** some controls are shown on Ableton Push and controllers in banks of **8**.
   Grouping the most useful 8 together is a bonus, not a must.

## 4. The functions

Grouped by what they do, not by where they sit today. "Frequency" = how often a typical user
touches it.

### A. Generate and keep a pattern

| Function | Kind of control | Values (default) | Frequency |
|---|---|---|---|
| **New pattern**: build a new random pattern | momentary action | | very high |
| **Seed**: the number the pattern came from; typing one recalls a pattern | number | 0 to 16,777,215 (1234) | medium (read often, typed sometimes) |
| **Lock pattern**: on = the pattern repeats; off = a new pattern every loop | on/off | on | medium |
| **Apply changes**: rebuild the pattern after edits | momentary action | | high when auto apply is off |
| **Auto apply**: edits rebuild the pattern immediately | on/off | off | low (set once) |
| **Reset**: back to factory settings | momentary action | | rare |

### B. Timing

| Function | Kind | Values (default) | Frequency |
|---|---|---|---|
| **Steps**: pattern length | number | 1 to 512 (16) | medium |
| **Rate**: length of one step | choice | 1/4, 1/8, 1/16, 1/32 (1/16) | low |

### C. Feel (shape the groove without editing details)

| Function | Kind | Values (default) | Frequency |
|---|---|---|---|
| **Busy**: sparser to busier (more or less silence) | bipolar knob/slider | -1 to +1 (0, centre = neutral) | high |
| **Repeats**: drums change often vs. repeat themselves | bipolar | -1 to +1 (0) | high |
| **Length**: how long each note is | knob | 5% to 100% of a step (50%) | medium |
| **Velocity**: how hard hits play | number/knob | 1 to 127 (100) | medium |

### D. The drums

The pattern uses **2 to 8 drums** (default 5: Kick, Snare, Hats, Perc, Rest). Each drum has:

| Property | Kind | Notes |
|---|---|---|
| **Name** | short text | Used to refer to the drum elsewhere (rules). Must be unique. |
| **Note** | number (or "off") | Which pad/sound it triggers. Defaults match standard drum kits. |
| **Rest** | one-of-many flag | Exactly zero or one drum is "the silence". Busy works on it. |

Plus: **number of drums** (2 to 8; adding one gives it an even share of everything) and
**start drum** (which drum plays first).

### E. The chance table (the core of the device)

For every drum, a set of chances for **which drum comes next**. With N drums that's an
N x N table of numbers (up to 8 x 8 = 64 values, each 0 to about 1). Reading a row: "after
a Kick: 5% kick, 20% snare, 25% hats, 20% perc, 30% silence." Each row is scaled to 100%
automatically, so only the balance within a row matters. An **Even out rows** action
writes the scaled values back.

This is the most powerful and least friendly part. Today it's a grid of 64 number boxes.
Users need to see the balance of a row at a glance and nudge it. They rarely care about
exact decimals.

### F. Rolls (quick extra hits after a drum, like a drum roll or flam)

| Function | Kind | Values (default) |
|---|---|---|
| **Roll chance per drum** (one per drum, up to 8) | knob/slider each | 0 to 100% (0) |
| **Hits**: how many extra hits | small number | 1 to 4 (1) |
| **Where**: where in the step they start | knob | 0 to 95% of the step (50%) |
| **Volume**: loudness of extra hits | knob | 5% to 100% of the main hit (55%) |

Rolls never change *which* drums play, only add extra hits.

### G. Rules (make a drum more or less likely on chosen steps)

A list of up to 32 rules. Each rule = **one drum + a set of steps + a strength**:

- Steps are either a repeating pattern ("every 4th step, starting at step 0": every beat) or
  a list of specific steps ("steps 4 and 12").
- Strength from 0 (never on those steps) through 1 (no change) to 16 (very likely).
- Several rules can combine.

Today users **type rules as text** (`Kick step % 4 == 0 x16`) and pick one from a list to
delete it. That works for experts and is the biggest hurdle for everyone else. A visual way
to say "kick on the beats, no snare on step 1" is very welcome; the underlying model above
stays the same.

### H. What the device shows back (feedback)

| Information | Notes |
|---|---|
| **The pattern**: which drum plays on each step | Drums x steps (16 by default, up to 512). Also shows which hits get rolls. Currently a text preview of up to 32 steps. |
| **Playhead**: the step playing now | Moves in time with the music. |
| **Status**: up to date or "changed, apply needed", and the seed that made the current pattern | Matters most when Lock pattern is off (the seed changes every loop, users want to catch a good one). |
| **Version** | Small, unobtrusive. |

## 5. How things affect each other

- **Number of drums** changes the size of the chance table, the number of roll controls, the
  rows in the pattern view, and which drums rules can name.
- **Drum names** appear everywhere a drum is shown: chance table rows and columns, roll
  controls, pattern rows, rules.
- **Busy** only does something if one drum is marked as Rest.
- **Lock pattern off** means the seed and pattern change every loop on their own; the user
  needs to see the current seed to keep a good one (turn Lock on, type that seed).
- **Apply changes** is only needed when Auto apply is off. Edits to drums, chance table,
  Busy, Repeats, Steps, start drum, seed or rules leave the pattern "changed, not applied"
  until then. Roll settings, Length, Velocity and drum notes apply instantly.
- **New pattern** sets a new seed and rebuilds immediately.
- **Reset** restores everything (drums, table, rules, knobs).
- **Rules** refer to drums by name and to steps by number (0 to Steps-1); step 0 is always
  the start drum and can't be changed by rules.

## 6. What exists today (for context, not to copy)

About 1000 px wide: a left column with the generate/keep controls and timing, a "feel" block
with four knobs, a text pattern preview with drum names, and a right panel with tabs
switching between Drums (name/note/rest table + 8 x 8 number grid), Rolls (8 knobs + 3) and
Rules (text box, list, remove/clear buttons, two printed examples).

Known pain points:

1. Still wide; the chance table and the pattern preview take a lot of room.
2. The chance table is 64 small numbers: hard to read, hard to edit by feel.
3. Rules as typed text exclude most users.
4. The pattern preview is text; it can't show more than 32 steps and isn't interactive.
5. Hierarchy is flat: "new pattern" doesn't stand out as the main action.
6. Too many small labels; it reads like a form, not an instrument.

## 7. References worth looking at

Ableton Live 11's own devices and Max for Live devices show how much fits in 169 px:

- **Drum Rack** and **Simpler**: compact sample controls, a main display with surrounding
  knobs.
- **Arpeggiator**: a generator with style, rate, steps and feel controls in a narrow strip.
- **Beat Repeat**: probability ("chance") and timing controls for rhythmic variation.
- **Hybrid Reverb** and **Wavetable**: sections and tabs, an expand/collapse view that hides
  detail until needed.
- **Echo** and **Operator**: a central display with controls around it, details on demand.
- **Max for Live LFO, Shaper, Envelope Follower**: tight, single-purpose layouts with a
  drawn display.

Also useful: step sequencers and probability sequencers in other apps and hardware
(probability per step, lock/regenerate buttons, heat-map style grids), and how they show a
pattern as lit steps rather than text.

## 8. What we need back

1. **Two or three alternative structures**, each with a one-paragraph idea ("a central pattern
   display with feel knobs around it; deep editing in an expandable panel", for example) and
   a **recommendation**.
2. For the recommended one:
   - A **wireframe** at real scale (169 px tall, width stated), with every area labelled. ASCII,
     an image, or HTML/SVG are all fine.
   - **What's always visible vs. on demand** (pages, tabs, expand/collapse), and why.
   - **Each function from section 4 mapped to a control or interaction**, including any new
     ways to edit (for example dragging bars in the chance table, clicking steps to make
     rules).
   - **Label wording** for every visible label.
   - **States**: default, "changed, not applied", Lock pattern off (seed changing), fewer than
     8 drums, expanded/collapsed if used.
   - Approximate **sizes in pixels** for each area so it can be built.
3. **Open questions** or trade-offs you want decided.

We'll take that draft and adapt it to what Live can build; small adjustments may follow.
