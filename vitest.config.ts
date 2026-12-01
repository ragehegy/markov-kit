import { defineConfig } from 'vitest/config';

// One test run for the whole repo: simulator engine + Max for Live device.
export default defineConfig({
  test: {
    include: ['simulator/src/**/*.test.ts', 'device/test/**/*.test.ts'],
    environment: 'node',
  },
});
