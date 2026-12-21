import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { isExpectedInterceptionCancellation } from '../lib/catalogNetworkPolicy.mjs';
import {
  actionableWorkflowBrowserErrors,
  createWorkflowHarness,
  parseOnlyFlags,
  selectWorkflowSteps,
} from '../lib/workflowHarness.mjs';
import {
  ADMIN_WORKFLOW_MODULES,
  buildDueReviewFixture,
  buildLocalImageWarmupExpression,
  catalogTitleMap,
  deleteProWorkflowDraft,
  findProWorkflowDraft,
  hasCleanupOwnedLearnerState,
  hasDeterministicRecommendations,
  hasGroundedSimilarItems,
  hasRetiredEchoes,
  isExpectedBrowserCancellation,
  matchesWorkflowDraft,
  normalizeRunnerLanguage,
  parseWorkflowConfig,
  redactSecrets,
  REQUIRED_NODE_VERSION,
  resetBrowserDownloadsAndRemove,
  serverRequestId,
  selectRunnableCase,
  TAKE_BROWSER_ERRORS_EXPRESSION,
  WORKFLOW_READ_ITEM_ID,
} from './learnWorkflowAudit.lib.mjs';
import { step as seedLearnerStep } from './workflow-audit/steps/seed.mjs';

const AUDIT_ENTRYPOINT = new URL('./learn-workflow-audit.mjs', import.meta.url);
const AUDIT_HARNESS = new URL('../lib/workflowHarness.mjs', import.meta.url);
const AUDIT_STEPS_DIR = new URL('./workflow-audit/steps/', import.meta.url);

/**
 * Read every file the live audit is assembled from as one string.
 *
 * The evidence contracts below assert on the audit's SOURCE TEXT: the visible
 * action labels, the exact selectors, and the CDP event names it subscribes to.
 * They are the only thing standing between "the audit clicked the real control"
 * and "the audit quietly stopped exercising that surface" — the audit itself
 * needs a running app, three disposable sessions, and a browser, so no test can
 * execute it.
 *
 * Those assertions used to read one file. The moment a scenario moves out of
 * that file into its own step module, every string it owns leaves the text
 * being searched, and the contract keeps passing while covering nothing — the
 * same silent-pass failure the `buildReferenceDraftFixture` comment below
 * records. Reading the entrypoint, the harness, and the whole step directory
 * as one blob keeps the evidence anchored to the audit rather than to a path.
 *
 * The harness and step directory are skipped while they do not exist so the
 * contract can be retargeted before the code moves; once both are on disk the
 * assertion in `the audit source spans the entrypoint, harness, and steps`
 * refuses to let either silently disappear again.
 */
function workflowAuditSource() {
  const files = [
    AUDIT_ENTRYPOINT,
    AUDIT_HARNESS,
    ...(existsSync(AUDIT_STEPS_DIR)
      ? readdirSync(AUDIT_STEPS_DIR)
          .filter((name) => name.endsWith('.mjs'))
          .sort()
          .map((name) => new URL(name, AUDIT_STEPS_DIR))
      : []),
  ].filter((url) => existsSync(url));
  return files.map((url) => readFileSync(url, 'utf8')).join('\n');
}

test('admin audit correlation follows the server-normalized request id', () => {
  assert.equal(
    serverRequestId(new Response(null, { headers: { 'X-Request-ID': 'server-request-id' } })),
    'server-request-id',
  );
  assert.throws(() => serverRequestId(new Response()), /did not include X-Request-ID/);
});

test('fast workflow uses the development browser while release retains the offline PWA check', () => {
  const { scripts } = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  );
  assert.match(
    scripts['check:workflow:browser'],
    /vite-node scripts\/smoke\/learn-workflow-audit\.mjs$/,
  );
  assert.doesNotMatch(scripts['check:workflow:browser'], /pwa-offline|\bdist\b/);
  assert.match(scripts['check:workflow'], /check:pwa-offline && npm run check:workflow:browser/);

  const launcher = readFileSync(
    new URL('../../../scripts/qa/learn-functional-audit.sh', import.meta.url),
    'utf8',
  );
  const browserWorkflow = launcher.match(/\nrun_browser_workflow\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.match(
    browserWorkflow,
    /run_isolated env[\s\S]*?npm --prefix "\$LEARN_DIR" run check:workflow:browser/,
  );
  assert.match(launcher, /fast_workflow_status=0\n {2}if ! run_browser_workflow; then/);
  assert.match(
    launcher,
    /run_isolated npm --prefix "\$LEARN_DIR" run check:pwa-offline\n[\s\S]*?\n {2}run_browser_workflow\n/,
  );
  assert.match(launcher, /LINEAR_LEARN_REQUIRE_LOOPBACK_NETWORK="\$BROWSER_LOCAL_ONLY"/);
});

