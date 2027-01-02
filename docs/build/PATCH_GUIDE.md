# Patch build guide: Seed Runner (Max for Live MIDI Effect, Live 11)

This guide walks you through wiring the Max patch around `markov.js`, step by step.
All the logic lives in `markov.js`. The patch only does MIDI I/O, the clock,
persistence and UI.

Notation: `[obj args @attr val]` is an object box. `out0` is the leftmost outlet and
`in0` the leftmost inlet. `A out0 -> B in1` is a patch cord.
Lines marked **VERIFIED** were checked in a real device (tested 2026-12-01, Live 11 Suite + Max 8): the device
played in Live, survived a save and reopen of the Set with every value intact, and
its patterns matched the Node tests step for step. Lines still marked **VERIFY**
were not tested directly. Check those against the object's help file (right-click
the object, then Open Help) or its reference page.

---

## 0. Create the device

1. In Live 11, open the browser and go to **Max for Live > Max MIDI Effect**. Drag
   the **Max MIDI Effect** device onto a MIDI track that has a **Drum Rack** after it.
2. Click the device's **Edit** button (top bar). The Max editor opens with a patch
   that already holds `[midiin] -> [midiout]`.
3. Save right away (**Cmd-S**) as `Seed Runner.amxd`. Then copy `device/src/markov.js` (and
   `markov_ui_builder.js` if you want it) into **the same folder as the .amxd**.
   Max looks in the device's folder when it searches for files.
   **VERIFIED:** with the .js files in the same folder as the .amxd, Max finds them.
   If `[js markov.js]` ever reports "can't find file", either add the
   `device/src` folder under **Options > File Preferences**, or drag the .js files
   into the device's project (Max 8: **File > Show Project** or the left sidebar).
   Freeze the device (§7) before you move or share it.

---

## 1. MIDI pass-through (hard requirement)

Keep the template cord exactly as it is:

```
[midiin] out0 ──────────────────────────────► [midiout] in0
```

Do not insert anything between them. The generated notes reach the **same**
`[midiout]` inlet through a second, parallel path (§3).
**VERIFY (low risk, no problems seen in testing):** `[midiin]` sends each MIDI message's bytes in one
scheduler event, so they don't interleave with bytes from `[midiformat]`. This is
the usual M4L pattern, but if you ever hear stuck or garbled notes, look here first.

---

## 2. The js object

| Box | Inspector settings |
|---|---|
| `[js markov.js]` | **Scripting Name**: `markov` (required: the UI builder and docs use it) |

It has 2 inlets and 5 outlets:

| Port | Carries |
|---|---|
| in0 | every control message (`steps 16`, `cell 0 1 0.25`, `pos ...`, ...) |
| in1 | restore data from `[pattr]` (§5) |
| out0 | main hit: list `pitch velocity duration_ms` |
| out1 | grace (roll) hit: list `pitch velocity duration_ms delay_ms` |
| out2 | display: `step <i>`, `refresh`, `seedui <n>` |
| out3 | clock control: `interval 16n`, `quantize 16n` |
| out4 | persistence data, a flat list (to `[pattr]`) |

---

## 3. Note output path

```
[js markov.js] out0 ─────────────────────────────────────┐
                                                          ▼
[js markov.js] out1 ─► [unpack 0 0 0 0]          [makenote 100 125]
                        out0 ─► [pipe 0 0 0 0] in0     out0 ─► [pack 0 0] in0
                        out1 ─►               in1      out1 ─► [pack 0 0] in1
                        out2 ─►               in2              │
                        out3 ─►               in3 (delay ms)   ▼
                       [pipe] out0 ─► [pack 0 0 0] in0   [midiformat] in0
                       [pipe] out1 ─► [pack 0 0 0] in1         │ out0
                       [pipe] out2 ─► [pack 0 0 0] in2         ▼
                       [pack 0 0 0] out0 ─► [makenote] in0   [midiout] in0
```

Objects and cords:

1. `[makenote 100 125]`. Connect `js out0 -> makenote in0`. A 3-item list
   `pitch vel dur` in the left inlet sets velocity and duration, then plays.
   **VERIFIED:** a list in the left inlet is spread across makenote's inlets
   (pitch, velocity, duration). Notes play in the Drum Rack.
