import { defineConfig } from 'vitest/config';

// base './' so dist/index.html opens from any folder (and file://).
export default defineConfig({
  base: './',
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
