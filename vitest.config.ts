import { defineConfig } from 'vitest/config';

// One test run for the whole repo: simulator engine + Max for Live device.
// Coverage (npm run coverage) measures the simulator and the build scripts. device/src/markov.js
// runs inside a Node VM the way Max runs it, so V8 coverage can't see it; its behavior is
// covered by device/test instead.
export default defineConfig({
  test: {
    include: ['simulator/src/**/*.test.ts', 'device/test/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['simulator/src/**/*.ts', 'scripts/**/*.mjs', 'device/src/**/*.mjs'],
      exclude: ['**/*.test.ts', 'simulator/src/ui/**', 'simulator/src/main.ts', 'scripts/preview-views.mjs'],
      reporter: ['text-summary', 'text', 'html'],
      reportsDirectory: 'coverage',
      // CI fails if coverage drops below the project's 80% minimum.
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
