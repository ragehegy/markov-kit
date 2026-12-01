# Releasing Markov Kit

How to turn the source in `device/` into a clean, frozen `device/Markov Kit.amxd`
and publish it. Follow it top to bottom for every release.

## 1. Code

1. Bump `VERSION` in [device/src/markov.js](../../device/src/markov.js). The device shows it
   in its status line (`v0.1.0  ok  seed 1234`).
2. Run every check from the repo root:

   ```bash
   npm test             # device + simulator
   npm run build        # simulator type check + build
   npm run check:links  # docs links
   ```

## 2. Load the new code into the device

**Where an unfrozen device reads its files.** Clicking the snowflake to **unfreeze** makes
Max create a project folder and copy the frozen files into it:

```
~/Documents/Max 8/Max for Live Devices/<Device Name> Project/code/markov.js
```

From then on the device loads `markov.js` from that `code/` folder, **not** from the
folder next to the `.amxd`. Any `.js` file next to the `.amxd` is copied to a
`discarded/` folder in the project. So:

1. In Live, open the device editor (the Edit button in the device title bar).
2. Click the **snowflake** to unfreeze. The Max Console prints where it wrote the files.
3. Copy the new `device/src/markov.js` into that project's `code/` folder.
4. Make the `[js markov.js]` object reload. A one-shot way that needs no wiring: save
   this as `reload_markov.js` in the same `code/` folder, create a `[js reload_markov.js]`
   box anywhere (it runs on creation), then delete the box:

   ```js
   inlets = 1;
   outlets = 0;
   var target = this.patcher.getnamed("markov");
   if (target) target.message("compile");
   ```

5. Check: the status line now shows the new version.

## 3. Reset to the factory state

The device saves whatever state it is in. Before freezing, put it back to defaults:

1. Lock the patch (Cmd-E) and click **Reset** (sends `init`). Everything returns to the
   factory state: 5 states, default matrix, no rules, empty rule box, every knob at its
   initial value.
2. Check the status line: `v<version>  ok  seed 1234`.

## 4. Freeze and save

1. Delete any temporary helper boxes (layout or builder scripts, one-shot scripts).
2. Click the snowflake to **freeze**. The console should print `Adding file markov.js`
   and `freeze complete`.
3. Save (Cmd-S). Close the editor.
4. Copy the saved `.amxd` from your User Library into the repo:

   ```bash
   cp ~/Music/Ableton/User\ Library/Presets/MIDI\ Effects/Max\ MIDI\ Effect/Markov\ Kit.amxd device/
   ```

5. Check the file has no leftover test state. The saved `pattr` data must list the default
   states and end with `0` (no rules):

   ```bash
   strings "device/Markov Kit.amxd" | grep -o '"restore" : \[[^]]*\]'
   strings "device/Markov Kit.amxd" | grep -c "function init()"   # 1 = new code is frozen in
   ```

## 5. Fresh-drop test

Drop the device onto a **new** MIDI track (from the browser, Max for Live > Max MIDI Effect).
It must show the version, Kick/Snare/Hats/Perc/Rest, Seed 1234, Steps 16 and no rules. Delete
the test track afterwards.

## 6. Publish

1. Update `CHANGELOG.md`.
2. Commit and push, then tag: `git tag v<version> && git push --tags`.
3. Create a GitHub Release from the tag. Attach the `.amxd` renamed to
   `Markov Kit v<version>.amxd`, plus the presets.
4. **maxforlive.com listing** (owner action, needs their account): update the listing with
   the new file and changelog.
