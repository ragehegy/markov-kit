# Controls

Seed Runner opens as a narrow strip with two columns, **Generate** and **Feel**. Two buttons at the
bottom fold out more:

- **Pattern** shows the pattern view: every note's hits, step by step.
- **Edit** shows the editor, with three tabs: **Chance**, **Rules** and **Map**.

Hover any control in Live to see the same help in the Info View. The names below are the ones
Live shows in automation lanes and MIDI mapping, and on Push for the controls in its three banks
(Main, Rolls and Clip).

![Seed Runner with Pattern and Edit open, on the Chance tab](../assets/controls-overview.png)

## Generate

| Control | Range (default) | What it does |
|---|---|---|
| **New** | button | Builds a new random pattern from a new seed. |
| **Seed** | 0 to 16,777,215 (1234) | The number the pattern is built from. Same seed and settings, same pattern. Turns orange while **Lock** is off and shows each new loop's seed. |
| **Lock** | on/off (on) | On: the pattern repeats exactly. Off: a new pattern every loop. Turning Lock back on keeps the one playing. While **Clip** is on, the pattern holds still either way. |
| **Apply** | button | Rebuilds the pattern with your latest edits. It lights up orange while edits are waiting. |
| **Auto** | on/off (off) | On: every edit applies straight away. Off: edits wait for **Apply**. |
| **Steps** | 1 to 512 (16) | Length of the pattern. 16 steps at 1/16 = one bar of 4/4. |
| **Rate** | 1/4, 1/8, 1/16, 1/32 (1/16) | Length of one step. Follows Live's tempo. |
| **Clip** | on/off (off) | Off: the device plays the pattern. On: the device is silent and the pattern goes into a clip, once you press **Write**. Turning Clip off stops the writing; the notes stay in the clip. With **Lock** off, the pattern holds still while Clip is on; press **New** for another. |
| **Write** | button | Only while **Clip** is on. Press it once to start: the pattern goes into the clip selected on this track, or into a new clip named after the seed ("Runner 1234") on an empty slot. From then on, every change you hear in the pattern goes into that clip by itself. Write has an orange outline while it waits for you: nothing is written yet, or you selected another clip. |

**What happens to your own notes.** Seed Runner only adds its notes to the clip, and only takes
out notes it wrote itself:

- Notes you drew or recorded stay, at any pitch. Where one of them already sits on the same
  pitch and time, the device leaves its own note out. It also leaves one out where it would
  start inside a longer note of yours, and ends it early where yours begins.
- Move or edit a note the device wrote and it's yours from then on.
- Delete one and it comes back with the next change, if the pattern still plays it there.
- Only the pitches on the **Map** tab are written.

**When it writes.**

- Selecting another clip doesn't move the writing. Press **Write** to move it there.
- Edits that wait for **Apply** reach the clip when you press Apply.
- Turning **Clip** on again, or opening a saved Set, writes nothing until you press **Write**.
- Live's **Undo** takes a write back. The device leaves the clip like that until the next change
  or **Write**.
- A shorter clip is lengthened. A clip Write made shrinks again when the pattern gets shorter,
  unless you changed its length by hand. A loop you shorten by hand stays until the pattern's
  length changes or you press Write.

The line above **Write** says where you are: "Press Write to start", "Live in" and the clip's
name, or what went wrong: "Select a clip on this track", "No empty slot on this track" or
"Write failed".

## Feel

These shape the groove **without** changing the chances on the Chance page. Turn them back to 0
and the chances play exactly as set.

| Control | Range (default) | What it does |
|---|---|---|
| **Busy** | -1 to 1 (0) | Right: busier (silence gets up to 8x less likely). Left: sparser (up to 8x more likely). Needs a note marked as Rest. |
| **Repeats** | -1 to 1 (0) | Right: notes repeat themselves (up to 8x more likely). Left: notes change more often. |
| **Length** | 0.05 to 1 (0.5) | Note length as a share of the step. Applies instantly. |
| **Velocity** | 1 to 127 (100) | How hard each main hit plays. Applies instantly. |
| **Pattern**, **Edit** | on/off | Fold the pattern view and the editor out or in. Saved with the Set, not automatable. |

## Pattern

