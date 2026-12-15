import assert from 'node:assert/strict';
import test from 'node:test';
import { finalizeStressReport } from './finalize.mjs';

test('final evidence includes sanitized post-shutdown log and exit status gates', () => {
  const report = {
    metadata: {},
    resources: { serverLogBytes: 1, criticalLogMarkers: 0 },
    thresholds: {
      checks: [
        { name: 'server log captured', actual: 1, operator: '>=', limit: 1, passed: true },
        { name: 'critical server log markers', actual: 0, operator: '<=', limit: 0, passed: true }
      ],
      passed: true
    }
  };
  const serverLog = 'GET /api/rooms/private-capability\nshutdown complete\n';
  const finalized = finalizeStressReport(report, { serverLog, serverExitStatus: 143, collectionRoot: '/workspace/regression' });
  assert.match(finalized.sanitizedLog, /\/api\/rooms\/__REDACTED__/);
  assert.doesNotMatch(finalized.sanitizedLog, /private-capability/);
  assert.equal(finalized.report.resources.serverLogBytes, Buffer.byteLength(finalized.sanitizedLog));
  assert.equal(finalized.report.resources.serverLogSensitiveValuesRedacted, 1);
  assert.equal(finalized.report.resources.serverLogPrivateFieldsRemaining, 0);
  assert.equal(finalized.report.thresholds.passed, true);
  assert.equal(finalized.report.thresholds.checks.find((check) => check.name === 'server shutdown exit status').passed, true);
});

test('post-shutdown critical markers fail final evidence', () => {
  const report = { metadata: {}, resources: {}, thresholds: { checks: [], passed: true } };
  const finalized = finalizeStressReport(report, { serverLog: 'panic: shutdown failed\n', serverExitStatus: 1, collectionRoot: '/workspace/regression' });
  assert.equal(finalized.report.resources.criticalLogMarkers, 1);
  assert.equal(finalized.report.thresholds.passed, false);
});
