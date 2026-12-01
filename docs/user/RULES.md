# Step-weight rules

Rules make a drum **more or less likely on chosen steps**. Use them to put a kick on every
beat, keep the snare off the downbeat, or push hats onto the offbeats. They change the odds
only on the steps they name. The matrix itself stays as you wrote it.

## Two kinds of rule

Open the **Rules** tab, type a rule into the box and press **Return**. It appears in the
menu below.

```
<State> step % <N> == <K> x<M>      every Nth step, starting at step K
<State> step in [<a> <b> ...] x<M>  exactly these steps
```

| Part | Meaning |
|---|---|
| `State` | A state name from the table, for example `Kick`. Upper/lower case doesn't matter. |
| `step % 4 == 0` | Steps 0, 4, 8, 12... (every 4th step, starting at 0). `step % 8 == 4` = steps 4, 12, 20... |
| `step in [4 8 12]` | Only steps 4, 8 and 12. Commas are fine too: `[4, 8, 12]`. |
| `x3` | The multiplier: how much more likely. `x0` = never, `x1` = no change, up to `x16`. |

**Steps count from 0**, and step 0 is always the **Start** state, so rules can't change step 0.
At 1/16, steps 0, 4, 8 and 12 are the four beats of a 4/4 bar.

## Examples

| Rule | What it does |
|---|---|
| `Kick step % 4 == 0 x16` | Kick very likely on every beat. |
| `Snare step % 8 == 4 x16` | Snare very likely on beats 2 and 4 (steps 4, 12). |
| `Hats step % 2 == 1 x6` | Hats more likely on every offbeat 16th. |
| `Kick step in [6 14] x0` | Never a kick on steps 6 and 14. |
| `Rest step % 4 == 0 x0` | Never silence on a beat. |

## Very likely vs. certain

A high multiplier makes a drum **very likely**, not certain: the other drums still have a
chance. To make a hit certain, also give every other drum `x0` on those steps:

```
Kick  step % 4 == 0 x16
Snare step % 4 == 0 x0
Hats  step % 4 == 0 x0
Perc  step % 4 == 0 x0
Rest  step % 4 == 0 x0
```

Now the kick is the only possible drum on every beat. The [Recipes](RECIPES.md) use this.

## Good to know

- Several rules can hit the same drum on the same step: their multipliers multiply.
- A rule for a name that isn't in the table (a typo, or a state you renamed) stays in the
  menu but does nothing. Rename the state back or retype the rule.
- If a rule doesn't appear in the menu after Return, it couldn't be read. Check the spelling
  against the patterns above. The exact reason is printed in the Max Console.
- Up to 32 rules.
- Rules are saved with your Live Set.
- Rules use one random draw per step like everything else, so the same seed with the same
  rules always gives the same pattern.
