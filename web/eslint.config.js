import { fileURLToPath } from 'node:url';

import eslint from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

import { FILE_SIZE_RATCHET, MAX_PRODUCTION_FILE_LINES } from './scripts/lib/fileSizeRatchet.mjs';
import { SIBLING_SUITES } from './scripts/lib/siblingSuites.mjs';
import {
  APPS_DIR,
  buildForbiddenMap,
  buildSubLayerForbiddenMap,
  COMPOSITION_ROOTS,
  LAYER_ALLOW,
  LAYERS,
  SEALED_APP_NAMES,
  SEALED_APPS,
  SHELL_BARREL_ONLY_ZONES,
  SHELL_FEATURES,
  slicePathOf,
} from './scripts/lib/layers.mjs';

/**
 * Sealed sub-applications under `src/surfaces/`, derived from SEALED_APPS in
 * scripts/lib/layers.mjs so this config and check-boundaries.mjs agree.
 */
const appRoot = (app) => `./src/${SEALED_APPS[app].root}`;

/** Downward sub-layering inside each app, plus its pure sub-layers. */
function buildSubAppInternalZones(app) {
  const { layerAllow, universal, pureSubLayers } = SEALED_APPS[app];
  const zones = [];
  const forbiddenMap = buildSubLayerForbiddenMap(layerAllow, universal);
  for (const [sourceSub, forbiddenSubs] of Object.entries(forbiddenMap)) {
    for (const forbiddenSub of forbiddenSubs) {
      zones.push({
        target: `${appRoot(app)}/${sourceSub}`,
        from: `${appRoot(app)}/${forbiddenSub}`,
        message: `Sub-app layer boundary: ${app}/${sourceSub} must not import ${app}/${forbiddenSub}`,
      });
    }
  }
  for (const [sub, learnerLayers] of Object.entries(pureSubLayers)) {
    for (const layer of learnerLayers) {
      zones.push({
        target: `${appRoot(app)}/${sub}`,
        from: `./src/${layer}`,
        message: `Sub-app layer boundary: ${app}/${sub} must not import outer ${layer} modules`,
      });
    }
  }
  return zones;
}

const subAppInternalZones = SEALED_APP_NAMES.flatMap(buildSubAppInternalZones);

const SUB_APP_COMPOSITION_ROOTS = SEALED_APP_NAMES.flatMap((app) =>
  SEALED_APPS[app].compositionRoots.map((rel) => `src/${SEALED_APPS[app].root}/${rel}`),
);

/**
 * Layer boundary zones, derived from the manifest in scripts/lib/layers.mjs so
 * this config and check-boundaries.mjs cannot drift apart. Dependency direction
 * flows downward only (design at the bottom, shell at the top).
 */
const FORBIDDEN = buildForbiddenMap();

function buildBoundaryZones() {
  const zones = [];
  for (const [sourceLayer, forbiddenTargets] of Object.entries(FORBIDDEN)) {
    for (const forbiddenLayer of forbiddenTargets) {
      zones.push({
        // eslint-plugin-import: zone applies when the importing file is under `target`;
        // imports resolving under `from` are forbidden.
        target: `./src/${sourceLayer}`,
        from: `./src/${forbiddenLayer}`,
        message: `Layer boundary: ${sourceLayer} must not import ${forbiddenLayer}`,
      });
    }
  }
  return zones;
}

const boundaryZones = buildBoundaryZones();

/**
 * The route entries that hold the only lazy edges into the sealed apps, the
 * sibling suites and the Experiments Lab: the route table, and the two shell
 * page wrappers the `admin` and `experiments` pages declare in their
 * `*.route.ts`. Each keeps every other layer boundary (see the block below).
 */
const ROUTE_ENTRY_FILES = [
  'src/shell/routing/routes.tsx',
  'src/shell/routing/pages/AdminEntryRoute.tsx',
  'src/shell/routing/pages/ExperimentsRoute.tsx',
];

/**
 * Every app is a one-way dependency: it may import the learner app's seams, the
 * learner app (and every other app) may not import it. `no-restricted-imports`
 * below covers static specifiers in every spelling; these zones are what also
 * cover `import()`, which is the exact form the legitimate edges use (the lazy
 * routes in `ROUTE_ENTRY_FILES`, exempted per-file below) — so a
 * lazy edge added anywhere else would otherwise slip through and pull the app's
 * whole dependency tree back into a learner chunk.
 */
