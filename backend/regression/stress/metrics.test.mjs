import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateThresholds, StressMetrics, percentile } from './metrics.mjs';
import { loadProfile } from './profiles.mjs';

test('percentiles use nearest-rank semantics', () => {
  assert.equal(percentile([], 0.95), 0);
  assert.equal(percentile([1, 2, 3, 4, 100], 0.5), 3);
  assert.equal(percentile([1, 2, 3, 4, 100], 0.99), 100);
});

test('metrics preserve per-operation failures and throughput', () => {
  const metrics = new StressMetrics();
  metrics.startedAt = 0;
  metrics.endedAt = 2000;
  metrics.scheduled = 2;
  metrics.record({ kind: 'http', operation: 'health', status: 200, durationMs: 10, bytes: 20, expected: true, write: false });
  metrics.record({ kind: 'http', operation: 'write', status: 500, durationMs: 20, bytes: 5, expected: false, write: true, error: false });
  const summary = metrics.summarize();
  assert.equal(summary.completed, 2);
  assert.equal(summary.requestsPerSecond, 1);
  assert.equal(summary.unexpected, 1);
  assert.equal(summary.byOperation.write.statuses['500'], 1);
  assert.equal(summary.writeLatencyMs.p95, 20);
});

test('threshold evaluation rejects empty measurement classes', () => {
  const metrics = new StressMetrics();
  metrics.startedAt = 0;
  metrics.endedAt = 1000;
  metrics.stageTimeline.push({ expectedScheduled: 0, scheduled: 0, maxActiveTasks: 0, targetVus: 1 });
  const thresholds = evaluateThresholds({
    profile: loadProfile('smoke'),
    http: metrics.summarize(),
    coldCache: { passed: true, p99Ms: 0 },
    websocket: {
      requestedConnections: 1, openedConnections: 1, connectionErrors: 0, connectRate: 1, welcomes: 1,
      messagesSent: 1, expectedRelayDeliveries: 1, uniqueRelayDeliveries: 1, deliveryRatio: 1,
      duplicateRelayDeliveries: 0, unexpectedRelayDeliveries: 0, unexpectedCloses: 0, forcedTerminations: 0,
      invalidMessages: 0, relayLatencyMs: { p95: 0, p99: 0 }
    },
    recovery: { successRate: 1, roomsAfter: 0 },
    hotRow: { passed: true },
    resources: {
      finalIdleInTransaction: 0, maxDatabaseConnections: 0, samples: 2, sampleErrors: 0,
      serverAliveAtStop: true, serverLogBytes: 1, rssRecovered: true, fileDescriptorsRecovered: true,
      criticalLogMarkers: 0
    },
    requiredOperations: ['health', 'write']
  });
  assert.equal(thresholds.passed, false);
  assert.equal(thresholds.checks.find((check) => check.name === 'HTTP sample count').passed, false);
  assert.equal(thresholds.checks.find((check) => check.name === 'write sample count').passed, false);
  assert.equal(thresholds.checks.find((check) => check.name === 'health sample count').passed, false);
});
