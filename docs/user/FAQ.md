# FAQ

## Requirements

**What do I need?**
Live 11 Suite, or Live 11 Standard with the Max for Live add-on, on macOS. Max comes
with Live; you don't install it separately.

**Live 12? Windows?**
Not tested yet for v0.1.0. It may work, but if it doesn't, please open an issue on GitHub.

**Live Intro or Lite?**
No. They can't run Max for Live devices.

## No sound or wrong sound

**I press play and hear nothing.**
- Is Markov Kit on the same track as the instrument, to its **left** (in front)?
- Is Live's transport running? The device only plays while Live plays.
- Does the instrument have sounds on notes 36, 38, 42 and 37? Those are the default notes.
  A Drum Rack does. For other instruments, change the **Note** column in **Edit** > **Drums**.
- Is the device switched on (the orange button in its title bar)?

**One drum is silent.**
Its note may be `-1`, or there's no sound on that note in your Drum Rack. In the **Drums**
tab, check the **Note** column against your Drum Rack's pads.

**It plays the wrong drums.**
In the **Drums** tab, change each drum's **Note** to match your kit. Hover a pad in the Drum Rack to see its note.

## The pattern

**I changed something and nothing happened.**
Most edits wait: **Apply** lights up orange and the pattern view dims. Click **Apply**, or
turn on **Auto** so edits apply straight away.

**The pattern changes every loop.**
**Lock** is off (the Seed box is orange). Turn it on to keep the pattern that's playing.

**How do I get back a pattern I liked?**
Type its seed into **Seed** with the same settings. If you've changed the chances, rules
or the Busy and Repeats knobs since, the same seed gives a different pattern.

**I want the default back.**
**Edit** > **Drums** > **Reset**.

## Rules

**My rule does nothing.**
- Click **Apply** (or turn on **Auto**): rules wait like other edits.
- Its drum may have been renamed on the Drums page: pick the drum again with **◀ ▶**.
- Its only step may be step 1, which always plays the Start drum.
- A high strength makes a drum very likely, not certain: see
  [Very likely vs. certain](RULES.md#very-likely-vs-certain).

**I can't switch off a step on the strip.**
Step 1 is locked to the Start drum. And a Steps rule keeps at least one step: delete the rule
instead of switching off its last step.

## Saving and sharing

**Is everything saved?**
Yes, with the Live Set: knobs, drums, chances and rules, and whether Pattern and Edit are open.

**Can I use it in a Set I send to someone else?**
Yes. Use **File > Collect All and Save** so the device file travels with the Set.

## Help

Hover any control and read Live's Info View. For bugs or ideas, open an issue on the
[GitHub repository](https://github.com/ragehegy/markov-kit/issues).