2. `[pack 0 0]`. Connect `makenote out0 -> pack in0` and `makenote out1 -> pack in1`.
   makenote fires right to left (velocity first), so the left (hot) inlet gets
   the pitch last. Note-offs come out as velocity 0.
3. `[midiformat]`. Connect `pack out0 -> midiformat in0`, then
   `midiformat out0 -> midiout in0` (the same midiout as §1). With no argument,
   it sends on MIDI channel 1. Drum Rack doesn't care which channel.
4. Grace notes: `[unpack 0 0 0 0]` and `[pipe 0 0 0 0]` (3 delayed values + delay
   time). Connect `js out1 -> unpack in0`, `unpack outN -> pipe inN` for N = 0..3,
   `pipe out0..2 -> [pack 0 0 0] in0..2`, and `pack out0 -> makenote in0`.
   unpack fires right to left, so the delay time and the cold values arrive
   before the pitch triggers the hot inlet.
   **VERIFIED:** `pipe 0 0 0 0` has 4 inlets (the last one is the delay in ms) and
   3 outlets. Snare grace notes are audible with Roll 2 at 100%.
   Don't skip this step: without it the rolls are generated but never played.

Stuck notes: makenote and pipe durations are in **milliseconds**, and the
scheduler runs them even when Live's transport is stopped, so every note-on gets
its note-off.

---

## 4. Tempo-synced clock

```
[live.thisdevice] out0 ─► [t b b]
                           out1 (right, fires first) ─► [message loaded] ─► js in0
                           out0 (left)                ─► [message 1] ─► [metro 16n @quantize 16n @active 1] in0
js out3 ─────────────────────────────────────────────────► [metro] in0   (interval / quantize)
[metro] out0 ─► [transport] in0
[transport] out0..out4 ─► [pack 0 0 0 0 0. 0 0] in0..in4
[transport] out5 (time sig list) ─► [unpack 0 0] ─► pack in5, in6
[pack] out0 ─► [prepend pos] ─► js in0
```

1. `[live.thisdevice]`: its left outlet bangs once the device has loaded and Live
   has restored all `live.*` values. That bang tells js to build the first pattern.
2. `[metro 16n @quantize 16n @active 1]`: a tempo-relative interval locks it to Live's clock
   inside an M4L device. js retimes it with `interval 8n` / `quantize 8n` when
   you change Rate.
   **VERIFIED:** `metro 16n @quantize 16n @active 1` (plus the `1` message above)
   runs with Live's transport and keeps the step counter in time.
3. `[transport]` (9 outlets): a bang makes it output the current song position. Wire
   outlets 0..4 directly, and outlet 5 through `[unpack 0 0]`, into `[pack 0 0 0 0 0. 0 0]` (note the float `0.` for tempo):

   | transport outlet | meaning (expected) | pack inlet |
   |---|---|---|
   | 0 | bars (1-based) | 0 |
   | 1 | beats (1-based) | 1 |
   | 2 | units (ticks inside beat) | 2 |
   | 3 | resolution (ticks per quarter, 480) | 3 |
   | 4 | tempo (BPM, float) | 4 |
   | 5 | time sig list `num den` | `[unpack 0 0]` left ─► 5, right ─► 6 |
   | 6 | transport state (0/1) | unused |
   | 7 | raw ticks | unused |
   | 8 | clocksource list | unused |

   Confirmed in Max 8 (Live 11). transport fires right to left, so bars, the hot
   pack inlet, arrives last.
