# Presets

Seed Runner presets. Each `.json` file here is one preset: the values of the device's
controls, its drums, chances and rules. `npm run build:device` turns each one into a Live
preset (`.adv`) next to `Seed Runner.amxd` in your User Library.

| Preset | What it plays |
|---|---|
| Breakbeat | Funky break: kick on 1 and the "and" of 3, snare on 2 and 4 with ghost notes and rolls |
| DnB groove | Two-step drum and bass: snare on 2 and 4, kick on 1 and the "and" of 3 |
| Half-time | Dub or half-time: one big snare per bar on beat 3, sparse hats, perc rolls |
| House | Four on the floor: kick on every beat, open hat on the offbeats, claps and hats on the 16ths in between |
| Jungle break | A chopped "Amen" style break with snare rolls |
| Lo-fi beat | Lazy boom bap: snare on 2 and 4, soft velocity, longer notes |
| Trap | Kick and one snare per bar, closed hats with fast rolls |

All of them are made for 32 steps of 1/16 (two bars) with the seed locked, so a preset always
plays the same groove. The new grooves pin their steps one by one, so with more steps they
hold the first two bars only. Press **New** for a variation; the Rules tab shows which steps
each note keeps or avoids. Notes find your Drum Rack's pads by name (Kick, Snare, Clap, Hats,
OpenHat, Ride, Perc).

To use one in Live, open **User Library > Presets > MIDI Effects > Max MIDI Effect**:

- drag the preset onto a MIDI track to add Seed Runner with those settings, or
- click the Hot-Swap button in an existing Seed Runner's title bar (or press Q) and
  double-click the preset to load its settings into that device.

The preset names its device by its place in the User Library, so it finds
`Seed Runner.amxd` on any computer where it is installed there.