const sealedAppZones = SEALED_APP_NAMES.flatMap((app) => {
  const runtimeSubLayers = SEALED_APPS[app].moduleRuntimeSubLayers;
  const [, domain, leaf] = SEALED_APPS[app].root.split('/');
  const outsideTargets = [
    './src/*',
    `./src/!(${APPS_DIR})/**`,
    `./src/${APPS_DIR}/*`,
    `./src/${APPS_DIR}/!(${domain})/**`,
    `./src/${APPS_DIR}/${domain}/*`,
    `./src/${APPS_DIR}/${domain}/!(${leaf})/**`,
  ];
  const message = `Nothing outside ${SEALED_APPS[app].label} may import it. Its only entries are the lazy imports in its route entry under src/shell/routing; shared code belongs in src/lib, src/design or @linearbits/shared.`;
  if (!runtimeSubLayers?.length) {
    return [
      {
        target: outsideTargets,
        from: appRoot(app),
        message,
      },
    ];
  }
  const blockedSubLayers = Object.keys(SEALED_APPS[app].layerAllow).filter(
    (sub) => !runtimeSubLayers.includes(sub),
  );
  return [
    {
      target: ['./src/*', `./src/!(${APPS_DIR}|modules)/**`, `./src/${APPS_DIR}/!(${app})/**`],
      from: appRoot(app),
      message,
    },
    ...blockedSubLayers.map((sub) => ({
      target: './src/modules/**',
      from: `${appRoot(app)}/${sub}`,
      message: `Drop-in modules must not import ${app}/${sub}; only ERP runtime sub-layers (${runtimeSubLayers.join(', ')}) are exposed to src/modules.`,
    })),
  ];
});

/** Static half of the same seal, every spelling of every app. */
const sealedAppImportPatterns = SEALED_APP_NAMES.map((app) => {
  const { alias, label, hint, root } = SEALED_APPS[app];
  return {
    group: [alias, `${alias}/*`, `@/${root}`, `@/${root}/*`, `**/${root}`, `**/${root}/**`],
    message: `The learner app must not import from ${label}. Its only entries are the lazy imports in its route entry under src/shell/routing; shared rules belong in src/lib (${hint}).`,
  };
});

/**
 * The Experiments Lab is dev-only — `isExperimentsEnabled()` ANDs the
 * `experiments` flag with `import.meta.env.DEV`, and the route table compiles
 * the lab page into dev builds only. The directory name claimed the same thing
 * and was, for 11,891 lines of it, simply false: the Problem Studio's five
 * memory scenes and the Jumble menu's five lab catalogs were reached from
 * shipped surfaces, and nothing said so because nothing was checking.
 *
 * Like `sealedAppZones`, this is the half of the rule that covers `import()`
 * — the exact form both legitimate edges use, so a third lazy edge added
 * anywhere else would pull a lab tree back into a learner chunk unnoticed.
 * `no-restricted-imports` below covers static specifiers.
 *
 * The single legitimate edge is exempted per-file below and sits behind
 * `import.meta.env.DEV` so a production build drops it:
 *   - src/shell/routing/pages/ExperimentsRoute.tsx — the lab page
 */
const experimentsZones = [
  {
    // Everything under src EXCEPT the lab itself, which imports itself freely.
    target: [
      './src/*',
      './src/!(surfaces)/**',
      './src/surfaces/*',
      './src/surfaces/!(labs)/**',
      './src/surfaces/labs/*',
      './src/surfaces/labs/!(experiments)/**',
    ],
    from: './src/surfaces/labs/experiments',
    message:
      'Production code must not import the Experiments Lab. Its only entry is the DEV-gated lazy import in src/shell/routing/pages/ExperimentsRoute.tsx; anything the app genuinely needs belongs outside the lab (see src/surfaces/learning/learn/memory-scenes).',
  },
];

