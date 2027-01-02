import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import coreConfig from './vitest.config.ts';
import { missingSuiteDirs, resolveSiblingSuite } from './scripts/lib/siblingSuites.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const suite = resolveSiblingSuite(here, 'erp');
const sourceRoots = suite.testDirs.map((directory) => realpathSync(directory));

export default defineConfig((configEnv) => {
  const missing = missingSuiteDirs(suite, sourceRoots);
  if (missing.length > 0) {
    throw new Error(
      `${suite.title} release tests require the ${suite.repo} source: ${missing.join(', ')}`,
    );
  }
  const config = typeof coreConfig === 'function' ? coreConfig(configEnv) : coreConfig;
  const testPatterns = sourceRoots.map((directory) => `${directory}/**/*.{test,spec}.{ts,tsx}`);
  return {
    ...config,
    resolve: {
      ...config.resolve,
      alias: {
        ...(config.resolve?.alias ?? {}),
        '@test': path.join(here, 'test'),
      },
    },
    test: {
      ...config.test,
      // Vitest only asks Vite to transform untested files inside the project root.
      root: path.join(suite.repoRoot, 'web'),
      include: testPatterns,
      setupFiles: [path.join(here, 'test/setup.ts')],
      coverage: {
        ...config.test?.coverage,
        allowExternal: true,
        reportsDirectory: path.join(here, 'coverage/erp'),
        include: sourceRoots.map((directory) => `${directory}/**/*.{ts,tsx}`),
        exclude: [...testPatterns, '**/__tests__/**', '**/*.generated.ts'],
      },
    },
  };
});
