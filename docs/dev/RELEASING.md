# Releasing Seed Runner

How to turn the source in `device/` into a clean, frozen `device/Seed Runner.amxd`
and publish it. Follow it top to bottom for every release.

## 1. Code

1. Bump `VERSION` in [device/src/markov.js](../../device/src/markov.js). The device shows it
   in the bottom-right corner of the Drums tab (`v0.1.0`).
2. Run every check from the repo root:

   ```bash
   npm test             # device + simulator
   npm run build        # simulator type check + build
   npm run check:links  # docs links
   ```

## 2. Build the device (no Max needed)

```bash
npm run build:device
```

[scripts/build-device.mjs](../../scripts/build-device.mjs) edits the frozen `.amxd` directly:

1. embeds the current `device/src/markov.js`,
2. applies the Info View text and short names from [device/src/ui-text.mjs](../../device/src/ui-text.mjs),
3. sets the device description with the version,
4. resets the saved state to the factory defaults (it runs `markov.js` to get them),
5. copies the device and its presets (`device/presets/*.json`) to your User Library, replacing the copy there (skipped on CI or with `-- --only-build`).

It fails if any control in `ui-text.mjs` is missing from the patch. The tests in
`device/test/` check the file format round-trips byte for byte and that the build is
idempotent.

## 3. Only when the patch itself changes (new objects or cords)

Code and text changes never need Max. Structural changes do:

1. In Live, open the device editor and click the **snowflake** to unfreeze. Max copies the
   frozen files to `~/Documents/Max 8/Max for Live Devices/Seed Runner Project/code/` and
   loads `markov.js` from **there** from now on (not from next to the `.amxd`).
2. Copy the new `device/src/markov.js` into that `code/` folder. To make the `[js]` object
   reload it, create a one-shot `[js reload_markov.js]` box (it runs on creation) with:

   ```js
   inlets = 1;
   outlets = 0;
   var target = this.patcher.getnamed("markov");
   if (target) target.message("compile");
   ```

3. Make the patch change, delete any temporary boxes, click the snowflake to **freeze**
   (console: `Adding file markov.js`, `freeze complete`), save, close the editor.
4. Copy the saved `.amxd` from your User Library to `device/Seed Runner.amxd`, then run
   step 2 above so the text, version and factory state are applied.

## 4. Check the file

`npm test` checks the built device: every control labelled, the current `markov.js`
embedded, the factory state saved, the build idempotent. To look at the saved state
yourself:

```bash
node --input-type=module -e "import {parseAmxd,readPatcher} from './scripts/amxd.mjs'; import {readFileSync} from 'node:fs'; const p=readPatcher(parseAmxd(readFileSync('device/Seed Runner.amxd'))).patcher; console.log(p.boxes.find(b=>b.box.varname==='markovdata').box.restore.join(' '))"
```

## 5. Fresh-drop test

Drop the device onto a **new** MIDI track (from the browser, Max for Live > Max MIDI Effect).
It must show the version, Kick/Snare/Hats/Perc/Rest, Seed 1234, Steps 16 and no rules. Delete
the test track afterwards.

## 6. Publish

1. Update `CHANGELOG.md`.
2. Commit and push, then tag: `git tag v<version> && git push --tags`.
3. Create a GitHub Release from the tag. Attach `Seed-Runner-v<version>.zip` holding a folder
   with `Seed Runner.amxd` (and the presets). Don't attach the bare `.amxd`: GitHub turns the
   spaces into dots, and Live shows the file name as the device's title.
4. **maxforlive.com listing** (owner action, needs their account): upload
   `device/Seed Runner.amxd` and update the text: https://maxforlive.com/library/device/17588/markov-kit