One row per note (Rest isn't shown), one cell per step, numbered from 1.

- A coloured cell is a hit, in the note's colour. A dark notch on its right edge means the hit rolls.
- The lighter column is the step playing now; its number turns orange.
- Patterns longer than 32 steps show 32 at a time, following the playhead.
- The whole view dims while edits wait for **Apply**.
- On the **Rules** tab, rings mark the selected rule's steps and clicks edit the rule. See [Rules](RULES.md).

## Chance tab

**Plays after…**: what's likely to play **next**. One bar per note: the row names down the left
are the note **playing now**, and each bar shows which note **plays next**. The bar for Kick
shows how likely each note is to follow a Kick. A wider segment = more likely.
Segments show the note's initial when there's room (`–` = Rest).

| Control | What it does |
|---|---|
| Click a bar | Selects it. The line at the bottom reads its chances in percent: `After Kick: K 5 S 20 ...` |
| Drag a segment | Changes that chance. Sent when you let go. |
| **Size** / **Edge** | One button, click to switch. **Size** (orange): dragging a segment makes it bigger or smaller and the rest of the bar rescales. **Edge** (blue): dragging moves the border between that segment and the next; only those two change. |
| **Normalize** | Makes each row add up to 100 %, keeping its proportions. |
| **Copy**, **Paste** | Copy the whole chance table, then paste it into another Seed Runner in the same Live Set. Paste stays dark until something is copied, and only takes a table with the same number of notes. The line at the bottom says what happened (`Table copied (5 notes)`, `Table pasted`, or why it can't paste). |

[Markov basics](../concepts/MARKOV_BASICS.md) explains these chances with a worked example.

## Rules tab

Make a note more or less likely on chosen steps: a list of rules and an editor for the selected
one. Everything is explained in [Rules](RULES.md).

| Control | What it does |
|---|---|
| List | Your rules, for example `Kick · every 4 · ×16`. Click one to edit it. |
| **Add**, **Delete**, **Clear** | Add a rule, delete the selected one, delete them all. |
| **◀ ▶** | The rule's note. |
| **Every** \| **Steps** | Every Nth step, or exactly the steps switched on in the strip. Drag the Every and from numbers, or click one, type a number and press Enter. |
| Strip | Steps 1 to 16 (more pages for longer patterns). Click to switch a step on or off. Step 1 is locked. |
| **Strength** | Never ... No change (the tick) ... ×16. |

## Map tab

![The Map tab: notes named after the Garage Kit's pads, with Follow Rack on](../assets/map-page.png)

| Control | What it does |
|---|---|
| Colour | The note's colour, used in the pattern view. Rest is grey. |
| **Name** | The note's name. Click it, type and press Enter. Rules use it. Names must be different. |
| **Note** | The MIDI note it plays, with Live's note name next to it. Defaults match a Drum Rack: Kick 36 (C1), Snare 38, Hats 42, Perc 37. `-1` = silent. With a Drum Rack after the device, each note follows the pad whose name matches (see below). |
| **Roll %** (Roll 1 to Roll 8) | 0 to 100 % (0). Chance that a hit on that note gets quick extra hits after it. 100 % = every time. Rest has none. A knob belongs to its note: after you remove a note above, Roll 3 can sit in row 2, and its automation still moves the same note. |
| **Type** | Click to move on: Normal, **Rest** (blue), **Start** (orange), Normal. Rest plays nothing (silence); at most one note is the rest, and **Busy** works on it. Start plays on step 1; one note always is. A click takes the type from the note that has it, and clicking on gives it back, so three clicks change nothing. |
| **×** | Removes the note, with its chances, roll and rules. If it was Start, Start moves to the first note. Rest has no ×, and no note has one when only two are left. |
| **Notes**, 2 to 8 (5) | How many notes. Added notes are Tom, Ride and Clap, each with an equal share of every bar. Lowering it drops the last note. |
| **Follow Rack** (on) | On: each note takes its pitch from the Drum Rack after the device (see below). A note that found no pad keeps its pitch and its Note shows dim. Off: notes stay where you set them. Saved with the Set and presets. |
| **Reset** | Back to the factory state: default notes, chances and knobs, no rules. |

**Rolls.** A roll adds quick extra hits after a note, like a drag or flam. Rolls never change
which notes play. Each note's **Roll %** sets how often; the three knobs on the right shape the
rolls of every note:

| Control | Range (default) | What it does |
|---|---|---|
| **Hits** | 1 to 4 (1) | How many extra hits follow. |
| **Where** | 0 to 0.95 (0.5) | Where in the step they start. 0.5 = halfway. More hits spread from there to the end of the step. |
| **Volume** | 0.05 to 1 (0.55) | Roll hits' loudness as a share of **Velocity**. |

**Notes follow your Drum Rack.** Put Seed Runner before a Drum Rack on the same track and each
note goes to the pad whose name matches: Kick finds "Kick 808", "BD" or "Bassdrum",
Hats prefers a closed hat. A new device does this when it loads; a saved Set keeps its notes.
Swapping the kit, adding or removing a pad, or dropping a new sample on a pad maps the notes
again, and so does **Reset**. When you move a note to another pad on the Map tab, it takes that
pad's name once you let go: Snare on the Clap pad becomes Clap, and its rules follow. A name you
typed yourself stays, unless the pad is of the same kind. On an empty pad, without a Drum Rack or
with **Follow Rack** off, the name doesn't change. Notes you set by hand change when the kit
changes, unless **Follow Rack** is off. Turning it back on maps every note again by name. The
pattern itself never changes.

The device's version shows in the bottom-right corner of the Map tab.
