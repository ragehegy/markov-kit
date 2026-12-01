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
  A Drum Rack does. For other instruments, change the **Note** column in the **Drums** tab.
- Is the device switched on (the orange button in its title bar)?

**One drum is silent.**
Its note may be `-1`, or there's no sound on that note in your Drum Rack. In the **Drums**
tab, check the **Note** column against your Drum Rack's pads.

**It plays the wrong drums.**
In the **Drums** tab, change each drum's **Note** to match your kit. Hover a pad in the Drum Rack to see its note.

## The pattern

**I changed something and nothing happened.**
The status line says `changed: click Apply`. Click **Apply changes**, or tick
**Auto apply**.

**The pattern changes every loop.**
**Lock pattern** is off. Tick it to keep one pattern.

**How do I get back a pattern I liked?**
Type its seed into **Seed** with the same settings. If you've changed the chance table, rules
or the Busy and Repeats knobs since, the same seed gives a different pattern.

**I want the default back.**
Click **Reset**.

## Rules

**My rule doesn't show up in the menu.**
It couldn't be read. Check it against the two forms in [Rules](RULES.md). The exact error is
in the Max Console.

**My rule is in the menu but does nothing.**
The state name in the rule doesn't match any state (check spelling), or step 0 is the only
step it names (step 0 is always the Start state). A high multiplier also makes a drum very
likely, not certain: see [Very likely vs. certain](RULES.md#very-likely-vs-certain).

## Saving and sharing

**Is everything saved?**
Yes, with the Live Set: knobs, drums, matrix and rules.

**Can I use it in a Set I send to someone else?**
Yes. Use **File > Collect All and Save** so the device file travels with the Set.

## Help

Hover any control and read Live's Info View. For bugs or ideas, open an issue on the
[GitHub repository](https://github.com/ragehegy/markov-kit/issues).
