# Step rules

Rules make a note **more or less likely on chosen steps**. Use them to put a kick on every
beat, keep the snare off the downbeat, or push hats onto the offbeats. They change the odds
only on the steps they pick. The chances on the **Chance** page stay as you set them.

Open **Edit**, then the **Rules** tab.

![The Rules tab: three rules, the Snare "never" rule selected and ringed red on the pattern](../assets/rules-page.png)

## Make a rule

1. Click **Add**. A new rule appears in the list, selected: `Kick · every 4 · ×2`.
2. Pick the note with **◀ ▶** next to **Note**. Every note is there, including Rest (silence).
3. Pick the steps:
   - **Every**: every Nth step. Drag the numbers up or down, or click one, type a number and press Enter: `Every 4 from 1` = steps 1, 5, 9, 13.
     `Every 8 from 5` = steps 5, 13, 21...
   - **Steps**: click steps on the strip to switch them on or off, for exactly the steps you want.
     Clicking the strip while in Every switches to Steps, keeping the steps that were on.
     Patterns longer than 16 steps show **Steps 17–32 ▸** under the strip: click it for the next 16.
4. Drag **Strength**:
   - fully left: **Never**. The note can't play on those steps.
   - the tick at a quarter of the way: **No change**.
   - right of the tick: more likely, up to **×16**. Left of it: less likely.

Click **Apply** to hear it (or turn on **Auto**). With **Pattern** open, the rule's steps get
rings on its note's row: orange makes the note more likely there, red less likely or never.

**Step 1 is always the Start note** (set on the Map page), so rules can't change step 1 and
its cell on the strip is locked. At 1/16, steps 1, 5, 9 and 13 are the four beats of a 4/4 bar.

## Edit from the pattern

While the Rules tab is open, the Pattern panel edits the selected rule:

- Click a step on the rule's own row: that step switches on or off.
- Click a step on another note's row: the rule moves to that note, keeping its steps, and the
  step you clicked is switched on.

## The list

Each rule reads as note · steps · strength, for example `Snare · step 5,13 · never` or
`Hats · every 2 from 2 · ×6`. Click one to edit it. **Delete** removes the selected rule,
**Clear** removes all of them.

## Examples

| Rule | What it does |
|---|---|
| Kick, Every 4 from 1, ×16 | Kick very likely on every beat. |
| Snare, Every 8 from 5, ×16 | Snare very likely on beats 2 and 4 (steps 5, 13). |
| Hats, Every 2 from 2, ×6 | Hats more likely on every offbeat 16th. |
| Kick, Steps 7 and 15, Never | Never a kick on steps 7 and 15. |
| Rest, Every 4 from 1, Never | Never silence on a beat. |

## Very likely vs. certain

A high strength makes a note **very likely**, not certain: the other notes still have a
chance. To make a hit certain, also set every other note to **Never** on those steps:

| Note | Steps | Strength |
|---|---|---|
| Kick | Every 4 from 1 | ×16 |
| Snare | Every 4 from 1 | Never |
| Hats | Every 4 from 1 | Never |
| Perc | Every 4 from 1 | Never |
| Rest | Every 4 from 1 | Never |

Now the kick is the only possible note on every beat. The [Recipes](RECIPES.md) use this.

## Good to know

- Several rules can hit the same note on the same step: their strengths multiply.
- A rule names its note. If you rename that note on the Map page, the rule does nothing until
  you pick the note again with **◀ ▶**.
- A Steps rule needs at least one step on, so the last step can't be switched off; delete the
  rule instead.
- Up to 32 rules. They're saved with your Live Set.
- The rule fields aren't automatable: they belong to whichever rule is selected.
- Rules don't change the random draws, so the same seed with the same rules always gives the
  same pattern.
