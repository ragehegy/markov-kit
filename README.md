# Markov Pattern Simulator

Web prototype of a Max for Live Markov drum device. Spec: [docs/simulator-design.md](docs/simulator-design.md).

- **The Max for Live device** (Live 11 Suite, working proof of concept): [max-device/](max-device/README.md)
- **Plan to a public release:** [docs/ROADMAP.md](docs/ROADMAP.md)

```bash
npm install
npm run dev      # opens the app with the default 5-state matrix
npm test         # engine + store tests (Vitest)
npm run build    # static build in dist/, serve with `npm run preview`
```

## Layout

- `src/engine/` pure TypeScript, no DOM, no `Math.random`. Ports to Max `[js]`/`[v8]`.
  `prng.ts`, `matrix.ts`, `sampler.ts`, `slice.ts`, `export.ts`, `project.ts` (load validation), `types.ts`.
- `src/store.ts` immutable reducer, single `AppState`, selectors.
- `src/ui/` one file per panel. `src/main.ts` wiring + localStorage autosave.

## Decisions where the spec left a choice

- **Step 0 = start state.** Each later step is sampled from the previous step's effective row.
- **Regenerate is explicit** (maps to the device Generate button). Editing matrix/params shows
  "settings changed: press Regenerate". Removing a state or loading a project regenerates
  automatically, since old indices become invalid. The dice button reseeds and regenerates.
- **Stationary:** plain power iteration per spec; if it does not converge (periodic chains such as
  strict alternation), it retries on the lazy chain `(P+I)/2`, which has the same stationary
  distribution and always converges.
- **Slice without wrap** clamps start so the window stays inside the sequence; with wrap, any start.
  Exported `length` is the number of steps actually in the slice.
- **State names must be unique** (they key the `lanes` object). Duplicate renames are rejected.
- **All-zero rows** (possible mid-edit) sample as uniform.
- Graph "show effective" switches edge labels to post-macro values (read-only); matrix shows
  effective as a muted second number whenever a macro is off-center.
- `dist/` uses ES modules, so open it via `npm run preview` (browsers block module scripts on `file://`).
