# Markov basics: how Seed Runner decides what plays next

No maths background needed. This page explains the one idea behind the device, then how
each control bends it.

## The idea: "what comes next depends on what's playing now"

Imagine a drummer who, after every hit, rolls a die to pick the next sound, and uses a
different die depending on what they just played. After a kick, the die favours snare or
hats; after a snare, it favours hats; and so on.

That's a **Markov chain**:

- **States** are the possible sounds: Kick, Snare, Hats, Perc and Rest (silence).
- **Transitions** are the odds of moving from one state to the next.
- Each step looks only at the state playing **now** to pick the next one. It doesn't
  remember further back.

## The matrix is the set of dice

The transition matrix has one row per state: the row is the die used **after** that state.
Here's the factory Kick row:

| after Kick → | Kick | Snare | Hats | Perc | Rest |
|---|---|---|---|---|---|
| chance | 0.05 | 0.20 | 0.25 | 0.20 | 0.30 |

So after a kick: 5% another kick, 20% snare, 25% hats, 20% perc, 30% silence. Each row adds up
to 1 (100%). If the numbers don't add up, the device scales the row for you; the
balance between the numbers is what counts. **Normalize** writes the scaled numbers back.
On the device, each row is one bar on the **Chance** tab: the Kick bar is this row, drawn as
coloured segments as wide as each chance.

### Walking the chain

Step 1 plays Kick (the **Start** note). For step 2, roll the Kick die: say it lands on Snare.
For step 3, roll the Snare die. And so on for every step. The pattern view shows the result.

## The seed: making randomness repeatable

The "dice rolls" come from a number generator. Give it the same starting number, the **seed**,
and it produces the same rolls in the same order. That's why seed 1234 always gives the same
pattern, and why **New** gives a new one. Turn **Lock** off and the device
picks a fresh seed every loop.

## How the controls bend the odds

The matrix you write is never changed by the controls below. Each step, the device makes a
working copy, adjusts it, and rolls:

```
your matrix
  -> Repeats      makes "same note again" more or less likely (up to 8x)
  -> Busy         makes the Rest state less or more likely (up to 8x)
  -> Rules        boost or block chosen notes on chosen steps
  -> roll the die for this step
```

Then, as a separate pass, **Rolls** decide which hits get extra roll hits. That pass uses its
own dice, so moving a roll slider never changes which notes play.

## Why a Markov chain sounds musical

A purely random pattern sounds like noise because every step is independent. A Markov chain
has **memory of one step**, which is enough to create habits: kicks followed by hats, snares
that rarely repeat, silence after percussion. Those habits are what make a groove feel
intentional, while the randomness keeps it from repeating itself.

## Try it in the browser

The [web simulator](../dev/SIMULATOR.md) runs the same engine with a bigger view: a graph of
the chain, the matrix, and the generated pattern side by side. With the same seed, matrix and
macros it builds the same pattern as the device (it has no rules or rolls yet). (It runs locally for now: `npm install` then `npm run sim`.)
