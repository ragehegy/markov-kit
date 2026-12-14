# FAQ

## Requirements

**What do I need?**
Live 11 or newer: Suite, or Standard with the Max for Live add-on, on macOS or Windows. Max comes
with Live; you don't install it separately.

**Seed Runner won't load in Live Standard (or Intro, or Lite).**
That's how Live works: without Max for Live, Standard and Intro only run Ableton's own built-in
Max for Live devices, and can't load any other `.amxd` file
([Ableton's article](https://help.ableton.com/hc/en-us/articles/360019145319-Max-for-Live-Devices-in-Live-11-Intro-and-Standard)).
Installing Max on its own doesn't change that. You need **Live Suite**, or the **Max for Live
add-on** for Standard (sold by Ableton). To try Seed Runner first, use Ableton's free 30-day
trial of Live Suite. **About Live** shows which edition you have (Live menu on macOS, Help menu on Windows).

**Live 12? Windows?**
Yes: v0.1.2 has been tried on Live 12.4.16 Suite on Windows 11 and works. It's not part of the
tests we run for every release yet. The [compatibility table](COMPATIBILITY.md) shows what's
been tested; if you try another setup, please send a
[compatibility report](https://github.com/ragehegy/markov-kit/issues/new?template=compatibility_report.yml).

**Live Intro or Lite?**
No. They can't run Max for Live devices.

**Can I use it with a synth?**
Yes. Put Seed Runner in front of any instrument and set each note's pitch on the **Map** tab
([With a synth](QUICK_START.md#with-a-synth)). The default notes are named and pitched for a
Drum Rack (Kick on C1, Snare on D1...), so with a synth you'll want to change them.

## No sound or wrong sound

**I press play and hear nothing.**
- Is Seed Runner on the same track as the instrument, to its **left** (in front)?
- Is **Clip** off? With Clip on, the device is silent and the clip you wrote plays instead.
- Is Live's transport running? The device only plays while Live plays.
- Does the instrument have sounds on notes 36, 38, 42 and 37? Those are the default notes.
  A Drum Rack does. For other instruments, change the **Note** column in **Edit** > **Map**.
- Is the device switched on (the orange button in its title bar)?

**One note is silent.**
Its note may be `-1`, or there's no sound on that note in your Drum Rack. With a Drum Rack
after Seed Runner, the notes follow its pads by name: if no pad's name matches that note, it
keeps its own pitch and its Note shows dim. In the **Map** tab, check the **Note** column
against your Drum Rack's pads, or press **Reset** to map the factory notes again.

**It plays the wrong notes.**
With a Drum Rack after Seed Runner on the same track, the notes follow the pads by name (Kick
to a pad named Kick, BD or Bassdrum, and so on). If a pad's name doesn't say what it is, turn
**Follow Rack** off and change each **Note** in the **Map** tab. With a synth, see
[Can I use it with a synth?](#requirements).
Hover a pad in the Drum Rack to see its note.

## The pattern

**The timing feels slightly loose.**
Max for Live devices hand their notes to Live once per audio buffer, so a note can be a few
milliseconds late, occasionally more. A smaller buffer size in Live's Preferences > Audio
tightens it (at some CPU cost). Writing the pattern into a clip (**Clip**, then **Write**)
gives perfectly timed notes.

**I changed something and nothing happened.**
Most edits wait: **Apply** lights up orange and the pattern view dims. Click **Apply**, or
turn on **Auto** so edits apply straight away.

**The pattern changes every loop.**
**Lock** is off (the Seed box is orange). Turn it on to keep the pattern that's playing.

**How do I get back a pattern I liked?**
Type its seed into **Seed** with the same settings. If you've changed the chances, rules
or the Busy and Repeats knobs since, the same seed gives a different pattern.

**I want the default back.**
**Edit** > **Map** > **Reset**.

## Rules

**My rule does nothing.**
- Click **Apply** (or turn on **Auto**): rules wait like other edits.
- Its note may have been renamed on the Map page: pick the note again with **◀ ▶**.
- Its only step may be step 1, which always plays the Start note.
- A high strength makes a note very likely, not certain: see
  [Very likely vs. certain](RULES.md#very-likely-vs-certain).

**I can't switch off a step on the strip.**
Step 1 is locked to the Start note. And a Steps rule keeps at least one step: delete the rule
instead of switching off its last step.

## Saving and sharing

**Is everything saved?**
Yes, with the Live Set: knobs, notes, chances and rules, Follow Rack, and whether Pattern and
Edit are open.

**Can I use it in a Set I send to someone else?**
Yes. Use **File > Collect All and Save** so the device file travels with the Set.

**A preset I saved on one computer gives an error on another.**
A device preset (`.adv`) doesn't hold Seed Runner itself; it points at `Seed Runner.amxd` in
the User Library folder it was saved from (for example `Presets/MIDI Effects/Max MIDI
Effect/Imported/`). On the other computer, put `Seed Runner.amxd` in that same folder of its
User Library first, then put the preset in `Presets/MIDI Effects/Max MIDI Effect/` and load it
from **Places > User Library**. Or drag `Seed Runner.amxd` onto a track there and save the preset again.

## Help

Hover any control and read Live's Info View. For bugs or ideas, open an issue on the
[GitHub repository](https://github.com/ragehegy/markov-kit/issues).