const validEnv = () => ({
  LEARN_WORKFLOW_DISPOSABLE: 'true',
  LEARN_WORKFLOW_FREE_CREDENTIAL: 'session=free-secret',
  LEARN_WORKFLOW_PRO_CREDENTIAL: 'session=pro-secret',
  LEARN_WORKFLOW_ADMIN_CREDENTIAL: 'session=admin-secret',
});

test('workflow config requires the pinned Node and disposable mutation opt-in', () => {
  assert.throws(() => parseWorkflowConfig(validEnv(), '24.18.0'), /24\.19\.0/);
  assert.throws(
    () =>
      parseWorkflowConfig(
        { ...validEnv(), LEARN_WORKFLOW_DISPOSABLE: 'false' },
        REQUIRED_NODE_VERSION,
      ),
    /DISPOSABLE=true/,
  );
  const config = parseWorkflowConfig(validEnv(), REQUIRED_NODE_VERSION);
  assert.equal(config.appUrl.href, 'http://127.0.0.1:4321/');
  assert.equal(config.credentials.admin.value, 'admin-secret');
});

test('workflow config refuses reused credentials and unsafe cookie material', () => {
  assert.throws(
    () =>
      parseWorkflowConfig(
        { ...validEnv(), LEARN_WORKFLOW_PRO_CREDENTIAL: 'session=free-secret' },
        REQUIRED_NODE_VERSION,
      ),
    /must be distinct/,
  );
  assert.throws(
    () =>
      parseWorkflowConfig(
        { ...validEnv(), LEARN_WORKFLOW_FREE_CREDENTIAL: 'session=bad;other=value' },
        REQUIRED_NODE_VERSION,
      ),
    /invalid cookie value/,
  );
});

test('workflow config accepts the standard raw disposable session cookie inputs', () => {
  const env = {
    LEARN_WORKFLOW_DISPOSABLE: 'true',
    LEARN_WORKFLOW_FREE_SESSION_COOKIE: 'free-session',
    LEARN_WORKFLOW_PRO_SESSION_COOKIE: 'pro-session',
    LEARN_WORKFLOW_ADMIN_SESSION_COOKIE: 'admin-session',
  };
  const config = parseWorkflowConfig(env, REQUIRED_NODE_VERSION);
  assert.deepEqual(config.credentials.free, {
    name: 'linear_pad_session',
    value: 'free-session',
  });
});

test('download cleanup removes its private directory when CDP reset fails', async () => {
  const downloadDir = await mkdtemp(join(tmpdir(), 'learn-workflow-download-test-'));
  await writeFile(join(downloadDir, 'project.json'), '{}');
  const failure = new Error('CDP session closed');
  await assert.rejects(
    resetBrowserDownloadsAndRemove(
      {
        async send(method) {
          assert.equal(method, 'Browser.setDownloadBehavior');
          throw failure;
        },
      },
      downloadDir,
    ),
    failure,
  );
  assert.equal(existsSync(downloadDir), false);
});

test('the browser download helper reads only the expected completed JSON and removes it', async () => {
  const { captureJsonDownload } = createWorkflowHarness({ config: { timeoutMs: 1000 } });
  const listeners = new Map();
  let downloadDir;
  const browser = {
    async send(method, { downloadPath }) {
      assert.equal(method, 'Browser.setDownloadBehavior');
      if (downloadPath) downloadDir = downloadPath;
    },
    on(event, listener) {
      listeners.set(event, listener);
      return () => listeners.delete(event);
    },
  };
  const filename = 'account.json';
  const data = { profile_id: 'local-fixture' };
  const raw = JSON.stringify(data);
  const result = await captureJsonDownload(browser, filename, async () => {
    listeners.get('Browser.downloadWillBegin')({
      suggestedFilename: filename,
      guid: 'fixture-download',
      url: 'blob:http://localhost/test',
    });
    await writeFile(join(downloadDir, filename), raw);
    listeners.get('Browser.downloadProgress')({ guid: 'fixture-download', state: 'completed' });
  });
  assert.deepEqual(result, { filename, bytes: Buffer.byteLength(raw), data });
  assert.equal(existsSync(downloadDir), false);
  assert.equal(listeners.size, 0);
});

