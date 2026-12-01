import { defineConfig } from 'vitest/config';

// Run from repo root: npx vitest run --config max-device/test/vitest.config.ts
export default defineConfig({
  test: { include: ['max-device/test/**/*.test.ts'], environment: 'node' },
});
