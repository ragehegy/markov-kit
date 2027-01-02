# Changelog

All notable changes to Seed Runner (called Markov Kit up to v0.1.3). Format: [Keep a Changelog](https://keepachangelog.com),
versions: [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added

- **The clip follows the pattern.** With **Clip** on, press **Write** once. After that, every
  change to the pattern goes into that clip by itself, also while it plays. The line above Write
  shows the clip's name. Selecting another clip doesn't move the writing; press Write to move it.
- **Your notes stay in the clip.** The device only takes out notes it wrote itself, also at the
  pitches it uses. Before, a Write replaced every note at those pitches. A device note you edit
  by hand is yours from then on.
- **A note takes the name of the pad you move it to**, once you let go, in one Undo step with the
  move. Before, this happened only now and then, and only between pads of the same kind. A name
  you typed stays, unless the pad is of its kind. Needs a Drum Rack and **Follow Rack** on.
- **Rolls sit on the Map tab.** Each row has its **Roll %** knob; **Hits**, **Where** and
  **Volume** are on the right. The Rolls tab is gone. Automation and MIDI mappings of the roll
  controls keep working.

### Changed

- **Size and Edge are one button** on the Chance tab: orange for Size, blue for Edge.
- **One Type switch per row on the Map tab** replaces the Rest and Start columns. Each click moves
  it on: Normal, Rest, Start. One note is always Start and at most one is Rest.
- **Removing a note** is one click on the ringed × at the end of its row, like unmap in Live's
  LFO. A quick second click doesn't remove the next one.
- The note boxes on the Map tab are Live's own number boxes.
- All buttons have the same square shape without a border.
- Turning **Clip** on again or opening a saved Set never writes by itself; it waits for **Write**.
- A Set saved with the Rolls tab open now opens on Rules, and one saved on Rules opens on Map.
  Nothing else in the Set changes.

### Fixed

- **Undo after a change on the Map tab.** With a Drum Rack, Undo could bring back a different
  note and add a new Undo step of its own, so the next Undo went in circles. Now it brings back
  the note you had and adds nothing. Dragging a note or a rule's numbers is one Undo step instead
  of one per value, and Undo no longer lays out the whole editor again several times.
  Each Undo is also shorter: the device no longer starts over and reads the whole Drum Rack
  again, and **Redo** works after undoing a removed note.
- **A removed note keeps the others' rolls and start in place.** Each note keeps its own Roll
  knob, so one Undo brings everything back, and roll automation follows its note.
- **Roll values stay visible.** The percent value used to vanish from the roll sliders, and
  longer names broke into two lines.
- **Rate and Steps show in full**, each on its own row, and so does a long seed.

## [0.2.1] - 2026-12-14

### Added

- **Using it with a synth:** a new Quick start section and FAQ entry. A few leftover "drum"
  words in the docs now say "note".
- **Six groove presets** next to DnB groove: **House**, **Trap**, **Jungle break**,
  **Lo-fi beat**, **Breakbeat** and **Half-time**. Each one is a starting groove, locked to a
  seed so it plays the same every time: press **New** for a variation, or open the Rules tab
  to see what holds the groove in place.

### Fixed

- **Note names show in full in the pattern.** A six-letter name like "KickTL" read "KickT";
  the pattern and the Chance tab now show as much of each name as fits.
- **The Seed label and the Rate menu show in full.** They read "See" and "1..." at Live's
  default size; now "Seed" and "1/16".
- **Renaming a note keeps its rules.** Typing a new name on the Map tab used to drop every
  rule for that note (auto-map renames already kept them).
- **"Never" rules hold when nothing else is left.** Where the rules ruled out every note the
  chance table allows on a step, the device used to pick any note at random, even one marked
  "never" (seen after removing the note that owned the step). Now the notes not marked
  "never" share the step; if every note is "never", the chance table decides.
- **The rule list keeps each rule's strength in view.** A long step list is cut in the middle,
  so "×16" or "never" stays at the end of the line.
- **Play starts the pattern from step 1.** Pressing Play (from the song start, a marker
  mid-song, or again after Stop) now always starts at step 1 on the bar where playback starts.
  Before, the pattern was counted from bar 1 of the song, so a mid-song start could land in the
  middle of it, and Play right after a Stop on step 1 skipped step 1. The device now reads
  Live's own Play and Stop, so a late first clock tick still plays step 1. A loop back while
  playing starts the pattern again from the loop start's bar. A late or slightly early tick no
  longer skips or repeats a step, and time signature changes no longer restart or skip it.
  In odd meters at coarse Rates (7/8 at 1/4, say), a bar line tick a little off the grid no
  longer drops that step. Play no longer sometimes starts on a later step (Live can report a
  stale position on the first clock tick after Play; the device now checks it against Live's
  Play position).

## [0.2.0] - 2026-12-09

### Added

- **Remove any note.** On the Map tab, click a note's ×, then **Remove**. Its chances, roll
  and rules go with it. Rest stays, and the device keeps at least two notes.
- **Copy and paste the chance table** between Seed Runners in the same Live Set (Copy and
  Paste on the Chance tab; both need the same number of notes).
- **Type Every and from** on the Rules tab: click the number, type, press Enter.
- **Follow Rack** on the Map tab switches auto-map on or off. A note that found no pad shows
  its Note dim.
- **Notes follow your Drum Rack.** Put Seed Runner before a Drum Rack and each note takes the
  pad whose name matches (Kick finds "Kick 808", "BD" or "Bassdrum"; Hats prefers a closed hat).
  A new device maps when it loads; a saved Set keeps its notes. When you swap the kit, add or
  remove a pad, or drop a new sample on a pad, the notes are mapped again. Reset maps them too.
  Notes never change the pattern.
- **Write the pattern into a clip.** Turn on **Clip** and the device goes silent; press
  **Write** to put the pattern showing into the clip selected on this track, or into a new
  clip named "Runner <seed>" on an empty slot. Only Seed Runner's notes are replaced (notes at
  other pitches stay), a shorter clip is lengthened, a clip Write made shrinks to a shorter
  pattern, and Live's Undo takes a Write back. Write shows whether the selected clip holds
  the pattern yet, remembers what it wrote when the Set reopens, and works inside a rack.
  With Lock off, the pattern holds still while Clip is on.
- **Push banks.** On Push the device shows three banks: Main (New, Lock, Busy, Repeats,
  Length, Velocity, Apply, Write), Rolls (Roll 1 to 5, Hits, Where, Volume) and Clip (Clip,
  Write, Steps, Rate).
- **DnB groove preset.** A Seed Runner preset in your User Library, next to the device. Drag it
  onto a track, or use the Hot-Swap button on a Seed Runner to load its settings.

### Changed

- **New name: Seed Runner** (was Markov Kit). The device file is now `Seed Runner.amxd`.
  Sets and presets saved with Markov Kit still look for `Markov Kit.amxd`: keep that file in
  your User Library until you've put Seed Runner in those Sets and saved them again.
- **New wording.** The Drums tab is **Map**, the Chance tab reads **Plays after…** with
  **Playing now** / **Plays next**, the count is **Notes**, and the button is **Normalize**
  again. The device and the docs say "note" where they said drum.
- **Roll sliders show percent** (0 to 100 %, was 0 to 1). Sets and presets saved before
  v0.2.0 are converted when they load (0.4 becomes 40 %), and saved again in the new form.
  Automation recorded on the old Roll sliders isn't converted: redraw it (0.4 is now 40 %).
  While you move a Roll slider, the name under it shows its value ("40%").
- Hover help (Live's Info View) says "note" where it said drum or state, so it reads right
  with a synth too.

## [0.1.3] - 2026-12-06

### Tested

- v0.1.2 works on Live 12.4.16 Suite on Windows 11 (Windows on ARM, in Parallels): a fresh-eyes
  test by the owner passed, and a preset saved on macOS loaded once `Markov Kit.amxd` was in
  the same User Library folder. Added to the [compatibility table](docs/user/COMPATIBILITY.md)
  and the [FAQ](docs/user/FAQ.md).

### Fixed

- Loading a Set or preset no longer drops a drum when the saved **Drums** value is out of
  step with the saved drum list (seen in a "DnB groove" preset: Drums 4, five drums including
  Rest). The drum list now always wins, and the Drums box shows its length.
- The Seed box showed only the first 6 digits of a longer seed (14353740 read as 143537), so a
  seed copied from it gave a different pattern. It's now wide enough for any seed.

### Changed

- The Seed, Steps and Drums boxes look like Live's own value fields (dark fill, no black
  border) in Live's default theme. Following other themes comes with v0.2.0.
- Version label: v0.1.3.

## [0.1.2] - 2026-12-06

### Fixed

- Hits of the same drum no longer touch or overlap. With rolls on, a roll hit could be cut
  short or silenced when the previous hit of that drum ended in the same millisecond; and at
  Length 1.0 a note could touch the next step's note. Each hit now ends 2 ms before the next
  one of the same drum. Roll hits too close together to sound separately (very fast rates with
  Where near the end) are skipped. Found by the new in-Live golden-pattern test.

### Added (for contributors)

- Compatibility checks in CI on Ubuntu, macOS and Windows; a generated
  [compatibility table](docs/user/COMPATIBILITY.md); a compatibility-report issue form.
- A golden-pattern test that runs in Live and compares the device's output with the engine
  ([docs/dev/LIVE_TEST.md](docs/dev/LIVE_TEST.md)).

### Changed

- Version label: v0.1.2.

## [0.1.1] - 2026-12-06

### Changed

- Clearer requirements: the README, Quick start and maxforlive.com text now say up front that
  Markov Kit needs Live Suite, or Live Standard with the Max for Live add-on, and doesn't run
  in Standard, Intro or Lite on their own. New FAQ entry "Markov Kit won't load in Live
  Standard", pointing to Ableton's article and the free Live Suite trial. (Found in the first
  user test.)
