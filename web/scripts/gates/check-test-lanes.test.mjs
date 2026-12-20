import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { auditTestLaneReachability } from './check-test-lanes.mjs';

/**
 * These fixtures build a miniature repo — a Makefile, two package manifests and
 * a handful of empty test files — and run the real resolver over it. A fixture
 * tree is the only way to prove the ratchet in both directions: the live repo
 * can show that a stale opt-out would fail, but it cannot show it without
 * actually going stale.
 */
function fixture(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'linear-test-lanes-'));
  for (const [relative, contents] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, contents);
  }
  return root;
}

const ROOT_MANIFEST = JSON.stringify({
  name: 'fixture-root',
  workspaces: ['web'],
  scripts: {},
});

function makefile(checkRecipe, extraTargets = '') {
  return [
    'NPM := npm --prefix web',
    'NPM_ROOT := npm',
    'SERVICES_DIR := linear-services',
    'HOCUSPOCUS_SERVICE_DIR := $(SERVICES_DIR)/hocuspocus',
    '',
    extraTargets,
    'check: _require-node',
    ...checkRecipe.map((line) => `\t${line}`),
    '',
  ].join('\n');
}

test('a test file reached through make, npm run and run-s counts as reachable', () => {
  const root = fixture({
    Makefile: makefile(['$(MAKE) --no-print-directory lanes'], 'lanes:\n\t$(NPM) run check:all\n'),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: {
        'check:all': 'run-s --print-label test:server',
        'test:server': 'node --test scripts/wired.test.mjs',
      },
    }),
    'web/scripts/wired.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({ root, optOuts: [] });
    assert.deepEqual(result.unreachable, []);
    assert.equal(result.ok, true);
    assert.match(result.reached.get('web/scripts/wired.test.mjs'), /test:server/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The defect this gate was written for: longSessionGate.test.mjs was named, by
// full path, in a shell script and in an npm script — and never ran in CI,
// because neither is on the path `make check` walks. "Named somewhere" would
// have called it covered.
test('a test file named only by a lane make check never runs is unreachable', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: {
        'test:server': 'node --test scripts/wired.test.mjs',
        'test:audit': 'node --test scripts/orphan.test.mjs',
      },
    }),
    'web/scripts/wired.test.mjs': '',
    'web/scripts/orphan.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({ root, optOuts: [] });
    assert.deepEqual(result.unreachable, ['web/scripts/orphan.test.mjs']);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The scripts tree runs tests two ways. A gate that only knew `node --test`
// would report every vite-node .mts test unreachable forever, and a permanent
// false positive teaches people to ignore the gate.
test('the gate knows the vite-node runner as well as node --test', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: {
        'test:server':
          'node --test scripts/node.test.mjs && VITEST=1 vite-node scripts/vite.test.mts',
      },
    }),
    'web/scripts/node.test.mjs': '',
    'web/scripts/vite.test.mts': '',
  });
  try {
    const result = auditTestLaneReachability({ root, optOuts: [] });
    assert.deepEqual(result.unreachable, []);
    assert.match(result.reached.get('web/scripts/vite.test.mts'), /test:server/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a lane glob reaches nested files and a --prefix lane reaches another package', () => {
  const root = fixture({
    Makefile: makefile(
      ['$(NPM) run test:server', '$(MAKE) --no-print-directory test-services'],
      'test-services:\n\tnpm test --prefix $(HOCUSPOCUS_SERVICE_DIR)\n',
    ),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test "scripts/**/*.test.mjs"' },
    }),
    'web/scripts/top.test.mjs': '',
    'web/scripts/lib/nested.test.mjs': '',
    'linear-services/hocuspocus/package.json': JSON.stringify({
      name: 'svc',
      scripts: { test: 'node --test *.test.mjs' },
    }),
    'linear-services/hocuspocus/relay.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({ root, optOuts: [] });
    assert.deepEqual(result.unreachable, []);
    assert.match(result.reached.get('web/scripts/lib/nested.test.mjs'), /test:server/);
    assert.match(
      result.reached.get('linear-services/hocuspocus/relay.test.mjs'),
      /hocuspocus#test/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// `make check` is one call to the gate runner, so reachability has to follow
// that call into the manifest. These fixtures pass their own gate records: the
// walk must use the runner's selection for the recipe's arguments, not "is
// listed in the manifest".
const RUNNER_RECIPE = ['node scripts/gates/run.mjs --tier release $(GATE_ARGS)'];

test('make check reaches test files through the gate runner and the manifest', () => {
  const root = fixture({
    Makefile: makefile(RUNNER_RECIPE, 'GATE_ARGS ?=\n\nlanes:\n\t$(NPM) run test:server\n'),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
    'linear-services/hocuspocus/relay.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [],
      gates: [
        { id: 'learn-lanes', tier: 'release', command: 'make --no-print-directory lanes' },
        {
          id: 'relay',
          tier: 'release',
          command: 'NO_COLOR=1 node --test relay.test.mjs',
          cwd: 'linear-services/hocuspocus',
        },
      ],
      tiers: ['release'],
    });
    assert.deepEqual(result.unreachable, []);
    assert.match(
      result.reached.get('web/scripts/wired.test.mjs'),
      /make check -> check -> gate learn-lanes -> lanes -> web#test:server/,
    );
    assert.match(result.reached.get('linear-services/hocuspocus/relay.test.mjs'), /gate relay/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a gate in a tier make check does not ask for is unreachable', () => {
  const root = fixture({
    Makefile: makefile(RUNNER_RECIPE, 'GATE_ARGS ?=\n'),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({ name: 'learn', scripts: {} }),
    'web/scripts/wired.test.mjs': '',
    'web/scripts/live.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [],
      gates: [
        {
          id: 'wired',
          tier: 'release',
          command: 'node --test web/scripts/wired.test.mjs',
        },
        { id: 'live', tier: 'live', command: 'node --test web/scripts/live.test.mjs' },
      ],
      tiers: ['release', 'live'],
    });
    assert.deepEqual(result.unreachable, ['web/scripts/live.test.mjs']);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a manifest gate counts for nothing when make check does not call the runner', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
    'web/scripts/orphan.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [],
      gates: [
        {
          id: 'orphan',
          tier: 'release',
          command: 'node --test web/scripts/orphan.test.mjs',
        },
      ],
      tiers: ['release'],
    });
    assert.deepEqual(result.unreachable, ['web/scripts/orphan.test.mjs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a runner call the runner itself would reject fails the audit instead of walking nothing', () => {
  const root = fixture({
    Makefile: makefile(['node scripts/gates/run.mjs --tier nightly']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({ name: 'learn', scripts: {} }),
  });
  try {
    assert.throws(
      () => auditTestLaneReachability({ root, optOuts: [], gates: [], tiers: ['release'] }),
      /unknown tier "nightly"/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an opt-out with a written reason excuses an unreachable file', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
    'web/scripts/orphan.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [
        {
          file: 'web/scripts/orphan.test.mjs',
          reason: 'needs a live Postgres that make check does not provision',
        },
      ],
    });
    assert.deepEqual(result.unreachable, []);
    assert.equal(result.ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Both halves of the ratchet. Without these the list could only grow: an excuse
// would outlive the problem it described, and a deleted file would leave its
// excuse behind as permanent noise.
test('an opt-out whose file is now reachable fails so the list can only shrink', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [
        {
          file: 'web/scripts/wired.test.mjs',
          reason: 'this excuse outlived the problem it described',
        },
      ],
    });
    assert.deepEqual(result.staleReachable, ['web/scripts/wired.test.mjs']);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an opt-out for a file that no longer exists fails', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [{ file: 'web/scripts/deleted.test.mjs', reason: 'deleted three months ago' }],
    });
    assert.deepEqual(result.staleMissing, ['web/scripts/deleted.test.mjs']);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an opt-out without a real reason fails', () => {
  const root = fixture({
    Makefile: makefile(['$(NPM) run test:server']),
    'package.json': ROOT_MANIFEST,
    'web/package.json': JSON.stringify({
      name: 'learn',
      scripts: { 'test:server': 'node --test scripts/wired.test.mjs' },
    }),
    'web/scripts/wired.test.mjs': '',
    'web/scripts/orphan.test.mjs': '',
  });
  try {
    const result = auditTestLaneReachability({
      root,
      optOuts: [{ file: 'web/scripts/orphan.test.mjs', reason: 'later' }],
    });
    assert.equal(result.unreasoned.length, 1);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a workspace package whose test script no lane runs fails', () => {
  const pkg = (name, scripts) => JSON.stringify({ name, scripts });
  const root = fixture({
    Makefile: makefile(['$(NPM_ROOT) run test:packages']),
    'package.json': JSON.stringify({
      name: 'fixture-root',
      workspaces: ['packages/*', 'extensions/*'],
      scripts: { 'test:packages': 'npm test -w @x/alpha -w @x/beta' },
    }),
    'packages/alpha/package.json': pkg('@x/alpha', { test: 'vitest run' }),
    'packages/beta/package.json': pkg('@x/beta', { test: 'vitest run' }),
    'packages/untested/package.json': pkg('@x/untested', {}),
    'extensions/gamma/package.json': pkg('@x/gamma', { test: 'vitest run' }),
  });
  try {
    const result = auditTestLaneReachability({ root, optOuts: [] });
    assert.deepEqual(result.unreachedPackages, ['extensions/gamma']);
    assert.equal(result.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