test('the workflow audit covers 26 registered modules and the Articles admin route', () => {
  assert.equal(ADMIN_WORKFLOW_MODULES.length, 27);
  assert.equal(new Set(ADMIN_WORKFLOW_MODULES.map(({ id }) => id)).size, 27);
  assert.equal(new Set(ADMIN_WORKFLOW_MODULES.map(({ path }) => path)).size, 27);
  assert.deepEqual(ADMIN_WORKFLOW_MODULES.find(({ id }) => id === 'youtube')?.path, 'articles');
  for (const module of ADMIN_WORKFLOW_MODULES) {
    if (module.id === 'docs') assert.equal(module.readPath, null);
    else {
      assert.match(
        module.readPath,
        module.id === 'ml'
          ? /^\/api\/learning\/ml\/staff\//
          : module.id === 'jobs'
            ? /^\/api\/jobs\/admin\//
            : module.id === 'erp-platform'
              ? /^\/api\/erp\/admin\//
              : /^\/api\/admin\//,
      );
    }
    assert.ok(module.mutation?.coverage);
    assert.ok(['reversible', 'read_only'].includes(module.mutation?.mode));
  }
  assert.deepEqual(
    ADMIN_WORKFLOW_MODULES.filter(({ mutation }) => mutation.mode === 'read_only').map(
      ({ id }) => id,
    ),
    [
      'jobs',
      'errors',
      'people',
      'templates',
      'companies',
      'audit',
      'system',
      'extensions',
      'erp-platform',
      'community',
      'analytics',
      'growth',
      'ml',
      'docs',
      'youtube',
    ],
  );
  for (const module of ADMIN_WORKFLOW_MODULES.filter(
    ({ mutation }) => mutation.mode === 'reversible',
  )) {
    assert.ok(module.mutation.auditResources.length > 0, `${module.id} has no audit resource`);
  }
});

test('Growth workflow reads every dashboard surface without a mutation', async () => {
  const { step } = await import('./workflow-audit/steps/admin-growth.mjs');
  const paths = [
    '/api/admin/growth/promo-codes/overview?days=7',
    '/api/admin/growth/promo-codes?status=all',
    '/api/admin/growth/referrals/overview?days=7',
    '/api/admin/growth/referrals?status=all&_start=0&_end=1',
    '/api/admin/growth/referrals/settings',
  ];
  const bodies = [
    { days: 7, stats: { started: 0 }, series: Array(7).fill({}) },
    { items: [], total: 0 },
    { funnel: { visits: 0 }, totals: { codes: 0 }, series: Array(7).fill({}), top_referrers: [] },
    { items: [], total: 0 },
    { enabled: true, milestones: [], share_message: '' },
  ];
  const seen = [];
  await step.run({
    async apiRequest(role, path, options = {}) {
      assert.equal(role, 'admin');
      assert.equal(options.method ?? 'GET', 'GET');
      seen.push(path);
      return { body: bodies[paths.indexOf(path)] };
    },
  });
  assert.deepEqual(seen, paths);
  await assert.rejects(
    step.run({ apiRequest: async () => ({ body: {} }) }),
    /promo overview returned invalid data/,
  );
});

