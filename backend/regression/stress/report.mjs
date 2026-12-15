import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function escapeXML(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function format(value, digits = 2) {
  return Number.isFinite(value) ? Number(value).toFixed(digits) : String(value);
}

export function runMetadata({ collectionRoot, profile, mode, runId }) {
  const routeMapPath = path.join(collectionRoot, '90-contract-surface', 'route-map.json');
  const routeMapBytes = fs.readFileSync(routeMapPath);
  const routeMap = JSON.parse(routeMapBytes);
  return {
    schemaVersion: 2,
    runId,
    mode,
    profile: profile.name,
    profileDescription: profile.description,
    canonicalProfile: profile.canonical,
    durationScale: profile.durationScale,
    startedAt: new Date().toISOString(),
    gitSha: process.env.STRESS_GIT_SHA ?? 'unknown',
    gitDirty: process.env.STRESS_GIT_DIRTY === 'true',
    nodeVersion: process.version,
    brunoVersion: process.env.STRESS_BRUNO_VERSION ?? 'unknown',
    goVersion: process.env.STRESS_GO_VERSION ?? 'unknown',
    serverBinarySha256: process.env.STRESS_SERVER_SHA256 ?? 'unknown',
    harnessSha256: process.env.STRESS_HARNESS_SHA256 ?? 'unknown',
    routeCount: routeMap.routeCount,
    routeMapSha256: crypto.createHash('sha256').update(routeMapBytes).digest('hex')
  };
}

function junit(report) {
  const failures = report.thresholds.checks.filter((check) => !check.passed);
  const cases = report.thresholds.checks.map((check) => {
    const failure = check.passed ? '' : `<failure message="${escapeXML(`${check.actual} ${check.operator} ${check.limit}`)}"/>`;
    return `  <testcase classname="linear-pad.stress.${escapeXML(report.metadata.mode)}" name="${escapeXML(check.name)}">${failure}</testcase>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="linear-pad-stress" tests="${report.thresholds.checks.length}" failures="${failures.length}">\n${cases}\n</testsuite>\n`;
}

function loadMarkdown(report) {
  const checks = report.thresholds.checks.map((check) => `| ${check.name} | ${format(check.actual, 4)} | ${check.operator} ${format(check.limit, 4)} | ${check.passed ? 'PASS' : 'FAIL'} |`).join('\n');
  const operations = Object.entries(report.http.byOperation).map(([name, operation]) => `| ${name} | ${operation.requests} | ${Object.entries(operation.statuses).map(([status, count]) => `${status}:${count}`).join(' ')} | ${format(operation.latencyMs.p95)} | ${format(operation.latencyMs.p99)} | ${operation.unexpected} |`).join('\n');
  return `# Linear Pad stress report — ${report.metadata.runId}

- Profile: ${report.metadata.profile} (${report.metadata.canonicalProfile ? 'canonical' : `scaled ${report.metadata.durationScale}x`})
- Git: ${report.metadata.gitSha}${report.metadata.gitDirty ? ' (dirty)' : ''}
- Route manifest: ${report.metadata.routeCount} calls, SHA-256 \`${report.metadata.routeMapSha256}\`
- Result: ${report.thresholds.passed ? 'PASS' : 'FAIL'}
- HTTP: ${report.http.completed}/${report.http.scheduled} arrivals completed at ${format(report.http.requestsPerSecond)} req/s; p95 ${format(report.http.latencyMs.p95)} ms; p99 ${format(report.http.latencyMs.p99)} ms; arrival-lateness p99 ${format(report.http.arrivalLatenessMs.p99)} ms
- WebSocket: ${report.websocket.openedConnections}/${report.websocket.requestedConnections} connected; ${report.websocket.uniqueRelayDeliveries}/${report.websocket.expectedRelayDeliveries} unique relays delivered (${format(report.websocket.deliveryRatio * 100, 4)}%)
- Resources: peak RSS ${format(report.resources.peakRssKiB / 1024)} MiB; peak DB connections ${report.resources.maxDatabaseConnections}; peak file descriptors ${report.resources.peakFileDescriptors}

## Thresholds

| Gate | Actual | Required | Result |
| --- | ---: | ---: | :---: |
${checks}

## Endpoint results

| Operation | Requests | Statuses | p95 ms | p99 ms | Unexpected |
| --- | ---: | --- | ---: | ---: | ---: |
${operations}

## Correctness probes

- Cold cache: ${report.coldCache.passed ? 'PASS' : 'FAIL'}, ${report.coldCache.requests} requests, p99 ${format(report.coldCache.p99Ms)} ms.
- Hot row: ${report.hotRow.passed ? 'PASS' : 'FAIL'}, attempts ${report.hotRow.baselineAttempts} → ${report.hotRow.finalAttempts} across ${report.hotRow.concurrency} concurrent writes.
- Recovery: ${report.recovery.successes}/${report.recovery.requests} healthy, room count ${report.recovery.roomsAfter}.

Generated JSON, Markdown, and JUnit reports contain aggregate metrics only; request bodies, cookies, passwords, and response payloads are omitted. The companion server log is capability-sanitized after server shutdown.
`;
}

function rateMarkdown(report) {
  const cases = report.rateLimits.cases.map((item) => `| ${item.name} | ${item.configuredLimit} | ${item.requests} | ${item.accepted}/${item.maximumAccepted} | ${Object.entries(item.statuses).map(([status, count]) => `${status}:${count}`).join(' ')} | ${item.recoveryStatus}/${item.immediateStatus ?? '—'} | ${item.passed ? 'PASS' : 'FAIL'} |`).join('\n');
  return `# Linear Pad rate-limit stress report — ${report.metadata.runId}

- Result: ${report.thresholds.passed ? 'PASS' : 'FAIL'}
- Profile: ${report.metadata.profile}
- Throttled responses with Retry-After: ${report.rateLimits.retryAfterCoverage.withRetryAfter}/${report.rateLimits.retryAfterCoverage.throttledResponses}

| Bucket | Limit/min | Burst requests | Accepted/max | Statuses | Recovery/immediate | Result |
| --- | ---: | ---: | ---: | --- | ---: | :---: |
${cases}

Generated JSON, Markdown, and JUnit reports contain aggregate metrics only; request bodies, cookies, passwords, and response payloads are omitted. The companion server log is capability-sanitized after server shutdown.
`;
}

export function writeStressReports(reportDir, report) {
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'stress-result.json'), `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(path.join(reportDir, 'stress-junit.xml'), junit(report));
  fs.writeFileSync(path.join(reportDir, 'stress-report.md'), report.metadata.mode === 'rate' ? rateMarkdown(report) : loadMarkdown(report));
}