function buildShellFeatureZones() {
  return SHELL_BARREL_ONLY_ZONES.flatMap(({ slice, importers }) =>
    importers.map((importer) => ({
      target: `./src/${slicePathOf(importer)}`,
      from: `./src/${slicePathOf(slice)}`,
      except: ['./index.ts'],
      message: `Shell feature boundary: ${importer} must import ${slice} via @/${slicePathOf(slice)}, not deep paths`,
    })),
  );
}

const shellFeatureZones = buildShellFeatureZones();

const SHELL_TYPES = SHELL_FEATURES.map((feature) => `shell-${feature}`);

const NON_SHELL_LAYERS = LAYERS.filter((layer) => layer !== 'shell');

const boundaryElements = [
  ...NON_SHELL_LAYERS.map((layer) => ({ type: layer, pattern: `src/${layer}/**` })),
  ...SHELL_FEATURES.map((feature) => ({
    type: `shell-${feature}`,
    pattern: `src/${slicePathOf(feature)}/**`,
  })),
  { type: 'shell', pattern: 'src/shell/**' },
  { type: 'shell', pattern: 'src/surfaces/**' },
];

/**
 * A layer may always import itself. `shell` in the manifest covers both the
 * generic shell element and every feature slice, since a slice is still shell.
 */
function allowedTypes(layer) {
  const allowed = new Set([layer, ...LAYER_ALLOW[layer]]);
  if (allowed.has('shell')) for (const type of SHELL_TYPES) allowed.add(type);
  return [...allowed];
}

const SHELL_ALLOWED = [...allowedTypes('shell'), ...SHELL_TYPES];

const boundaryElementRules = [
  ...NON_SHELL_LAYERS.map((layer) => ({ from: layer, allow: allowedTypes(layer) })),
  ...SHELL_TYPES.map((type) => ({ from: type, allow: SHELL_ALLOWED })),
  { from: 'shell', allow: SHELL_ALLOWED },
];

function boundaryRuleToPolicy(rule) {
  if (!rule.allow?.length && !rule.disallow?.length) {
    return null;
  }
  const policy = {
    from: { element: { types: rule.from } },
  };
  if (rule.allow?.length) {
    policy.allow = {
      to: { element: { types: { anyOf: rule.allow } } },
    };
  }
  if (rule.disallow?.length) {
    policy.disallow = {
      to: { element: { types: { anyOf: rule.disallow } } },
    };
  }
  return policy;
}

const boundaryPolicies = boundaryElementRules.map(boundaryRuleToPolicy).filter(Boolean);

/**
 * Node's ESM globals for the scripts tree.
 *
 * Spelled out rather than imported from the `globals` package: `globals` is not
 * a declared dependency of this workspace — it resolves today only because
 * ESLint hoists its own copy — and `check:knip --dependencies` fails on exactly
 * that. Only the `.mjs` files need this list at all; typescript-eslint turns
 * `no-undef` off for `.mts`, where the compiler already answers the question.
 *
 * CommonJS names (`require`, `__dirname`, `module`) are deliberately absent:
 * nothing in this tree is CJS, and declaring them would turn a real mistake
 * into a silent pass.
 */
const NODE_GLOBALS = Object.fromEntries(
  [
    'AbortController',
    'AbortSignal',
    'Blob',
    'BroadcastChannel',
    'Buffer',
    'CompressionStream',
    'DecompressionStream',
    'Event',
    'EventTarget',
    'File',
    'FormData',
    'Headers',
    'Intl',
    'MessageChannel',
    'MessageEvent',
    'MessagePort',
    'ReadableStream',
    'Request',
    'Response',
    'TextDecoder',
    'TextEncoder',
    'TransformStream',
    'URL',
    'URLSearchParams',
    'WebAssembly',
    'WebSocket',
    'WritableStream',
    'atob',
    'btoa',
    'clearImmediate',
    'clearInterval',
    'clearTimeout',
    'console',
    'crypto',
    'fetch',
    'global',
    'globalThis',
    'navigator',
    'performance',
    'process',
    'queueMicrotask',
    'setImmediate',
    'setInterval',
    'setTimeout',
    'structuredClone',
  ].map((name) => [name, 'readonly']),
);

const ESLINT_IGNORES = [
  'dist/**',
  'coverage/**',
  'node_modules/**',
  'src/**/_generated/**',
  '**/*.generated.*',
  // 3,499 emitted lines of judge corpus and bundle. They sit inside the runner
  // attestation's `git diff --exit-code` contract, so a lint autofix here would
  // rewrite bytes the generator did not produce and turn the attestation red on
  // a tree nobody edited. Their shape is the generator's problem, not lint's.
  'server/judge/generated/**',
];