- Version label: v0.1.1. The device itself is otherwise unchanged.

## [0.1.0] - 2026-12-01

First public release. Tested on Ableton Live 11 (Suite, or Standard with Max for Live) on macOS.

### Added

- Markov-chain drum pattern generator as a Max for Live MIDI effect: place it before a Drum
  Rack, press play.
- A compact device: Generate and Feel controls in a 176 px strip; the pattern view and the
  editor (Chance, Rolls, Rules, Drums tabs) fold out.
- Pattern view: every drum's hits in its own colour, the playing step, roll marks, 32-step pages;
  dims while edits wait for Apply.
- Up to 8 drums with name, MIDI note (with Live's note name), a rest flag and a start drum.
- Chance tab: one bar per drum showing which drum is likely to come next; drag to edit (Size or
  Edge mode), Even out.
- Seeds: the same seed and settings always give the same pattern; Lock on/off for a fixed
  groove or a new one every loop (the Seed box shows each one).
- Feel controls: Busy (more or less silence), Repeats (drums repeating), Length, Velocity.
- Rolls: per-drum chance of quick extra hits, with count, position and volume.
- Rules: make a drum more or less likely on chosen steps (every Nth step or picked steps,
  Never to ×16), edited on the Rules tab or by clicking the pattern view.
- Locked to Live's tempo and song position; incoming MIDI passes through.
- Every main control is a Live parameter: automation, Push and MIDI mapping.
- Info View help text on every control; Reset to factory state.
- Documentation for musicians, Live power users, curious readers and developers.
- Web simulator sharing the same engine.
