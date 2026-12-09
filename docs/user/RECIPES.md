# Recipes

Starting points for common grooves. Each starts from **Reset** (factory state, seed 1234,
16 steps at 1/16). Rules and roll sliders are in the editor (**Edit**), on the **Rules** and
**Rolls** tabs. The example patterns below are what the device plays with seed 1234, written
one character per step: `x` = hit, `r` = hit with roll hits, `.` = another drum or a rest.
Try **New** for variations with the same feel.

## Factory default

No changes. A loose, broken groove.

```
Kick  x....x.x..x.....
Snare .x....x..x..x.xx
Hats  ................
Perc  ..x........x....
```

## Four on the floor

A kick on every beat, everything else free around it. Add these rules (**Add**, then pick the
drum, **Every** and **Strength**; see [Rules](RULES.md)):

| Drum | Steps | Strength |
|---|---|---|
| Kick | Every 4 from 1 | ×16 |
| Snare | Every 4 from 1 | Never |
| Hats | Every 4 from 1 | Never |
| Perc | Every 4 from 1 | Never |
| Rest | Every 4 from 1 | Never |

```
Kick  x...xx.xx...x...
Snare .x....x...x...xx
Hats  .........x.x....
Perc  ..x.............
```

Kick on steps 1, 5, 9 and 13, every time. Why five rules: see
[Very likely vs. certain](RULES.md#very-likely-vs-certain).

## Backbeat

Kick on beats 1 and 3, snare on beats 2 and 4:

| Drum | Steps | Strength |
|---|---|---|
| Kick | Every 8 from 1 | ×16 |
| Snare | Every 8 from 5 | ×16 |
| Snare | Every 8 from 1 | Never |
| Kick | Every 8 from 5 | Never |
| Hats | Every 4 from 1 | Never |
| Perc | Every 4 from 1 | Never |
| Rest | Every 4 from 1 | Never |

```
Kick  x....x.xx.......
Snare .x..x.x...x.x.xx
Hats  .........x.x....
Perc  ..x.............
```

Add **Hats, Every 2 from 2, ×8** for offbeat hats.

## Sparse and minimal

**Busy** to `-0.7`, nothing else.

```
Kick  x....x..........
Snare .x....xx..x.x...
Hats  .........x.....x
Perc  ..............x.
```

## Busy hats

**Busy** to `0.6`, plus the rule **Hats, Every 2 from 2, ×6**.

```
Kick  x....x..........
Snare .x....x...x...x.
Hats  ..xx...x.x.xx..x
Perc  ........x.......
```

## Repeats and runs

**Repeats** to `0.8`. Drums tend to repeat, so you get runs of kicks and hats.

```
Kick  xx...xxx........
Snare ...............x
Hats  .........xxxx...
Perc  ..x.............
```

## Snare drags

In the **Rolls** tab: the **Snare** slider to `60 %`, **Hits** to `2`. Some snare hits get two
quick extra hits after them (`r`). The drums themselves don't change.

```
Kick  x....x.x..x.....
Snare .x....r..r..x.xr
Hats  ................
Perc  ..x........x....
```

## A new groove every bar

Turn **Lock** off. Each time the pattern loops, the device picks a new seed and the **Seed**
box (now orange) shows it. When you hear one you like, turn **Lock** back on: that pattern
stays. Write the seed down to find it again later.

## Odd lengths

Set **Steps** to `12` (with Rate 1/16 in 3/4), `20` or `28` for patterns that drift against
a 4/4 bar, or `7` for a short cell that keeps shifting.
