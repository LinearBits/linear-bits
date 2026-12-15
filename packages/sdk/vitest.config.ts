import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Test the pack contract against the animation runtime's source rather than its built `dist` exports.
  resolve: {
    alias: {
      '@linear-anim/runtime': fileURLToPath(new URL('../anim-runtime/src', import.meta.url)),
    },
  },
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'platform',
          environment: 'happy-dom',
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
          exclude: ['src/plugin/**'],
        },
      },
      {
        // Pack contract and course tooling run in Node: the course site builders read
        // their assets through `file:` URLs, which happy-dom's URL global rejects.
        extends: true,
        test: {
          name: 'plugin',
          environment: 'node',
          include: ['src/plugin/**/*.test.ts', 'course/**/*.test.mjs'],
        },
      },
    ],
  },
});
