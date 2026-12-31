import { availableParallelism } from 'node:os';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const configuredMaxWorkers = Number(process.env.VITEST_MAX_WORKERS);
const defaultMaxWorkers = Math.max(1, Math.min(availableParallelism(), 8));

const TEST_FILE_PATTERNS = ['src/**/*.{test,spec}.{ts,tsx}'];
// `.claude/worktrees/**` holds full sibling checkouts of this monorepo. Left in,
// the include glob walks into each one and collects every other app's tests too
// — a run ballooned from 759 files to 3,934 and reported 251 "failures" that
// were really other packages executed without their own setup/config.
const TEST_RUN_EXCLUDES = ['dist/**', 'coverage/**', 'node_modules/**', '**/.claude/worktrees/**'];
const GENERATED_SOURCE_PATTERNS = ['src/plugins/_generated/**', 'src/content/_generated/**'];

// vite.config.ts exports a callback form (defineConfig(({ mode }) => ...)); vitest's
// mergeConfig can't merge two callbacks, so resolve it to a plain config first.
export default defineConfig((configEnv) =>
  mergeConfig(typeof viteConfig === 'function' ? viteConfig(configEnv) : viteConfig, {
    ssr: {
      noExternal: [/@linearbits\//],
    },
    test: {
      environment: 'node',
      globals: true,
      // Surface failures immediately by default; opt in with VITEST_CI_RETRY=<n> only when triaging flakes.
      retry: Number.parseInt(process.env.VITEST_CI_RETRY ?? '0', 10) || 0,
      // Keep child-process forks: worker_threads share process-wide ICU TZ state,
      // which breaks tests using `vi.stubEnv('TZ', ...)`.
      pool: 'forks',
      maxWorkers:
        Number.isInteger(configuredMaxWorkers) && configuredMaxWorkers > 0
          ? configuredMaxWorkers
          : defaultMaxWorkers,
      include: TEST_FILE_PATTERNS,
      exclude: TEST_RUN_EXCLUDES,
      server: {
        deps: {
          inline: [/@linearbits\//],
        },
      },
      setupFiles: ['./test/setup.ts'],
      execArgv: process.allowedNodeEnvironmentFlags.has('--no-experimental-webstorage')
        ? ['--no-experimental-webstorage']
        : [],
      clearMocks: true,
      restoreMocks: true,
      unstubEnvs: true,
      unstubGlobals: true,
      testTimeout: 20_000,
      hookTimeout: 20_000,
      coverage: {
        provider: 'v8',
        processingConcurrency: 2,
        reporter: ['text', 'json-summary', 'html'],
        reportsDirectory: './coverage',
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          ...TEST_FILE_PATTERNS,
          'src/**/*.{test,spec}.{ts,tsx}',
          'src/**/__tests__/**',
          ...GENERATED_SOURCE_PATTERNS,
        ],
        clean: true,
        cleanOnRerun: true,
        reportOnFailure: true,
        // A ratchet, not an aspiration: these sit a few points under what the
        // suite actually covers today (lines 67.5 / statements 64.7 /
        // functions 61.2 / branches 56.4), so the gate fails on a real
        // regression rather than only on a collapse. They were 40/40/35/40 —
        // ~25 points of silent headroom — and nothing ran them, so coverage
        // could have fallen by a quarter unnoticed. Raise them when the real
        // numbers rise; never lower them to make a red build green.
        thresholds: {
          lines: 64,
          functions: 58,
          branches: 53,
          statements: 61,
        },
      },
    },
  }),
);
