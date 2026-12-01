# Controls

Every control, left to right as they sit on the device. Hover any control in Live to see
the same help in the Info View.

<!-- screenshot: full device with the sections labelled (docs/assets/controls-overview.png) -->

## State table (left)

A **state** is one drum sound the pattern can play. You get up to 8.

| Column | What it does |
|---|---|
| **State** | The name. Rules use it, for example `Snare step % 4 == 2 x3`. Names must be different from each other. |
| **note** | The MIDI note this state plays. Defaults match a Drum Rack: Kick 36, Snare 38, Hats 42, Perc 37. Set `-1` for silence. |
| **rest** | Marks the state that plays nothing. Only one state can be the rest. **Density** works by changing how likely the rest is. |

## Transition matrix (middle)

The heart of the device. **Row** = the drum playing now. **Column** = the drum on the next
step. Each number is how likely that move is.

Example: in the Kick row, a bigger number under Snare means "after a kick, a snare is more
likely." Rows don't have to add up to exactly 1: the device scales each row when it builds
the pattern. **row sum** shows the total; **Normalize** scales every row to 1 without
changing the balance.

[Markov basics](../concepts/MARKOV_BASICS.md) explains this with a worked example.

## Pattern lanes

A preview of the current pattern, one line per drum: `x` = hit, `r` = hit with grace notes,
`.` = some other drum. The **step** box at the bottom shows the step playing now.

## Core

| Control | Range (default) | What it does |
|---|---|---|
| **Steps** | 1 to 512 (16) | Length of the pattern. 16 steps at 1/16 = one bar of 4/4. |
| **Seed** | 0 to 16,777,215 (1234) | The number the pattern is built from. Same seed and settings, same pattern. |
| **New Seed** | button | Picks a random seed and builds a new pattern. |
| **Regenerate** | button | Rebuilds the pattern after you change something. |
| **Seeded** | on/off (on) | On: the pattern repeats exactly. Off: a new pattern every loop (the status line shows each seed so you can keep one). |
| **Auto** | on/off (off) | On: every change rebuilds the pattern right away. |
| **States** | 2 to 8 (5) | How many drums the chain uses. Added states are Tom, Ride and Clap, each with an equal share of every row. |
| **Start** | 1 to 8 (1) | Which state plays on the first step. Its name shows next to the box. |
| **Rate** | 1/4, 1/8, 1/16, 1/32 (1/16) | Length of one step. Follows Live's tempo. |
| **Vel** | 1 to 127 (100) | How hard each main hit plays. |
| **Normalize** | button | Scales every matrix row so it adds up to 1. |
| **Reset** | button | Back to the factory state: default drums, matrix, knobs, no rules. |

## Macros

These shape the groove **without** changing the matrix. Turn them back to 0 and the matrix
plays exactly as written.

| Control | Range (default) | What it does |
|---|---|---|
| **Density** | -1 to 1 (0) | Right: busier (the rest gets up to 8x less likely). Left: sparser (the rest gets up to 8x more likely). Does nothing if no state is marked as rest. |
| **Sticky** (Stickiness) | -1 to 1 (0) | Right: drums repeat themselves (up to 8x more likely). Left: drums change more often. |
| **Gate** | 0.05 to 1 (0.5) | Note length as a share of the step. |

## Rolls (grace notes)

A roll adds quick extra hits after a main hit, like a drag or flam.

| Control | Range (default) | What it does |
|---|---|---|
| **Roll 1** to **Roll 8** | 0 to 1 (0) | Chance that a hit on state 1 to 8 (the row number in the table) gets grace notes. 1 = every time. The rest state never rolls. |
| **Count** (Roll Count) | 1 to 4 (1) | How many grace hits follow. |
| **Offset** (Roll Offset) | 0 to 0.95 (0.5) | Where in the step the grace hits start. 0.5 = halfway. With more than one hit, they spread from there to the end of the step. |
| **Roll Vel** | 0.05 to 1 (0.55) | Grace hit loudness as a share of **Vel**. |

Rolls never change which drums play. Turning a Roll knob only adds or removes grace notes.

## Step weights (rules)

| Control | What it does |
|---|---|
| Rule box | Type a rule, press **Return**. See [Rules](RULES.md). |
| Menu | Your rules. Pick one to select it. |
| **Remove** | Deletes the selected rule. |
| **Clear** | Deletes all rules. |
