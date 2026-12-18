import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertServerDatabaseName,
  parseDisposableTestDatabaseUrl,
} from '../db/disposableDatabaseGuard.lib.mjs';
import { GoTestAudit, normalizeGoSkipReason } from './goTestAudit.lib.mjs';

const documentedPackage = 'github.com/LinearBits/linear-bits/internal/domains/admin/admin';
const documentedTest = 'TestResolvedFreeSetCountUsesPublicProblemVisibility';

function event(packageName, value) {
  return JSON.stringify({ Package: packageName, ...value });
}

function analyzeGoTestEvents(raw, mode) {
  const audit = new GoTestAudit(mode);
  const skips = [];
  for (const line of raw.split('\n')) {
    const update = audit.readLine(line);
    if (update?.kind === 'skip') skips.push(update);
  }
  return { ...audit.finish(), skips };
}

function skipStream(
  packageName,
  testName,
  reason,
  { includeRun = true, includeTrailer = true } = {},
) {
  const events = [event(packageName, { Action: 'start' })];
  if (includeRun) events.push(event(packageName, { Action: 'run', Test: testName }));
  events.push(
    event(packageName, {
      Action: 'output',
      Test: testName,
      Output: `    audit_test.go:42: ${reason}\n`,
    }),
  );
  if (includeTrailer) {
    events.push(
      event(packageName, {
        Action: 'output',
        Test: testName,
        Output: `--- SKIP: ${testName} (0.00s)\n`,
      }),
    );
  }
  events.push(event(packageName, { Action: 'skip', Test: testName }));
  return events.join('\n');
}

test('accepts only an exact package, test, and normalized reason tuple', () => {
  const report = analyzeGoTestEvents(
    skipStream(documentedPackage, documentedTest, 'TEST_DATABASE_URL not set'),
    'hermetic',
  );
  assert.equal(report.skips.length, 1);
  assert.equal(report.unexpected, 0);
  assert.equal(report.skips[0].reason, 'TEST_DATABASE_URL not set');
  assert.equal(report.skips[0].authentic, true);
});

test('normalizes source locations and whitespace without weakening the reason', () => {
  assert.equal(
    normalizeGoSkipReason(
      '=== RUN   TestExample\n    feature_test.go:204: exact   documented reason\n--- SKIP: TestExample (0.00s)\n',
    ),
    'exact documented reason',
  );
});

test('spells the workspace root as <workspace> and leaves other paths exact', () => {
  const output =
    '    seed_test.go:9: open /ci/work/linear-private/seed and /elsewhere/linear-private/seed\n';
  assert.equal(
    normalizeGoSkipReason(output, { workspaceRoots: ['/ci/work/'] }),
    'open <workspace>/linear-private/seed and /elsewhere/linear-private/seed',
  );
  assert.equal(
    normalizeGoSkipReason(output),
    'open /ci/work/linear-private/seed and /elsewhere/linear-private/seed',
  );
});

test('rejects an allowed reason attached to an unlisted package or test', () => {
  const wrongPackage = analyzeGoTestEvents(
    skipStream('example.test', documentedTest, 'TEST_DATABASE_URL not set'),
    'hermetic',
  );
  const wrongTest = analyzeGoTestEvents(
    skipStream(documentedPackage, 'TestSyntheticDatabaseSkip', 'TEST_DATABASE_URL not set'),
    'hermetic',
  );
  assert.equal(wrongPackage.unexpected, 1);
  assert.equal(wrongTest.unexpected, 1);
});

test('rejects a changed reason and a synthetic skip event', () => {
  const changedReason = analyzeGoTestEvents(
    skipStream(documentedPackage, documentedTest, 'TEST_DATABASE_URL unexpectedly absent'),
    'hermetic',
  );
  const synthetic = analyzeGoTestEvents(
    skipStream(documentedPackage, documentedTest, 'TEST_DATABASE_URL not set', {
      includeRun: false,
      includeTrailer: false,
    }),
    'hermetic',
  );
  assert.equal(changedReason.unexpected, 1);
  assert.equal(synthetic.unexpected, 1);
  assert.equal(synthetic.skips[0].authentic, false);
});

test('integration mode rejects database and live-ML skips', () => {
  const database = analyzeGoTestEvents(
    skipStream(documentedPackage, documentedTest, 'TEST_DATABASE_URL not set'),
    'integration',
  );
  const ml = analyzeGoTestEvents(
    skipStream(
      'github.com/LinearBits/linear-bits/internal/domains/learning/learning',
      'TestLiveSimilarItems',
      'set LINEAR_ML_PAD_LIVE=1',
    ),
    'integration',
  );
  assert.equal(database.unexpected, 1);
  assert.equal(ml.unexpected, 1);
});

