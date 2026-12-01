import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The simulator lives in its own folder; run it from the repo root with `npm run sim`.
// base './' so dist/index.html opens from any folder.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
});