test('YouTube workflow proves private studio delivery and denies learner reads', async () => {
  const { step } = await import('./workflow-audit/steps/admin-youtube.mjs');
  const seen = [];
  await step.run({
    async apiRequest(role, path, options = {}) {
      assert.equal(options.method ?? 'GET', 'GET');
      seen.push(`${role} ${path}`);
      if (role !== 'admin') {
        assert.deepEqual(options.expected, [401, 403]);
        return { status: 403 };
      }
      if (path.endsWith('/summary')) {
        return {
          body: {
            available: true,
            problemExplanations: 1,
            screenshots: 1,
            episodes: [{ id: 'pe-two-sum', slug: 'two-sum', order: 1, title: 'Two Sum' }],
            updatedAt: '2026-10-29T00:00:00Z',
          },
        };
      }
      return {
        response: new Response('', {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' },
        }),
        text: '<title>LinearBits Studio — Scripts & Teleprompter</title>',
      };
    },
  });
  assert.deepEqual(seen, [
    'admin /api/admin/youtube/summary',
    'admin /api/admin/youtube/studio/',
    'free /api/admin/youtube/studio/',
    'pro /api/admin/youtube/studio/',
  ]);
  await assert.rejects(
    step.run({ apiRequest: async () => ({ body: { available: false } }) }),
    /summary or private files are unavailable/,
  );
});

const MANIFEST = [
  { id: 'identities', needs: [] },
  seedLearnerStep,
  { id: 'free-cold-reload', needs: ['seed'] },
  { id: 'admin-comps', needs: ['identities'] },
];

test('--only accepts both spellings and refuses anything it did not recognize', () => {
  assert.deepEqual(parseOnlyFlags([]), []);
  assert.deepEqual(parseOnlyFlags(['--only', 'seed,admin-comps']), ['seed', 'admin-comps']);
  assert.deepEqual(parseOnlyFlags(['--only=seed', '--only', 'collab']), ['seed', 'collab']);
  assert.deepEqual(parseOnlyFlags(['--only', ' seed , ']), ['seed']);
  assert.throws(() => parseOnlyFlags(['--all']), /unknown argument --all/);
});

test('--only pulls in what a step needs and keeps the manifest order', () => {
  assert.deepEqual(selectWorkflowSteps(MANIFEST, []), MANIFEST);
  assert.deepEqual(
    selectWorkflowSteps(MANIFEST, ['free-cold-reload']).map(({ id }) => id),
    ['identities', 'seed', 'free-cold-reload'],
  );
  assert.deepEqual(
    selectWorkflowSteps(MANIFEST, ['admin-comps', 'free-cold-reload']).map(({ id }) => id),
    ['identities', 'seed', 'free-cold-reload', 'admin-comps'],
  );
  assert.deepEqual(
    selectWorkflowSteps(MANIFEST, ['seed', 'seed']).map(({ id }) => id),
    ['identities', 'seed'],
  );
  assert.throws(() => selectWorkflowSteps(MANIFEST, ['sed']), /unknown step sed/);
});

test('learner state setup refuses a Pro account without the test marker', async () => {
  await assert.rejects(
    seedLearnerStep.run({ identities: { pro: { id: 'pro', is_test: false } } }),
    /requires a disposable test profile/,
  );
});

test('a manifest that cannot answer --only fails on every run, not only on --only', () => {
  assert.throws(
    () => selectWorkflowSteps([...MANIFEST, { id: 'seed', needs: [] }], []),
    /same step id twice/,
  );
  assert.throws(
    () => selectWorkflowSteps([{ id: 'pro', needs: ['identities'] }], []),
    /step pro needs unknown step identities/,
  );
});

test('the audit source spans the entrypoint, harness, and step modules', () => {
  const source = workflowAuditSource();
  for (const marker of [
    // The entrypoint's manifest, the harness factory, and at least one step
    // module. Each evidence contract below searches this one blob, so a part
    // that silently stops being read would turn those assertions green by
    // removing the text they are meant to find.
    'const STEPS = Object.freeze([',
    'export function createWorkflowHarness(',
    "id: 'free-cold-reload',",
  ]) {
    assert.ok(source.includes(marker), `audit source is missing ${marker}`);
  }
});

test('the live admin workflow receives the disposable identities it mutates', async () => {
  // This used to grep the entrypoint for `verifyAdminCrudAndAudit(identities)`,
  // the one call that handed the resolved profiles to the admin dispatcher.
  // Each admin module now owns a step, so the same guarantee is structural: a
  // module whose step is missing has no mutation coverage at all, and one that
  // does not declare the `identities` need can be selected with `--only` before
  // anything has proven the three sessions are distinct disposable profiles —
  // which is how an admin mutation ends up aimed at a real account.
  for (const module of ADMIN_WORKFLOW_MODULES) {
    const stepUrl = new URL(`admin-${module.id}.mjs`, AUDIT_STEPS_DIR);
    assert.ok(existsSync(stepUrl), `${module.id} has no admin mutation step module`);
    const { step } = await import(stepUrl.href);
    assert.equal(step.id, `admin-${module.id}`);
    assert.equal(typeof step.run, 'function');
    assert.ok(
      step.needs.includes('identities'),
      `${module.id} does not require the resolved workflow identities`,
    );
  }
});