test('publisher coverage tests require execution in the integration lane', () => {
  const ingestPackage = 'github.com/LinearBits/linear-job/jobs/ingest';
  const cases = [
    ...[
      'TestCompanyPollPersistsCoverageAcrossFailures',
      'TestFreshCollectionCanClearOldHTTPValidators',
      'TestDistinctAgencyRequisitionsNeverAutoMerge',
      'TestRepointingBoardClearsPreviousCoverage',
      'TestPublisherDiscoveryRotatesBoundedBatch',
      'TestPublisherDiscoveryDurableWithoutApplication',
    ].map((name) => [ingestPackage, name, 'TEST_DATABASE_URL not set']),
    [
      'github.com/LinearBits/linear-job/jobs',
      'TestCompanyListRetainsPausedBoardCoverage',
      'TEST_DATABASE_URL is not set',
    ],
  ];
  for (const [packageName, name, reason] of cases) {
    const stream = skipStream(packageName, name, reason);
    assert.equal(analyzeGoTestEvents(stream, 'hermetic').unexpected, 0, name);
    assert.equal(analyzeGoTestEvents(stream, 'integration').unexpected, 1, name);
  }
});

test('fails closed on malformed, empty, and zero-test streams', () => {
  assert.throws(() => analyzeGoTestEvents('', 'hermetic'), /empty/);
  assert.throws(() => analyzeGoTestEvents('not json', 'hermetic'), /malformed/);
  assert.throws(() => analyzeGoTestEvents('null', 'hermetic'), /malformed/);
  assert.throws(() => analyzeGoTestEvents('{}', 'hermetic'), /malformed/);
  assert.throws(
    () =>
      analyzeGoTestEvents(
        [
          event('example.test', { Action: 'start' }),
          event('example.test', { Action: 'pass' }),
        ].join('\n'),
        'hermetic',
      ),
    /zero tests/,
  );
});

test('reports a failed test immediately and limits its diagnostics', () => {
  const packageName = 'example.test';
  const audit = new GoTestAudit('hermetic', { maxFailureLines: 1 });
  const read = (value) => audit.readLine(event(packageName, value));
  read({ Action: 'output', Test: 'TestPassing', Output: 'passing trace\n' });
  read({ Action: 'pass', Test: 'TestPassing' });
  read({
    Action: 'output',
    Test: 'TestBroken',
    Output: `${'setup'.repeat(30_000)}\nassertion failed\n`,
  });
  const failure = read({ Action: 'fail', Test: 'TestBroken' });
  assert.equal(failure.kind, 'failure');
  assert.equal(
    failure.message,
    'FAIL example.test TestBroken\n[earlier output omitted]\nassertion failed',
  );
  assert.equal(read({ Action: 'fail' }).message, 'FAIL example.test');
  assert.deepEqual(audit.progress(), {
    activePackages: 0,
    activeSample: [],
    completedPackages: 1,
    completedTests: 2,
    failures: 2,
  });
});

test('clears completed test state before a repeated run of the same test', () => {
  const audit = new GoTestAudit('hermetic');
  const read = (value) =>
    audit.readLine(event(documentedPackage, { Test: documentedTest, ...value }));
  read({ Action: 'run' });
  read({ Action: 'output', Output: 'audit_test.go:42: prior run output\n' });
  read({ Action: 'pass' });
  read({ Action: 'run' });
  read({ Action: 'output', Output: 'audit_test.go:42: TEST_DATABASE_URL not set\n' });
  const trailer = `--- SKIP: ${documentedTest} (0.00s)\n`;
  read({ Action: 'output', Output: trailer });
  assert.equal(read({ Action: 'skip' }).allowed, true);
  read({ Action: 'output', Output: 'audit_test.go:42: TEST_DATABASE_URL not set\n' });
  read({ Action: 'output', Output: trailer });
  assert.equal(read({ Action: 'skip' }).authentic, false);
  assert.deepEqual(audit.finish(), { passed: 1, skipped: 2, unexpected: 1 });
});

