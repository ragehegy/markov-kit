# Controls

The device has three always-visible sections on the left (**Play**, **Feel**, **Pattern**)
and one panel on the right that shows **Drums**, **Rolls** or **Rules**: pick it with the
vertical tabs. Hover any control in Live to see the same help in the Info View.

<!-- screenshot: full device with the sections labelled (docs/assets/controls-overview.png) -->

Names in brackets are the parameter names you see in automation lanes and MIDI mapping.

## Play

| Control | Range (default) | What it does |
|---|---|---|
| Status line | | Version, whether the pattern is up to date, and the seed it was built from. |
| **New pattern** (New Seed) | button | Builds a new random pattern. |
| **Apply changes** (Regenerate) | button | Rebuilds the pattern with your latest edits. |
| **Reset** | button | Back to the factory state: default drums, chances, knobs, no rules. |
| **Lock pattern** (Seeded) | on/off (on) | On: the pattern repeats exactly. Off: a new pattern every loop; the status line shows each one's seed so you can keep it. |
| **Auto apply** (Auto Regen) | on/off (off) | On: every edit applies straight away. Off: edits wait for **Apply changes**. |
| **Steps** | 1 to 512 (16) | Length of the pattern. 16 steps at 1/16 = one bar of 4/4. |
| **Rate** | 1/4, 1/8, 1/16, 1/32 (1/16) | Length of one step. Follows Live's tempo. |
| **Seed** | 0 to 16,777,215 (1234) | The number the pattern is built from. Same seed and settings, same pattern. |

## Feel

These shape the groove **without** changing the chance table. Turn them back to 0 and the
table plays exactly as written.

| Control | Range (default) | What it does |
|---|---|---|
| **Busy** (Density) | -1 to 1 (0) | Right: busier (silence gets up to 8x less likely). Left: sparser (up to 8x more likely). Needs a drum marked as rest. |
| **Repeats** (Stickiness) | -1 to 1 (0) | Right: drums repeat themselves (up to 8x more likely). Left: drums change more often. |
| **Length** (Gate) | 0.05 to 1 (0.5) | Note length as a share of the step. |
| **Velocity** | 1 to 127 (100) | How hard each main hit plays. |

## Pattern

One line per drum: its name, then `x` = hit, `r` = hit with roll notes, `.` = another drum or
silence. Patterns longer than 32 steps show their first 32. **step** shows the step playing now.

## Drums page

The drums and the **chance table**: what's likely to play next.

| Control | What it does |
|---|---|
| **Drum** | The name. Rules use it, for example `Snare step % 4 == 2 x3`. Names must be different. |
| **Note** | The MIDI note it plays. Defaults match a Drum Rack: Kick 36, Snare 38, Hats 42, Perc 37. `-1` = silent. |
| **Rest** | Marks the drum that plays nothing (silence). Only one can be the rest. **Busy** works on it. |
| Chance table | **Row** = the drum playing now, **column** = the drum on the next step. A bigger number = more likely. Rows don't need to add up to 1; the device scales them. |
| **Drums** (States), 2 to 8 (5) | How many drums. Added drums are Tom, Ride and Clap, each with an equal share of every row. |
| **Start**, 1 to 8 (1) | Which drum plays on the first step. Its name shows next to the box. |
| **Even out rows** (Normalize) | Scales every row to add up to 1, keeping the balance between its numbers. |

[Markov basics](../concepts/MARKOV_BASICS.md) explains the chance table with a worked example.

## Rolls page

A roll adds quick extra hits after a drum, like a drag or flam. Rolls never change which
drums play.

| Control | Range (default) | What it does |
|---|---|---|
| One dial per drum (Roll 1 to Roll 8) | 0 to 1 (0) | Chance that a hit on that drum gets roll notes. 1 = every time. The rest never rolls. |
| **Hits** (Roll Count) | 1 to 4 (1) | How many extra hits follow. |
| **Where** (Roll Offset) | 0 to 0.95 (0.5) | Where in the step they start. 0.5 = halfway. More hits spread from there to the end of the step. |
| **Volume** (Roll Velocity) | 0.05 to 1 (0.55) | Roll hits' loudness as a share of **Velocity**. |

## Rules page

| Control | What it does |
|---|---|
| Rule box | Type a rule, press **Return**. See [Rules](RULES.md). Two examples are printed below it. |
| Menu | Your rules. Pick one to select it. |
| **Remove** | Deletes the selected rule. |
| **Clear all** | Deletes every rule. |
