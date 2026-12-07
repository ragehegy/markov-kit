# Seed Runner: design brief for v0.2.0 additions

## Prompt to paste into the design session

> You're a product designer who knows music software, especially Ableton Live's own devices.
> Below is a brief for new features in **Seed Runner**, a drum-pattern generator that lives
> inside Ableton Live. The device already has a finished design (screenshots attached). Add the
> new features to it: decide where each one goes, how it looks in every state, and the exact
> wording. Keep the existing layout, sizes and look unless a change is clearly needed, and
> say why if you change something. Respect the hard limits. Deliver what's asked in "What we
> need back".

Attach these images from the repository when you paste the prompt:
`docs/assets/controls-overview.png`, `docs/assets/rules-page.png`,
`docs/assets/quick-start-device.png`, `docs/assets/hero.gif`.

---

## 1. What it is (short)

Seed Runner is a **drum pattern generator**. It sits in front of a drum instrument in Ableton
Live and plays drum patterns in time with the song. The user shapes the *habits* of the groove
(which drum tends to follow which, how busy, which steps to favour) instead of programming
every hit. Every pattern comes from a **seed** number: the same seed and settings always give
the same pattern.

## 2. The current design (shipped in v0.1.0)

| Area | Width | Contents |
|---|---|---|
| **Core strip** (always visible) | 176 px | *Generate* column: big **New** button, **Seed** number, **Lock**, **Apply** (lights up orange when edits wait) + **Auto**, **Steps**, **Rate**. *Feel* column: **Busy**, **Repeats**, **Length**, **Velocity** knobs; **Pattern** and **Edit** buttons that fold out the panels below. |
| **Pattern** (fold-out) | 213 px | Drawn grid: one row per drum in its colour, one cell per step, step numbers from 1, the playing step highlighted, roll marks. Dims while edits wait for Apply. On the Rules tab, rings show the selected rule's steps. |
| **Editor** (fold-out) | 281 px | Tabs **Chance / Rolls / Rules / Drums**. Chance: one stacked bar per drum, drag to edit. Rolls: one vertical slider per drum + Hits, Where, Volume. Rules: rule list + editor. Drums: name, note, rest, start drum, drum count, Reset. |

Full width with both panels open: 670 px. Height: 169 px.

Colours today: Live's dark theme only. Orange accent for the main action and active states;
one colour per drum (7 hues, Rest is grey); red for "never" in rules.

## 3. Hard limits (non-negotiable)

1. **Height 169 px**, fixed; nothing scrolls vertically.
2. **Width:** the core strip stays 176 px and must keep working on its own (panels closed).
   The fold-outs may grow only with a good reason; the total stays at or under 670 px.
3. **Look of Ableton Live:** flat, compact, small type (about 9 to 11 px), no decoration.
4. **Building blocks:** knobs, sliders, buttons and toggles (on/off or momentary), number
   boxes, drop-downs, tabs and segmented switches, text labels, lists, and custom drawn
   clickable areas. Click, drag, scroll, double-click. **No pop-up windows or hover menus**
   inside the device; messages have to appear inside the device itself.
5. **Hover help:** Live's Info View explains any control on mouse-over, so labels can be short.
6. **Hardware:** some controls appear on Ableton Push and controllers in **banks of 8**, with
   short names.

## 4. The new features

### A. Clip output (the main one)

Today the device **plays** its pattern live. The new option writes the pattern into a Live
**clip** (the notes Live shows in its clip editor), so the user can edit it by hand, arrange
it, or keep it after removing the device.

| Function | Kind | Values (default) | Frequency |
|---|---|---|---|
| **Play / Clip**: how the pattern is used | two-way switch | Play (default) / Clip | low (set per track) |
| **Write**: put the current pattern into a clip | momentary action | | high while in Clip mode |

How it behaves (the design should make this understandable at a glance):

1. In **Play** mode the device plays the pattern, as today. Write is not available.
2. In **Clip** mode the device is **silent**; the clip plays the notes. The user still shapes
   the pattern as usual (New, knobs, rules, Apply); nothing is written until they press Write.
3. The user selects a **clip slot** in Live (an existing clip or an empty slot) on the same
   track, then presses **Write**:
   - **Existing clip:** only the drum notes are replaced; anything else the user played into
     the clip stays. If the clip is shorter than the pattern, it gets longer to fit. If it's
     longer, only the pattern's length at the start is replaced.
   - **Empty slot:** a new clip is created, named after the seed (for example "Runner 1234").
   - **Nothing selected:** a new clip is created in the first empty slot.
4. Write can be repeated as often as wanted; Live's Undo takes back a Write.

Feedback the user needs (inside the device, no pop-ups):

| Situation | Message idea (wording is yours) |
|---|---|
| Write succeeded into an existing clip | "Written to Runner 1234" |
| Write created a new clip | "New clip: Runner 1234" |
| The clip was lengthened | "Clip lengthened to 2 bars" |
| A clip on another track is selected | "Select a clip on this track" |
| Clip mode on but the user hasn't written yet | a hint that nothing is in the clip yet |

The **Pattern** view still shows the pattern in Clip mode; it should be clear whether what it
shows has been written to the clip yet or has changed since the last Write.

### B. Follow Live's theme (light and dark)

The device must look right in Live's light themes as well as dark ones. Today every colour is
fixed for the dark theme. We need a palette for both, by role:

- backgrounds (device, panels, drawn areas), text (normal, dim, selected), borders;
- accent (New, active toggles, Apply waiting, playing step number);
- the **7 drum colours + Rest grey** (must stay distinguishable from each other and readable
  on both backgrounds, also for common colour blindness);
- rule rings: boost (accent) and weaken / never (red);
- dimmed state (edits waiting), Seed while unlocked, the playhead column.

### C. Push and controller banks

Two banks of 8 controls, in a useful order, with short names (Push shows about 8 characters):

- **Main:** the controls people reach for while playing.
- **Rolls:** the roll controls.

Controls available as parameters: New, Seed, Lock, Apply, Auto, Steps, Rate, Busy, Repeats,
Length, Velocity, Drums (count), Reset, Even out, Roll 1 to Roll 8 (one per drum), Hits,
Where, Volume, and the new Play / Clip and Write. The rest (chances, rules, drum names and
notes) aren't parameters and can't be on Push.

### D. Roll amounts in percent

The roll sliders on the Rolls tab show 0 to 1 today. Show them as **0 to 100 %**. Decide where
the value reads (under the slider, on hover only, or both) without crowding the drum names.

## 5. How things affect each other

- Play / Clip changes what **Write** and **Lock** mean: in Clip mode, with Lock off, the
  pattern keeps changing every loop, and Write takes whatever is showing at that moment.
- In Clip mode, edits still light up **Apply** as today; Write uses the applied pattern.
- The drum colours appear in the pattern view, the chance bars, the roll sliders, the rule
  list and the Drums tab: a theme change affects all of them.
- Push banks show the same names as the device; renaming a control renames it on Push.

## 6. What we need back

1. **Placement** of Play / Clip and Write (and their feedback) in the existing layout, with a
   **wireframe at real scale** for the core strip and any panel that changes.
2. **Every state:** Play mode; Clip mode before the first Write; after a Write; pattern
   changed since the last Write; each feedback message; the "wrong track" case.
3. **Light and dark palettes** by role (section 4B), with the drum colours for each.
4. **The two Push banks**: 8 controls each, in order, with their short names.
5. **Roll percent** display, with an example.
6. **Label wording** for every new or changed label, and any wording you'd change elsewhere.
7. **Open questions** or trade-offs you want decided.

We'll adapt the result to what Live can build; small adjustments may follow.