export default tseslint.config(
  {
    ignores: ESLINT_IGNORES,
  },
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'warn',
    },
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    /**
     * The build and gate tree. `lint` used to be `eslint src`, so ~51k lines of
     * scripts that generate shipped artifacts and decide whether a release is
     * green were linted by nothing at all — an unused binding, a shadowed catch,
     * or a `return` inside `finally` that swallows the very failure the gate
     * exists to report could all land unseen.
     *
     * These files run in Node, not the browser, so they get node globals rather
     * than the app's DOM-shaped defaults. Two rules are turned off to match the
     * `src` block rather than to buy silence: `no-console` is the entire output
     * channel of a gate script, and `no-explicit-any` is off in `src` too.
     */
    files: ['scripts/**/*.{mjs,mts}'],
    languageOptions: {
      globals: NODE_GLOBALS,
    },
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      boundaries,
      import: importPlugin,
      'react-hooks': reactHooks,
    },
    settings: {
      'boundaries/elements': boundaryElements,
      'boundaries/include': ['src/**/*'],
      'import/resolver': {
        typescript: {
          project: './tsconfig.json',
          alwaysTryTypes: true,
        },
      },
    },
    rules: {
      // Keep first rollout focused on architecture enforcement; typescript-eslint
      // recommended can be tightened incrementally.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      'prefer-const': 'off',
      'no-useless-escape': 'off',
      // Stale-closure risks fail the build. As a warning they accumulate
      // silently and drown the next real one; `check:all` does not fail on
      // warnings, so a warning here is invisible in CI. Deliberate omissions
      // stay legal — they need an inline disable naming the reason (there are
      // 11 today), which is a reviewable decision rather than a default.
      'react-hooks/exhaustive-deps': 'error',
      'react-hooks/rules-of-hooks': 'error',
      // Debug logging must not ship: warn/error are the sanctioned channels
      // (console text inside runner-harness template strings is unaffected).
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            ...boundaryZones,
            ...subAppInternalZones,
            ...shellFeatureZones,
            ...sealedAppZones,
            ...experimentsZones,
          ],
        },
      ],
      'import/no-cycle': ['error', { maxDepth: Infinity, ignoreExternal: true }],
      'boundaries/dependencies': ['error', { default: 'disallow', policies: boundaryPolicies }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/**/*.spec.{ts,tsx}',
      'src/**/__tests__/**/*.{ts,tsx}',
      'src/**/*.d.ts',
      'src/**/_generated/**',
      'src/**/*.generated.{ts,tsx}',
      'src/surfaces/learning/article-studio/generated/**',
      'src/content/**',
      'src/styles/themes/sources/**',
      'src/lib/run/harness/**',
      'src/**/*Data.ts',
      'src/**/*Catalog.ts',
      'src/**/*Templates.ts',
      'src/**/*Presets.ts',
      'src/**/*Stubs.ts',
      'src/**/*Profiles.ts',
      'src/**/localAuthor*.ts',
      'src/**/illustrations/**',
      'src/**/MemorySceneSvg.tsx',
      'src/**/DataStructureMemoryScene.tsx',
      'src/**/PatternMemoryTableaus.tsx',
      ...Object.keys(FILE_SIZE_RATCHET).map((rel) => `src/${rel}`),
    ],
    rules: {
      'max-lines': [
        'error',
        { max: MAX_PRODUCTION_FILE_LINES, skipBlankLines: false, skipComments: false },
      ],
    },
  },
  {
    /**
     * Promise safety — the only rules here that need type information. They live
     * in their own block because `projectService` triples lint time (21s → 62s),
     * so nothing else pays for it. Under `check:all` that cost is hidden: run-p
     * runs this beside `check:content`, which is slower regardless.
     *
     * What they buy: an async function handed to a void-returning handler drops
     * its rejection on the floor, and a floating promise reaches the global
     * `unhandledrejection` beacon tagged with nothing that says which operation
     * failed. Both were previously legal — 75 existed when these were switched on.
     *
     * `require-await` is deliberately NOT here. Every violation in this repo is an
     * async function with no `await` that must stay Promise-returning to satisfy an
     * interface — ServerSyncConfig's pull/push, the plan repository, AuthProvider's
     * not-configured fallbacks. Dropping `async` to satisfy it would change those
     * return types, so it reports 22 false positives and finds no bug.
     */
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        // Not `import.meta.dirname`: CI pins node 20, and that only exists from 20.11.
        tsconfigRootDir: fileURLToPath(new URL('.', import.meta.url)),
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
    },
  },
  {
    // One-way boundary for every sealed app under `src/apps`: an app may import
    // the learner app's seams, the learner app may not import an app. The only
    // edges the other way are the lazy `import()`s in the route table below —
    // those dynamic edges are what keep each app's dependency tree (Editor.js,
    // pdf-lib, the résumé studio, every workbench) out of a learner's bundle. A
    // static import anywhere else would silently pull it back in.
    files: ['src/**/*.{ts,tsx}'],
    // The lab and the Jumble menu are exempt from the experiments pattern only,
    // but a flat-config block owns a rule entry whole — a second block
    // re-declaring `no-restricted-imports` would replace this one for every file
    // it matched, silently dropping the app patterns. They stay covered for the
    // apps by `sealedAppZones` in `import/no-restricted-paths`, which resolves
    // specifiers rather than matching their spelling. The apps' own files are
    // ignored here and covered against each other by those zones too.
    ignores: [
      ...SEALED_APP_NAMES.map((app) => `src/${SEALED_APPS[app].root}/**`),
      'src/modules/**',
      ...ROUTE_ENTRY_FILES,
      'src/surfaces/labs/experiments/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...sealedAppImportPatterns,
            ...SIBLING_SUITES.map((suite) => ({
              group: suite.mounts
                .filter((mount) => mount.stub)
                .flatMap((mount) => [mount.alias, `${mount.alias}/*`]),
              message: `The learner app must not import from the sibling ${suite.repo} suite. Its only entries are the lazy imports in the route table (a page's *.route.ts load); shared rules belong in src/lib.`,
            })),
            {
              // Static half of the Experiments Lab boundary.
              group: ['@/surfaces/labs/experiments/*', '**/experiments/**'],
              message:
                'Production code must not import the Experiments Lab: it is compiled into dev builds only, so a static import is dead weight in every bundle at best. Its only entry is the DEV-gated lazy import in src/shell/routing/pages/ExperimentsRoute.tsx; shipped memory scenes live in src/surfaces/learning/learn/memory-scenes.',
            },
          ],
        },
      ],
    },
  },
  {
    // The route table holds the apps' lazy edges and the lab page's — the
    // imports the boundaries above exist to make exclusive. Scoped to that rule
    // so the file keeps every other layer boundary.
    files: ROUTE_ENTRY_FILES,
    rules: {
      'import/no-restricted-paths': ['error', { zones: [...boundaryZones, ...shellFeatureZones] }],
    },
  },
  {
    // The block editor was imported with file-level nocheck. It does not yet
    // satisfy exactOptionalPropertyTypes and noUnusedLocals, so the directive
    // stays until that pass. Promise and hook rules still apply.
    files: ['src/components/block-editor/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
    },
  },
  {
    // Composition roots legitimately import plugins / sub-app modules (matches check-boundaries).
    files: [...COMPOSITION_ROOTS, ...SUB_APP_COMPOSITION_ROOTS],
    rules: {
      'import/no-restricted-paths': 'off',
      'boundaries/dependencies': 'off',
    },
  },
  {
    /**
     * Tests legitimately cross boundaries: a fixture, a mock's subject, and a
     * lab catalog a production module must not import are all things a test may
     * reach for. `no-restricted-imports` is listed alongside the other two
     * because the experiments zone is expressed there as well as in
     * `import/no-restricted-paths` — leaving it on would have flagged the junk
     * menu's own test for importing the lab data it exists to assert about.
     */
    files: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}', 'src/**/__tests__/**/*.{ts,tsx}'],
    rules: {
      'import/no-restricted-paths': 'off',
      'boundaries/dependencies': 'off',
      'no-restricted-imports': 'off',
    },
  },
);
