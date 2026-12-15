export function percentile(values, quantile) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(quantile * sorted.length) - 1));
  return sorted[index];
}

function numericSummary(values) {
  if (values.length === 0) return { count: 0, average: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  return {
    count: values.length,
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    p99: percentile(values, 0.99),
    max: Math.max(...values)
  };
}

export class StressMetrics {
  constructor() {
    this.records = [];
    this.scheduled = 0;
    this.dropped = 0;
    this.startedAt = 0;
    this.endedAt = 0;
    this.eventLoopLagMs = [];
    this.arrivalLatenessMs = [];
    this.stageTimeline = [];
    this.maxActiveTasks = 0;
  }

  record(record) {
    this.records.push(record);
  }

  summarize() {
    const durationSeconds = Math.max(0.001, (this.endedAt - this.startedAt) / 1000);
    const http = this.records.filter((record) => record.kind === 'http');
    const writes = http.filter((record) => record.write);
    const health = http.filter((record) => record.operation === 'health');
    const errors = http.filter((record) => record.error);
    const unexpected = http.filter((record) => !record.expected);
    const throttled = http.filter((record) => record.status === 429);
    const byOperation = {};
    for (const operation of [...new Set(http.map((record) => record.operation))].sort()) {
      const rows = http.filter((record) => record.operation === operation);
      byOperation[operation] = {
        requests: rows.length,
        errors: rows.filter((record) => record.error).length,
        unexpected: rows.filter((record) => !record.expected).length,
        statuses: Object.fromEntries([...new Set(rows.map((record) => String(record.status ?? 'error')))].sort().map((status) => [
          status,
          rows.filter((record) => String(record.status ?? 'error') === status).length
        ])),
        bytes: rows.reduce((sum, record) => sum + (record.bytes ?? 0), 0),
        latencyMs: numericSummary(rows.map((record) => record.durationMs))
      };
    }
    return {
      durationSeconds,
      expectedScheduled: this.stageTimeline.reduce((sum, stage) => sum + stage.expectedScheduled, 0),
      scheduled: this.scheduled,
      completed: http.length,
      dropped: this.dropped,
      achievedScheduleRatio: this.scheduled === 0 ? 0 : http.length / this.scheduled,
      requestsPerSecond: http.length / durationSeconds,
      errors: errors.length,
      errorRate: http.length === 0 ? 1 : errors.length / http.length,
      unexpected: unexpected.length,
      unexpectedStatusRate: http.length === 0 ? 1 : unexpected.length / http.length,
      throttled: throttled.length,
      latencyMs: numericSummary(http.map((record) => record.durationMs)),
      writeLatencyMs: numericSummary(writes.map((record) => record.durationMs)),
      healthLatencyMs: numericSummary(health.map((record) => record.durationMs)),
      eventLoopLagMs: numericSummary(this.eventLoopLagMs),
      arrivalLatenessMs: numericSummary(this.arrivalLatenessMs),
      operationCount: Object.keys(byOperation).length,
      stageScheduleMismatches: this.stageTimeline.filter((stage) => stage.scheduled !== stage.expectedScheduled).length,
      stageConcurrencyViolations: this.stageTimeline.filter((stage) => stage.maxActiveTasks > stage.targetVus).length,
      maxActiveTasks: this.maxActiveTasks,
      byOperation,
      stages: this.stageTimeline
    };
  }
}

export function evaluateThresholds({ profile, http, coldCache, websocket, recovery, hotRow, resources, requiredOperations = [] }) {
  const expected = profile.thresholds;
  const minimumOperationCount = profile.canonical ? requiredOperations.length : 1;
  const checks = [
    ['scheduled arrival count', http.scheduled, '>=', http.expectedScheduled],
    ['scheduled arrival overflow', http.scheduled, '<=', http.expectedScheduled],
    ['per-stage schedule mismatches', http.stageScheduleMismatches, '<=', 0],
    ['dropped or excessively late arrivals', http.dropped, '<=', 0],
    ['stage concurrency violations', http.stageConcurrencyViolations, '<=', 0],
    ['scheduled throughput', http.achievedScheduleRatio, '>=', expected.achievedScheduleRatio],
    ['HTTP sample count', http.latencyMs.count, '>=', expected.minimumHttpSamples],
    ['write sample count', http.writeLatencyMs.count, '>=', expected.minimumWriteSamples],
    ['health sample count', http.healthLatencyMs.count, '>=', expected.minimumHealthSamples],
    ['operation coverage', http.operationCount, '>=', minimumOperationCount],
    ['HTTP error rate', http.errorRate, '<=', expected.httpErrorRate],
    ['unexpected status rate', http.unexpectedStatusRate, '<=', expected.unexpectedStatusRate],
    ['HTTP p95 ms', http.latencyMs.p95, '<=', expected.httpP95Ms],
    ['HTTP p99 ms', http.latencyMs.p99, '<=', expected.httpP99Ms],
    ['write p95 ms', http.writeLatencyMs.p95, '<=', expected.writeP95Ms],
    ['write p99 ms', http.writeLatencyMs.p99, '<=', expected.writeP99Ms],
    ['health p95 ms', http.healthLatencyMs.p95, '<=', expected.healthP95Ms],
    ['health p99 ms', http.healthLatencyMs.p99, '<=', expected.healthP99Ms],
    ['cold-cache semantic consistency', coldCache.passed ? 1 : 0, '>=', 1],
    ['cold-cache p99 ms', coldCache.p99Ms, '<=', expected.coldCacheP99Ms],
    ['event-loop lag p99 ms', http.eventLoopLagMs.p99, '<=', expected.eventLoopLagP99Ms],
    ['arrival lateness p99 ms', http.arrivalLatenessMs.p99, '<=', expected.arrivalLatenessP99Ms],
    ['WebSocket requested connections', websocket.requestedConnections, '>=', 1],
    ['WebSocket connect rate', websocket.connectRate, '>=', expected.websocketConnectRate],
    ['WebSocket connection errors', websocket.connectionErrors, '<=', 0],
    ['WebSocket welcomes', websocket.welcomes, '>=', websocket.openedConnections],
    ['WebSocket welcome overflow', websocket.welcomes, '<=', websocket.openedConnections],
    ['WebSocket sent messages', websocket.messagesSent, '>=', 1],
    ['WebSocket expected deliveries', websocket.expectedRelayDeliveries, '>=', expected.minimumRelaySamples],
    ['WebSocket unique deliveries', websocket.uniqueRelayDeliveries, '>=', expected.minimumRelaySamples],
    ['WebSocket delivery ratio', websocket.deliveryRatio, '>=', expected.websocketDeliveryRatio],
    ['WebSocket duplicate deliveries', websocket.duplicateRelayDeliveries, '<=', 0],
    ['WebSocket unexpected relays', websocket.unexpectedRelayDeliveries, '<=', 0],
    ['WebSocket unexpected closes', websocket.unexpectedCloses, '<=', 0],
    ['WebSocket forced terminations', websocket.forcedTerminations, '<=', 0],
    ['WebSocket invalid messages', websocket.invalidMessages, '<=', 0],
    ['WebSocket relay p95 ms', websocket.relayLatencyMs.p95, '<=', expected.websocketRelayP95Ms],
    ['WebSocket relay p99 ms', websocket.relayLatencyMs.p99, '<=', expected.websocketRelayP99Ms],
    ['recovery health success rate', recovery.successRate, '>=', 1],
    ['recovery room count', recovery.roomsAfter, '===', 0],
    ['hot-row monotonic result', hotRow.passed ? 1 : 0, '>=', 1],
    ['idle-in-transaction after recovery', resources.finalIdleInTransaction, '<=', 0],
    ['database pool ceiling', resources.maxDatabaseConnections, '<=', 38],
    ['resource sample count', resources.samples, '>=', 2],
    ['resource sampler errors', resources.sampleErrors, '<=', 0],
    ['server alive after recovery', resources.serverAliveAtStop ? 1 : 0, '>=', 1],
    ['server log captured', resources.serverLogBytes, '>=', 1],
    ['RSS recovered', resources.rssRecovered ? 1 : 0, '>=', 1],
    ['file descriptors recovered', resources.fileDescriptorsRecovered ? 1 : 0, '>=', 1],
    ['critical server log markers', resources.criticalLogMarkers, '<=', 0]
  ].map(([name, actual, operator, limit]) => ({
    name,
    actual,
    operator,
    limit,
    passed: operator === '<=' ? actual <= limit : operator === '===' ? actual === limit : actual >= limit
  }));
  return { checks, passed: checks.every((check) => check.passed) };
}