test('runner source selection requires a generated case, matching input, and supported source', () => {
  const plugin = {
    inputs: [{ id: 'example', value: { nums: [1, 2] } }],
    code: { text: 'SELECT 1', lang: 'sql' },
    extraCode: [{ text: 'def solve(nums):\n  return nums', lang: 'py' }],
  };
  const runnerCase = {
    id: 'case',
    inputId: 'example',
    comparator: { kind: 'exact', expected: [1, 2] },
  };
  assert.deepEqual(selectRunnableCase('sample', plugin, { runnerCases: [runnerCase] }), {
    language: 'python',
    source: 'def solve(nums):\n  return nums',
    input: { nums: [1, 2] },
    runnerCase,
  });
  assert.throws(() => selectRunnableCase('sample', plugin, {}), /no generated runner case/);
});

test('workflow reruns only reject state owned by API cleanup', () => {
  assert.equal(
    hasCleanupOwnedLearnerState({
      notes: { body: { notes: [] } },
      reads: { body: { reads: [] } },
      progress: { body: { problems: [{ problemId: 'binary-search' }] } },
      reviews: { body: { cards: [{ problemId: 'binary-search' }] } },
    }),
    false,
  );
  assert.equal(
    hasCleanupOwnedLearnerState({
      notes: { body: { notes: [{ itemId: 'binary-search', kind: 'note' }] } },
      reads: { body: { reads: [] } },
    }),
    true,
  );
  assert.equal(
    hasCleanupOwnedLearnerState({
      notes: { body: { notes: [] } },
      reads: { body: { reads: [{ itemId: WORKFLOW_READ_ITEM_ID }] } },
    }),
    true,
  );
});

test('Pro draft cleanup searches every page and only deletes the exact seeded version', async () => {
  const draft = {
    itemId: 'binary-search',
    language: 'run-recall:java:primary',
    code: 'reference',
    updatedAt: '2026-11-20T00:00:00.000Z',
  };
  let current = { ...draft, code: 'later learner edit' };
  let deletes = 0;
  const apiRequest = async (role, path, options = {}) => {
    assert.equal(role, 'pro');
    const url = new URL(path, 'https://example.test');
    if (options.method === 'DELETE') {
      assert.equal(url.pathname, '/api/drafts/binary-search');
      assert.equal(url.searchParams.get('language'), draft.language);
      assert.equal(url.searchParams.get('at'), draft.updatedAt);
      deletes += 1;
      current = null;
      return { body: { ok: true } };
    }
    assert.equal(url.pathname, '/api/drafts');
    assert.equal(url.searchParams.get('paged'), '1');
    return url.searchParams.has('cursor')
      ? { body: { drafts: current ? [current] : [], nextCursor: '' } }
      : { body: { drafts: [{ ...draft, language: 'python' }], nextCursor: 'second-page' } };
  };

  assert.equal(await findProWorkflowDraft(apiRequest, draft), current);
  await assert.rejects(deleteProWorkflowDraft(apiRequest, draft), /changed after it was seeded/);
  assert.equal(deletes, 0);

  current = { ...draft, updatedAt: '2026-11-20T00:00:00Z' };
  assert.ok(matchesWorkflowDraft(current, draft));
  await deleteProWorkflowDraft(apiRequest, draft);
  assert.equal(deletes, 1);
  assert.equal(await findProWorkflowDraft(apiRequest, draft), null);
});

test('workflow due-review fixtures advance an existing mirrored schedule', () => {
  const now = '2026-09-09T11:41:00.000Z';
  const stored = {
    reps: 4,
    due: '2026-09-09T12:00:00.000Z',
    fsrs: { reps: 4, due: '2026-09-09T12:00:00.000Z', stability: 1.2 },
  };
  const first = buildDueReviewFixture('binary-search', undefined, now);
  assert.equal(first.reps, 1);
  const next = buildDueReviewFixture('binary-search', stored, now);
  assert.equal(next.reps, 5);
  assert.equal(next.due, now);
  assert.deepEqual(next.fsrs, { reps: 5, due: now, stability: 1.2 });
  assert.equal(stored.reps, 4);
  assert.equal(stored.fsrs.due, '2026-09-09T12:00:00.000Z');
  assert.throws(
    () => buildDueReviewFixture('binary-search', { reps: -1 }, now),
    /invalid repetition/,
  );
});

