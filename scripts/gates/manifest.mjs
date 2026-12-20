/**
 * The repository's gates, as data. `make check` is `run.mjs --tier release`, and
 * `web/scripts/gates/check-test-lanes.mjs` reads the same records to
 * prove which test files that run reaches, so a gate listed here is a gate that
 * runs and a gate missing from here is not part of the release gate.
 *
 * Record shape:
 *   id       unique kebab-case name, used by --only and --from
 *   tier     one of TIERS
 *   command  one shell command, run by `bash -eu -o pipefail -c` from `cwd`
 *   cwd      optional directory, relative to the repository root (default: root)
 *   env      optional extra environment for the command
 *
 * Order is execution order. The runner stops at the first failing gate.
 */

/**
 * Cheapest first. `--tier <name>` selects that tier and every tier before it, so
 * a tier added in front of `release` stays inside the release gate.
 */
export const TIERS = ['release'];

export const GATES = [
  { id: 'docs-check', tier: 'release', command: 'make --no-print-directory docs-check' },
  { id: 'db-check', tier: 'release', command: 'make --no-print-directory db-check' },
  {
    id: 'runner-compat-attestation',
    tier: 'release',
    command: 'make --no-print-directory check-runner-compat-attestation',
  },
  { id: 'release-contracts', tier: 'release', command: 'npm run test:release-contracts' },
  { id: 'railway-config', tier: 'release', command: 'npm run check:railway-config' },
  { id: 'linearbits-sdk-api', tier: 'release', command: 'npm run check:linearbits-sdk-api' },
  { id: 'linearbits-sdk-test', tier: 'release', command: 'npm run test:sdk' },
  { id: 'installed-packs-test', tier: 'release', command: 'npm run test:sync-installed-packs' },
  { id: 'npm-audit', tier: 'release', command: 'npm audit --omit=dev --audit-level=high' },
  { id: 'learn-format', tier: 'release', command: 'npm --prefix web run format:check' },
  // test:ci is `test` plus --coverage, so the thresholds in vitest.config.ts are
  // enforced here rather than sitting dormant. Same suite, no extra run.
  { id: 'learn-test-ci', tier: 'release', command: 'npm --prefix web run test:ci' },
  { id: 'erp-web-test-ci', tier: 'release', command: 'npm --prefix web run test:erp' },
  { id: 'jobs-web-test-ci', tier: 'release', command: 'npm --prefix web run test:jobs' },
  {
    id: 'memory-language-web-test-ci',
    tier: 'release',
    command: 'npm --prefix web run test:memory-language',
  },
  // test:ci already ran every Learn Vitest and server test. The after-tests
  // lane still runs static content validators.
  {
    id: 'learn-static-checks',
    tier: 'release',
    command: 'npm --prefix web run check:all:after-tests',
  },
  {
    id: 'learn-mobile-decks',
    tier: 'release',
    command: 'npm --prefix web run check-mobile-decks',
  },
  { id: 'shared-test', tier: 'release', command: 'npm run test:shared' },
  { id: 'realtime-test', tier: 'release', command: 'npm run test:realtime' },
  { id: 'linearbits-sdk-api-test', tier: 'release', command: 'npm run test:linearbits-sdk-api' },
  { id: 'animations-test', tier: 'release', command: 'npm run test:animations' },
  { id: 'packages-test', tier: 'release', command: 'npm run test:packages' },
  {
    id: 'shared-lint',
    tier: 'release',
    command:
      'LINEARBITS_RELEASE_ROOT="$PWD" && cd packages/shared && "$LINEARBITS_RELEASE_ROOT/node_modules/.bin/eslint" --config "$LINEARBITS_RELEASE_ROOT/packages/eslint.base.mjs" src --max-warnings=0',
  },
  {
    id: 'realtime-lint',
    tier: 'release',
    command:
      'LINEARBITS_RELEASE_ROOT="$PWD" && cd packages/realtime && "$LINEARBITS_RELEASE_ROOT/node_modules/.bin/eslint" --config "$LINEARBITS_RELEASE_ROOT/packages/eslint.base.mjs" src --max-warnings=0',
  },
  {
    id: 'sdk-lint',
    tier: 'release',
    command:
      'LINEARBITS_RELEASE_ROOT="$PWD" && cd packages/sdk && "$LINEARBITS_RELEASE_ROOT/node_modules/.bin/eslint" --config "$LINEARBITS_RELEASE_ROOT/packages/eslint.base.mjs" src --max-warnings=0',
  },
  {
    id: 'edge-workers-test',
    tier: 'release',
    command: 'make --no-print-directory test-edge-workers',
  },
  { id: 'services-test', tier: 'release', command: 'make --no-print-directory test-services' },
  // The in-repo NLP service. Its UI is the /erp/resume-parser module, covered
  // by the Learn gates.
  { id: 'resume-ml-check', tier: 'release', command: 'make --no-print-directory resume-ml-check' },
  // typecheck:all, not typecheck:ci-core — the latter is linear-learn alone.
  { id: 'typecheck-all', tier: 'release', command: 'npm run typecheck:all' },
  // Production build shape for Learn: animations now ship inside this bundle.
  // Measure the same plain artifact Railway builds. typecheck-all above covered
  // the browser and script TypeScript passes.
  {
    id: 'learn-build',
    tier: 'release',
    command: 'npm run build:ci-core',
    env: {
      SKIP_BUILD_TYPECHECK: '1',
      LINEARBITS_REQUIRE_ERP_SOURCE: '1',
      LINEARBITS_REQUIRE_JOBS_SOURCE: '1',
      LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE: '1',
      LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE: '1',
      LINEARBITS_REQUIRE_COURSES_SOURCE: '1',
      LINEARBITS_REQUIRE_ENCYCLOPEDIA_SOURCE: '1',
      VITE_API_SERVER_URL: 'https://linearbits.com',
      VITE_PUBLIC_APP_URL: 'https://linearbits.com',
    },
  },
  // Post-build Node budget gates run on that dist. Browser-backed offline
  // validation requires headless Chrome and is run separately when relevant.
  {
    id: 'learn-bundle-budget',
    tier: 'release',
    command: 'npm --prefix web run check:bundle-budget',
  },
  {
    id: 'learn-pwa-budget',
    tier: 'release',
    command: 'npm --prefix web run check:pwa-budget',
  },
  { id: 'backend-check', tier: 'release', command: 'make backend-check' },
];