4. js builds the position in one frame from Live's bar numbers, which count true
   bars whatever the meter: each bar starts where the one before it ended, so a
   time signature change neither restarts nor skips the pattern. A lower bar
   number, or an earlier point in the same bar, is a jump back. The step is
   counted from the bar where playback started: a late tick plays its own step, a
   tick up to a quarter step early plays the step it is about to be, a repeat
   plays nothing. Stop and Play come from a `LiveAPI` observer on `live_set
   is_playing` inside the js (its call at set-up is ignored): Stop clears the
   clock, Play notes the time and Live's position (`get_current_beats_song_time`),
   trusted only when `current_song_time` is within a quarter beat of `start_time`
   (the callback can still read where Stop left the playhead). [transport]
   sometimes reports a stale position on the first tick after Play (seen in Live:
   1.4.1 for a Play from 1.1.1): a first tick more than a step and a half ahead of
   Play's first step (the first step at or after Play) moved on by the time since,
   or that far behind it (unless the loop is on and Play starts within two steps
   of its end, where the first tick may wrap, or it comes a bar or more after Play,
   a count-in), is moved
   to where a real first tick would be (Play's first step plus whole late steps).
   Lateness is counted from Play's first step, so a Play mid-step at a coarse Rate
   starts on the next step. If the first tick after Play arrives a step or more
   later than that (and more than 30 ms, for observer and audio latency), it
   plays the step Play started on (measured in time, not position, so meter
   history can't mislead it). A first tick about a whole bar or more after Play
   (a count-in, allowing for a late callback) is not late, and bars before 1 (a count-in) play nothing. A bar cut
   short by a time signature marker inside it is caught by time: a next bar's
   first step (or second, after a tick taken early) that comes a step after a
   steady tick, far sooner than the full bar would take, starts on that next step.
   A tick within a quarter step of a bar line counts as a new step even when the
   bar line is half a step on (odd meters at coarse Rates), unless the tick before
   it came within a quarter step of the line (it took that step early). A Play long after
   the last tick starts over even if a stray tick came after Stop. A jump back while playing (loop
   wrap, Play again) starts the pattern over at the bar it lands in; a stall or a
   jump ahead keeps the grid. Changing Rate or Reset while playing keeps playing
   in place. The pattern index is `step % steps`.

   Known limits: a loop one step long plays its step once (every pass looks like a
   repeat); a stale first tick is caught only when the Play callback comes before
   it, Live's position at Play is where Play starts, and it is more than a step
   and a half off, and not behind Play near a loop end or after a count-in (else it plays its step and the next real tick starts over),
   and Play's position is read in the first tick's meter; a locate between Play
   and its first tick to over a step and a half earlier is taken as stale; Live's
   position ticks are read as 60 to a sixteenth (all values seen in Live logs),
   less how far the playhead moved on before the callback (`current_song_time` minus
   `start_time`), and a Play within 4 ticks past a step counts as on it (a
   true Play 2–5 ticks past a step with a stale first tick, mostly at 1/32, can start
   a step early and skip the next: rounding and a real offset look the same); a first tick late past a bar line with a
   different meter takes the bar before as the current meter; a jump ahead over
   meter changes counts the skipped bars in the current meter (it lands on the
   bar grid); a Play callback that itself arrives late shortens the catch-up; a
   stray tick after Stop plays its step; a locate exactly onto the next bar line
   from mid-bar (Global Quantization below 1 Bar) looks like a short bar and
   continues the count; at 1/32 above 250 BPM a first tick one step late is taken
   as on time (30 ms latency allowance); in a bar one step long (1/4 at Rate 1/4)
   a first tick one step late reads as a count-in; a tick more than 0.4 of a step
   early in mid-bar is taken as a repeat (that one step is lost, the grid holds);
   Play mid-step with snap off can start a step later when Live's position at
   Play is not known; an early tick at the line
   after a bar cut half a step off the grid (an 8th short at Rate 1/4) loses a
   step; x/16 meters at Rate 1/4 (bar line a quarter step on) lose a step at
   each bar line; with a
   count-in at Rate 1/16, a Play callback about 95 ms or more late (at 120 BPM) reads the first tick
   as late; a change to a coarser Rate where the bar grid sits half a new step off
   the step grid (after a bar cut an 8th short, say) can drop the first new step. Set `CLOCK_LOG_PATH` in markov.js to a
   file path to log every tick and decision when chasing a clock problem in Live.

**Fallback clock** (if transport gives you trouble): connect `metro out0`
straight to `js in0`. A bang advances an internal counter. Send `reset` (for
example from a `[live.observer]` on `live_set is_playing`) to restart at step 0.
Send tempo as `tempo <bpm>` so grace-note timing stays right.

**Timing note:** `pos`, `bang`, `reset` and `tempo` are marked `.immediate = 1` in
markov.js, so they run in Max's high-priority scheduler thread, not the UI
thread, which avoids js jitter.
**VERIFIED:** Max 8's js accepts the `immediate` property without errors, and the
clock stays in time. Turn on **Overdrive** (Options menu); in M4L it follows Live's
settings. js does no patcher scripting from those functions. UI refresh is
deferred through `[deferlow]` (§6).

---

## 5. Persistence

Parameters live in two places:

* **Scalars** (steps, seed, macros, roll dials, ...) are `live.*` objects. Live
  saves them with the Set and they can be automated. Nothing else is needed.
  autopattr is not required in M4L for `live.*` objects.
* **Structure** (state names/notes/rest flag, the NxN matrix, the rule list) is
  saved as one flat list in a `[pattr]` blob:

```
js out4 ─► [pattr markovdata] in0
[pattr markovdata] out0 ─► js in1
```

Inspector for `[pattr markovdata]`: **Parameter Mode Enable** on,
**Type: Blob**, **Initial Enable** off.
**VERIFIED:** pattr with Parameter Mode on and Type Blob saves the states, matrix
and rules with the Live Set. A renamed state, an edited cell and a rule all came
back after reopening the Set. (Fallback if your Max lacks Blob: `[pattrstorage]` +
`[autopattr]` with `@savemode 0` and parameter mode.)
If pattr echoes the value back out when it receives it, that's fine. js ignores
its own echo.

Load order doesn't matter. If pattr restores before or after the States
numbox, the result is the same.

---

## 6. UI

Turn on **Presentation** mode (Cmd-Opt-E) and, in the patcher Inspector, **Open in
Presentation**. The device view is 169 px tall. Put each section below in its
own visibly separate panel (use a `[live.comment]` header or a `[panel]`
background) so the optional layers don't look like part of the matrix editor.

Every `live.*` object below gets its cord into js through `[prepend <word>]`.
Give each one a unique **Long Name** and **Short Name** in the Inspector, using
the names in the table. Those names are what Live shows for automation.

### 6a. Display plumbing

```
js out2 ─► [route step refresh seedui]
             out0 ─► [number]                        (current step, display only)
             out1 ─► [deferlow] ─► [message refreshui] ─► js in0
             out2 ─► Seed live.numbox in0            (dice result; numbox then sends `seed`)
```

js updates these objects directly by their **Scripting Name** (Inspector):

| Scripting Name | Object | Shows |
|---|---|---|
| `status` | `[comment]` | "ok seed 1234" or "changed: click Apply" |
| `start_name` | `[comment]` | name of the start state |
| `rules_menu` | `[umenu]` | the rule list |
| `cell_r_c`, `name_i`, `note_i`, `rest_i`, `sum_i`, `lane_i` | see 6c | matrix and states |

**VERIFIED:** js updates the UI through `getnamed(name).message("set", ...)` and
hides unused matrix slots when the patch is locked. If a name is
missing, js posts one warning to the Max console and carries on.

### 6b. Core section (must-have)

Click-by-click version of all of §6: [UI_WALKTHROUGH.md](UI_WALKTHROUGH.md).
**Live parameter Type "Int" is limited to 0..255**, so Steps and Seed must be Type Float with Unit Style Int (the JS rounds them).

| Object | Long name | Range / type | Init | Cord |
|---|---|---|---|---|
| `live.numbox` | Steps | int 1..512 | 16 | `[prepend steps]` |
| `live.numbox` | Seed | int 0..16777215 | 1234 | `[prepend seed]` |
| `live.button` | New Seed | | | `[t b] -> [message dice]` |
| `live.button` | Regenerate | | | `[t b] -> [message regenerate]` |
| `live.toggle` | Seeded | 0/1 | 1 | `[prepend seeded]` |
| `live.toggle` | Auto Regen | 0/1 | 0 | `[prepend autoregen]` |
| `live.numbox` | States (hidden; the Map tab's Notes box sends `numstates`) | int 2..8 | 5 | `[prepend statesparam]` |
| `live.numbox` | Start | int 1..8 | 1 | `[prepend start]` |
| `live.menu` | Rate | items `1/4 1/8 1/16 1/32` | 2 | `[prepend ratemenu]` |
| `live.numbox` | Velocity | int 1..127 | 100 | `[prepend velocity]` |
| `live.dial` | Gate | float 0.05..1 | 0.5 | `[prepend gate]` |
| `live.button` | Normalize | | | `[t b] -> [message normalize]` |

For each `live.*`, open the Inspector, tick **Initial Enable** and enter the
Init value.
**VERIFIED:** `live.*` objects send out their restored value when the device
loads, before `[live.thisdevice]` bangs. After reopening the Set, Steps 12 and
Seed 777 produced the same pattern as before, so no extra wiring is needed.
(If a value ever doesn't arrive, wire `[live.thisdevice] -> [t b]` into that
object's inlet: a bang makes a `live.*` object re-send its value.)

Seed range: Live stores parameters as 32-bit floats, which are exact only up to
2^24, so the UI seed is capped at 16777215. The engine itself takes any uint32.

Seeded off means live randomness: js picks a fresh seed every time the pattern
wraps to step 0. The seed it picked shows in `status`; type it into Seed to
keep that pattern.

### 6c. Matrix grid and state table (use the builder)

This part is 8x8 + 8x3 objects, so script it rather than wiring it by hand:

1. Add `[js markov_ui_builder.js]`, plus a `[message build]` and a
   `[message clean]` wired into it.
2. Make sure the `[js markov.js]` Scripting Name is `markov`.
3. Unlock the patch and click `build`. It creates, at about x=900 in patching
   view and in presentation:
   * `flonum` `cell_r_c` -> `[prepend cell r c]` -> js (64 cells),
   * `textedit` `name_i` -> `[prepend statename i]`, `number` `note_i` ->
     `[prepend statenote i]`, `toggle` `rest_i` -> `[prepend staterest i]`,
   * `comment` `sum_i` (row sums) and `comment` `lane_i` (pattern lanes).
4. Save. You can delete the builder now.

**VERIFIED:** the builder's `patcher.newdefault`, `patcher.connect`,
`Maxobj.varname`, `Maxobj.setattr` and `Maxobj.setboxattr("presentation_rect", ...)`
calls all work in Max 8, and so do `markov_layout.js`'s (all 33 controls found and
placed). If attribute setting ever fails, it posts "skipped attribute" and goes on. Then just
drag the objects into place in presentation yourself.

Doing it by hand instead: make the same objects with the same Scripting Names
and `[prepend]` cords. You only need as many slots as you plan to use; js skips
any that are missing.

Matrix editing works like the web prototype: typing a cell does **not**
auto-normalize. The row-sum readout shows the drift. Click Normalize, or send
`normalizerow r`. The sampler normalizes rows when it reads them, so an
unnormalized row can never crash anything. The matrix is not automatable on
purpose, because 64 automation lanes would just be noise.

### 6d. Macros section

| Object | Long name | Range | Init | Cord |
|---|---|---|---|---|
| `live.dial` | Density | float -1..1 | 0 | `[prepend density]` |
| `live.dial` | Stickiness | float -1..1 | 0 | `[prepend stickiness]` |

Each scales one column per row by 2^(±3·value) and then renormalizes (density
scales the Rest column, stickiness the self-transition), just like the
prototype. They never touch the stored matrix.

### 6e. Roll layer (separate panel: "Rolls / grace notes")

| Object | Long name | Range | Init | Cord |
|---|---|---|---|---|
| 8 × `live.dial` | Roll 1 … Roll 8 | float 0..1 | 0 | `[prepend rollchance 0]` … `[prepend rollchance 7]` |
| `live.numbox` | Roll Count | int 1..4 | 1 | `[prepend rollcount]` |
| `live.dial` | Roll Offset | float 0..0.95 | 0.5 | `[prepend rolloffset]` |
| `live.dial` | Roll Velocity | float 0.05..1 | 0.55 | `[prepend rollvel]` |

Roll dials map to state **slots** (row 1..8), not to names. Changing these dials
re-runs only the roll pass. The base sequence stays the same, and the roll pass
has its own PRNG stream, so it never shifts the main pattern.

### 6f. Step-weight rules (separate panel: "Step weights")

```
[textedit] (lines 1, keymode 1 = Enter sends) ─► js in0     (sends "text ...", parsed as a rule)
[umenu] scripting name rules_menu, out0 (index) ─► [prepend selectrule] ─► js in0
live.button "Remove Rule" ─► [t b] ─► [message removerule] ─► js in0   (removes the selected rule)
live.button "Clear Rules" ─► [t b] ─► [message clearrules] ─► js in0
```

Rule syntax (one per Enter):

```
Snare step % 3 == 0 x2        modulo rule: steps 3, 6, 9 ... Snare weight x2
Kick step in [3, 7, 19] x0    list rule: never draw Kick at steps 3, 7, 19
Hats step % 4 == 2 1.5        "x" is optional
```

* `step` is the 0-based index being drawn. Step 0 is the start state and is
  never drawn, so rules can't affect it.
* When several rules match the same state and step, their multipliers multiply.
  Multipliers go from 0 to 16.
* A rule whose state name doesn't exist is kept but does nothing, with a
  warning in the console. If you rename the state, the rule comes back.
* For the step being drawn, the stored row is copied, the matching entries are
  multiplied, and the copy is renormalized before the draw. The stored matrix
  is never written.

**VERIFIED:** textedit sends the rule on Return. `Kick step in [4 8] x0` and
`Snare step % 4 == 2 x8` were accepted, and Remove Rule deletes the selected one.
**Commas, as in `[3, 7, 19]`:** the JS side is tested for every way a comma can arrive (inside
a word like `[3,` or as its own atom `,`). **VERIFY (not tested in Max):** whether the text box
ever splits a typed comma into a separate message; if it did, only the part before the comma
would arrive. Workaround if seen: type spaces instead of commas.

---

## 7. Freeze and save

1. Save the patch (Cmd-S), then close the Max editor. Live reloads the device.
2. Back in Max, click **Freeze Device** (the snowflake in the bottom toolbar) and
   save again. Freezing copies `markov.js` into the .amxd so the device runs on
   any machine. To edit the JS later, unfreeze first. While it's unfrozen,
   `autowatch = 1` reloads the file every time you save it.

---

## 8. Debugging

* Send `dump` to `js in0` (put a `[message dump]` in the patch) to print states,
  matrix, seeds, rules and the full sequence to the Max console.
* Same seed + same settings gives the same sequence in the device and in the web
  prototype. The parity tests (`device/test`) check this bit for bit.
* `status` reads "changed: click Apply" after any edit that affects the
  sequence, unless Auto Regen is on. That matches the prototype.

## Message reference (js in0)

| Message | Args | Effect |
|---|---|---|
| `loaded` | | device ready: retime clock, generate, refresh UI |
| `regenerate` / `dice` / `seed n` | | regenerate; dice picks a random seed and routes it through the Seed box |
| `steps n`, `start n` (1-based), `seeded 0/1`, `autoregen 0/1` | | core params |
| `density f`, `stickiness f` | -1..1 | macros |
| `velocity n`, `gate f`, `rate 4/8/16/32`, `ratemenu 0..3` | | playback |
| `numstates n` | 2..16 (UI 8) | add/remove states at the end, matrix grows/shrinks like the prototype |
| `statesparam n` | 2..8 | the hidden States parameter (automation, MIDI mapping, presets); acts like `numstates` when its value changes |
| `statename i name`, `statenote i n` (-1 = silent), `staterest i 0/1` | 0-based i | state table (one rest state max) |
| `cell r c v`, `normalize`, `normalizerow r` | | matrix |
| `rollchance slot f`, `rollcount n`, `rolloffset f`, `rollvel f` | | roll layer |
| `rule <text>` / `text <text>`, `selectrule i`, `removerule` (selected) or `removerule i`, `clearrules` | | step-weight rules |
| `pos bars beats units res tempo num den` | | clock (from transport) |
| `bang`, `reset`, `tempo f` | | fallback clock |
| `init` | | factory reset: states, matrix, rules and every knob (from the Reset button) |
| `refreshui`, `dump` | | UI / debug |
