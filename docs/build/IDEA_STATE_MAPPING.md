# Idea: states that drive parameters (parked)

Status: **parked until v0.2.0 is stable** (owner, 2026-12-06). Nothing is researched or built
yet; this page keeps the idea and the questions for when it's picked up.

## The idea (owner's words, lightly edited)

States shouldn't only play notes or pads: they could also **map to any parameter**, like the
Map function on Ableton's LFO or Shaper devices. That way the same probabilistic chain that
plays drums could, for example, modulate effects. The mapping from a state to "something" could
be anything.

How the owner imagines it:

- A triggered state changes a parameter by a value. Start with **on/off (bool)** values;
  continuous values come later.
- When a state is triggered it switches the value on (or off), with a setting for **how long it
  stays triggered**, similar to the Arpeggiator's settings (gate, note length, time).
- Invest in making this **user friendly and easy to understand**, based on how similar devices
  do it.
- **Seed Runner stays a MIDI effect.** If this feature would need a different device type,
  discuss that first.

## Questions to answer when it's picked up

1. **MIDI effect and mapping:** can a Max for Live MIDI effect map and change parameters on
   other devices, the way the LFO (an audio effect) does? What's possible in Max 8.1 (Live 11.0),
   and what needs newer versions?
2. **Mapping UI:** how do LFO, Shaper, Envelope Follower and similar devices let users pick a
   target ("Map" button, click the parameter, unmap, multiple targets, min/max range)? Which
   patterns fit a 169 px device?
3. **Model:** one target per state, or several? What does a Rest state do? How do note states
   and parameter states mix in one chain (some drums play notes, some move parameters)?
4. **Hold time:** gate as a share of the step, a fixed note value (1/16, 1/8, ...), or time in
   ms? What happens when the same state triggers again while it's still held?
5. **Release:** back to the previous value, to a set "off" value, or stay?
6. **Live's own behaviour:** parameters a device has mapped turn grey and can't be automated by
   hand; how do undo, saving the Set, and deleting the target device behave?
7. **Continuous values (later):** a value per state, ramps or glides between values, smoothing.
8. **Engine impact:** the chain, seeds and rules stay the same; only what a state *does* when
   it plays changes. Check that the golden-pattern test can cover it.

## Process when it starts

1. Research (question 1 first, since it decides whether a MIDI effect is possible), with a
   short report and a recommendation.
2. Owner decides scope and device type.
3. New features and requirements go to the design session as a message (the design-brief
   rule), before any build.