test('live catalog grounding uses nested API titles', () => {
  assert.deepEqual(
    [...catalogTitleMap([{ topics: [{ items: [{ id: 'read-1', title: 'Readable title' }] }] }])],
    [['read-1', 'Readable title']],
  );
  assert.equal(catalogTitleMap({}).size, 0);
});

test('browser network audit distinguishes explicit local cancellation from loading failure', () => {
  const origins = new Set(['http://127.0.0.1:4321', 'http://127.0.0.1:8070']);
  assert.equal(
    isExpectedBrowserCancellation(
      'http://127.0.0.1:8070/api/notes',
      true,
      'net::ERR_ABORTED',
      origins,
    ),
    true,
  );
  assert.equal(
    isExpectedBrowserCancellation(
      'http://127.0.0.1:8070/api/notes',
      false,
      'net::ERR_INTERNET_DISCONNECTED',
      origins,
    ),
    false,
  );
  assert.equal(
    isExpectedBrowserCancellation(
      'https://example.com/api/notes',
      true,
      'net::ERR_ABORTED',
      origins,
    ),
    false,
  );
});

test('browser interception treats only vanished paused requests as cancellation', () => {
  assert.equal(isExpectedInterceptionCancellation(new Error('Invalid InterceptionId.')), true);
  assert.equal(
    isExpectedInterceptionCancellation(new Error('No resource with given identifier found')),
    true,
  );
  assert.equal(isExpectedInterceptionCancellation(new Error('Access denied')), false);
});

test('browser error evidence is consumed once instead of repeated at shutdown', () => {
  const context = {
    __learnWorkflowErrors: [{ kind: 'console.error', text: 'request answered HTTP 500' }],
  };
  assert.deepEqual(runInNewContext(TAKE_BROWSER_ERRORS_EXPRESSION, context), [
    { kind: 'console.error', text: 'request answered HTTP 500' },
  ]);
  assert.deepEqual(runInNewContext(TAKE_BROWSER_ERRORS_EXPRESSION, context), []);
});

test('a bounded board-layout warning allowance leaves other browser errors actionable', () => {
  const resize = {
    kind: 'error',
    text: 'ResizeObserver loop completed with undelivered notifications.',
  };
  const other = { kind: 'error', text: 'Unhandled application error' };
  const options = { allowedBrowserError: { ...resize, maxCount: 2 } };
  assert.deepEqual(actionableWorkflowBrowserErrors([resize, resize], options), []);
  assert.deepEqual(actionableWorkflowBrowserErrors([resize, other, resize], options), [other]);
  assert.deepEqual(actionableWorkflowBrowserErrors([resize, resize, resize], options), [resize]);
});

test('local asset warmup loads exact paths without a mounted notice and reuses each image', () => {
  const paths = ['/assets/bg-notice-dark.svg', '/assets/bg-notice-light.svg'];
  const created = [];
  class FakeImage {
    complete = false;
    naturalWidth = 0;
    _src = '';

    constructor() {
      created.push(this);
    }

    get currentSrc() {
      return this._src;
    }

    get src() {
      return this._src;
    }

    set src(value) {
      this._src = new URL(value, 'http://127.0.0.1:4321').href;
    }
  }
  const context = { Image: FakeImage, URL };
  const expression = buildLocalImageWarmupExpression(paths);

  let state = runInNewContext(expression, context);
  assert.equal(state.ready, false);
  assert.equal(state.detail, 'found=2, loaded=0');
  assert.deepEqual(
    created.map((image) => new URL(image.src).pathname),
    paths,
  );

  created[0].complete = true;
  created[0].naturalWidth = 64;
  state = runInNewContext(expression, context);
  assert.equal(state.ready, false);
  assert.equal(state.detail, 'found=2, loaded=1');

  created[1].complete = true;
  created[1].naturalWidth = 64;
  state = runInNewContext(expression, context);
  assert.equal(state.ready, true);
  assert.equal(state.detail, 'found=2, loaded=2');
  assert.equal(created.length, 2);
});

