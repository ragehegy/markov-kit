# Recipes

Starting points for common grooves. Each starts from **Reset** (factory state, seed 1234,
16 steps at 1/16). Rules go in the **Rules** tab, roll dials are in the **Rolls** tab. The example patterns below are what the device plays with seed 1234:
`x` = hit, `r` = hit with grace notes, `.` = another drum or a rest. Try **New pattern** for
variations with the same feel.

## Factory default

No changes. A loose, broken groove.

```
Kick  x....x.x..x.....
Snare .x....x..x..x.xx
Hats  ................
Perc  ..x........x....
```

## Four on the floor

A kick on every beat, everything else free around it. Type these rules one at a time,
pressing **Return** after each:

```
Kick step % 4 == 0 x16
Snare step % 4 == 0 x0
Hats step % 4 == 0 x0
Perc step % 4 == 0 x0
Rest step % 4 == 0 x0
```

```
Kick  x...xx.xx...x...
Snare .x....x...x...xx
Hats  .........x.x....
Perc  ..x.............
```

Kick on 0, 4, 8 and 12, every time. Why five rules: see
[Very likely vs. certain](RULES.md#very-likely-vs-certain).

## Backbeat

Kick on beats 1 and 3, snare on beats 2 and 4:

```
Kick step % 8 == 0 x16
Snare step % 8 == 4 x16
Snare step % 8 == 0 x0
Kick step % 8 == 4 x0
Hats step % 4 == 0 x0
Perc step % 4 == 0 x0
Rest step % 4 == 0 x0
```

```
Kick  x....x.xx.......
Snare .x..x.x...x.x.xx
Hats  .........x.x....
Perc  ..x.............
```

Add `Hats step % 2 == 1 x8` for offbeat hats.

## Sparse and minimal

**Busy** to `-0.7`, nothing else.

```
Kick  x....x..........
Snare .x....xx..x.x...
Hats  .........x.....x
Perc  ..............x.
```

## Busy hats

**Busy** to `0.6`, plus the rule `Hats step % 2 == 1 x6`.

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

In the **Rolls** tab: the **Snare** dial to `0.6`, **Hits** to `2`. Some snare hits get two
quick extra hits after them (`r`). The drums themselves don't change.

```
Kick  x....x.x..x.....
Snare .x....r..r..x.xr
Hats  ................
Perc  ..x........x....
```

## A new groove every bar

Untick **Lock pattern**. Each time the pattern loops, the device picks a new seed. When you
hear one you like, read its seed in the status line, type it into **Seed** and tick
**Lock pattern** again.

## Odd lengths

Set **Steps** to `12` (with Rate 1/16 in 3/4), `20` or `28` for patterns that drift against
a 4/4 bar, or `7` for a short cell that keeps shifting.