test('rejects a matching skip whose earlier reason exceeded the audit limit', () => {
  const audit = new GoTestAudit('hermetic');
  const read = (value) =>
    audit.readLine(event(documentedPackage, { Test: documentedTest, ...value }));
  read({ Action: 'run' });
  read({ Action: 'output', Output: `audit_test.go:42: ${'changed reason'.repeat(10_000)}\n` });
  read({ Action: 'output', Output: 'audit_test.go:43: TEST_DATABASE_URL not set\n' });
  read({ Action: 'output', Output: `--- SKIP: ${documentedTest} (0.00s)\n` });
  assert.equal(read({ Action: 'skip' }).allowed, false);
  assert.equal(audit.finish().unexpected, 1);
});

test('reports canceled package and build failures, then releases their diagnostics', () => {
  const audit = new GoTestAudit('hermetic');
  audit.readLine(event('example.test', { Action: 'run', Test: 'TestWaiting' }));
  audit.readLine(
    event('example.test', { Action: 'output', Test: 'TestWaiting', Output: 'waiting for timer\n' }),
  );
  audit.readLine(event('example.test', { Action: 'output', Output: 'panic: timed out\n' }));
  assert.deepEqual(audit.progress().activeSample, ['example.test']);
  assert.equal(
    audit.readLine(event('example.test', { Action: 'fail' })).message,
    'FAIL example.test\nwaiting for timer\npanic: timed out',
  );
  audit.readLine(
    JSON.stringify({
      ImportPath: 'example.build',
      Action: 'build-output',
      Output: 'compile error\n',
    }),
  );
  const failure = audit.readLine(
    JSON.stringify({ ImportPath: 'example.build', Action: 'build-fail' }),
  );
  assert.equal(failure.message, 'FAIL example.build\ncompile error');
  assert.equal(audit.progress().activePackages, 0);
});

test('accepts only literal-loopback PostgreSQL URLs with a disposable name marker', () => {
  const parsed = parseDisposableTestDatabaseUrl(
    'postgres://audit_user:s%40fe@127.0.0.1:55432/linear_learn_audit?sslmode=disable',
  );
  assert.deepEqual(parsed, {
    database: 'linear_learn_audit',
    host: '127.0.0.1',
    password: 's@fe',
    port: '55432',
    sslmode: 'disable',
    user: 'audit_user',
  });
  assert.equal(
    parseDisposableTestDatabaseUrl('postgres://postgres@[::1]/linear_learn_audit').database,
    'linear_learn_audit',
  );
  assert.equal(
    parseDisposableTestDatabaseUrl('postgres://postgres@127.0.0.1/linear_learn_audit_integration')
      .database,
    'linear_learn_audit_integration',
  );
  assert.equal(
    parseDisposableTestDatabaseUrl('postgres://postgres@127.0.0.1/linear_learn_audit_test')
      .database,
    'linear_learn_audit_test',
  );
});

test('rejects remote, hostname, durable-name, and connection-option database URLs', () => {
  assert.throws(
    () => parseDisposableTestDatabaseUrl('postgres://postgres@10.0.0.2/prod_audit'),
    /literal loopback/,
  );
  assert.throws(
    () => parseDisposableTestDatabaseUrl('postgres://postgres@localhost/learn_audit'),
    /literal loopback/,
  );
  assert.throws(
    () => parseDisposableTestDatabaseUrl('postgres://postgres@127.0.0.1/linear_pad'),
    /database name must be a Linear Learn audit database/,
  );
  assert.throws(
    () => parseDisposableTestDatabaseUrl('postgres://postgres@127.0.0.1/prod_audit'),
    /database name must be a Linear Learn audit database/,
  );
  assert.throws(
    () =>
      parseDisposableTestDatabaseUrl(
        'postgres://postgres@127.0.0.1/learn_audit?host=/var/run/postgresql',
      ),
    /query parameter host is not allowed/,
  );
});

test('requires the server-reported database name to match the disposable URL name', () => {
  assert.equal(
    assertServerDatabaseName('linear_learn_audit\n', 'linear_learn_audit'),
    'linear_learn_audit',
  );
  assert.equal(
    assertServerDatabaseName('linear_learn_audit_integration\n', 'linear_learn_audit_integration'),
    'linear_learn_audit_integration',
  );
  assert.equal(
    assertServerDatabaseName('linear_learn_audit_test\n', 'linear_learn_audit_test'),
    'linear_learn_audit_test',
  );
  assert.throws(
    () => assertServerDatabaseName('linear_pad\n', 'linear_learn_audit'),
    /did not match/,
  );
  assert.throws(
    () => assertServerDatabaseName('linear_pad\n', 'linear_pad'),
    /must be a Linear Learn audit database/,
  );
});