test('live learner workflow requires visible actions and drains browser network evidence', () => {
  const source = workflowAuditSource();
  for (const evidence of [
    'Pro FSRS review action',
    'Pro quiz answer action',
    '[role="progressbar"][aria-label="Checkpoint progress"]',
    '[aria-label="Open Bisect"]',
    'Pro online asset warmup',
    'buildLocalImageWarmupExpression',
    "'/assets/bg-notice-dark.svg'",
    "'/assets/bg-notice-light.svg'",
    'Pro Game Dojo open and close',
    // These two named the OLD reference path: click "Reference", read the
    // rendered solution lines, retype them into the editor with
    // Input.insertText. That path was replaced by seeding the draft into
    // localStorage before navigation, and its helper was left behind with no
    // caller — so both strings matched a function the audit never ran, and this
    // contract passed while covering nothing. They now name the live mechanism.
    'buildReferenceDraftFixture',
    'Pro reference draft',
    'Pro Debug trace recording',
    'Pro timed assessment submit and cold reload',
    'Pro project export download',
    "browser.on('Network.responseReceived'",
    "browser.on('Network.loadingFailed'",
    "browser.on('Network.requestServedFromCache'",
    "browser.on('Page.frameNavigated'",
    'completedBeforeRegistration',
  ]) {
    assert.match(source, new RegExp(evidence.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('the Plans review entry opens the runnable stage that renders the due-review controls', () => {
  const source = readFileSync(
    new URL('../../src/surfaces/learning/learn/plans/PlansPage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(source, /stage: 'overview' \| 'run' = 'run'/);
  assert.match(source, /openProblem\(item\.itemId, \{ stage \}\);/);
  assert.match(source, /onStartPlan: \(planId: string\) => void handleStart\(planId\)/);
  assert.match(source, /handleStart\(created\.id, 'overview'\)/);
});

test('language inference and final error redaction do not expose session material', () => {
  assert.equal(normalizeRunnerLanguage('', 'Main.java', ''), 'java');
  assert.equal(normalizeRunnerLanguage('tsx'), 'typescript');
  assert.equal(
    redactSecrets('request had free-secret and admin-secret', ['free-secret', 'admin-secret']),
    'request had [redacted] and [redacted]',
  );
});

test('Pad API evidence matches the shipped policies and grounded neighbors', () => {
  assert.equal(
    hasDeterministicRecommendations({
      contractVersion: 1,
      policyVersion: 'deterministic-v1',
      recommendations: [{ itemId: 'binary-search', policyVersion: 'deterministic-v1' }],
    }),
    true,
  );
  assert.equal(
    hasDeterministicRecommendations({
      contractVersion: 1,
      policyVersion: 'learned-rank-v1',
      recommendations: [{ itemId: 'binary-search', policyVersion: 'learned-rank-v1' }],
    }),
    false,
  );
  assert.equal(
    hasDeterministicRecommendations({
      contractVersion: 1,
      policyVersion: 'deterministic-v1',
      recommendations: [],
    }),
    false,
  );
  assert.equal(
    hasRetiredEchoes({
      contractVersion: 1,
      source: 'ml-unavailable',
      policyVersion: 'echoes-unavailable',
      hits: [],
      clusters: [],
    }),
    true,
  );
  assert.equal(
    hasRetiredEchoes({
      contractVersion: 1,
      source: 'model',
      policyVersion: 'echoes-padml-v1',
      hits: [{ itemId: 'binary-search' }],
      clusters: [],
    }),
    false,
  );
  const titles = new Map([
    ['binary-search', 'Binary Search'],
    ['two-sum-sorted', 'Two Sum II'],
  ]);
  assert.equal(
    hasGroundedSimilarItems(
      { items: [{ itemId: 'two-sum-sorted', title: 'Two Sum II', score: 0.82 }] },
      'binary-search',
      titles,
    ),
    true,
  );
  assert.equal(
    hasGroundedSimilarItems(
      { items: [{ itemId: 'missing', title: 'Invented', score: 0.82 }] },
      'binary-search',
      titles,
    ),
    false,
  );
});
