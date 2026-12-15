const COMPLETE_STATUSES = new Set(['passed', 'failed']);
const INCOMPLETE_STATUSES = new Set(['skipped', 'pending', 'todo', 'disabled']);

function requireCount(report, name) {
  const value = report[name];
  if (!Number.isInteger(value) || value < 0) {
    throw new TypeError(`Vitest JSON report has invalid ${name}`);
  }
  return value;
}

export function auditVitestReport(report) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.testResults)) {
    throw new TypeError('Vitest JSON report is missing testResults');
  }

  const counts = {
    total: requireCount(report, 'numTotalTests'),
    passed: requireCount(report, 'numPassedTests'),
    failed: requireCount(report, 'numFailedTests'),
    pending: requireCount(report, 'numPendingTests'),
    todo: requireCount(report, 'numTodoTests'),
    pendingSuites: requireCount(report, 'numPendingTestSuites'),
  };
  const incompleteTests = [];

  for (const testFile of report.testResults) {
    if (!testFile || !Array.isArray(testFile.assertionResults)) {
      throw new TypeError('Vitest JSON report has invalid assertionResults');
    }
    for (const assertion of testFile.assertionResults) {
      const status = String(assertion?.status || 'unknown');
      if (!COMPLETE_STATUSES.has(status) && !INCOMPLETE_STATUSES.has(status)) {
        incompleteTests.push({
          file: String(testFile.name || '<unknown file>'),
          name: String(assertion?.fullName || assertion?.title || '<unnamed test>'),
          status: `unknown:${status}`,
        });
      } else if (INCOMPLETE_STATUSES.has(status)) {
        incompleteTests.push({
          file: String(testFile.name || '<unknown file>'),
          name: String(assertion?.fullName || assertion?.title || '<unnamed test>'),
          status,
        });
      }
    }
  }

  const hasIncompleteCounters = counts.pending > 0 || counts.todo > 0 || counts.pendingSuites > 0;
  return {
    counts,
    incompleteTests,
    complete:
      counts.total > 0 &&
      counts.failed === 0 &&
      !hasIncompleteCounters &&
      incompleteTests.length === 0 &&
      report.success === true,
    hasIncompleteCounters,
  };
}

export function formatIncompleteTests(audit) {
  const lines = audit.incompleteTests.map(
    (test) => `- ${test.status}: ${test.name} (${test.file})`,
  );
  if (audit.hasIncompleteCounters && lines.length === 0) {
    lines.push(
      `- report counters: pending=${audit.counts.pending}, todo=${audit.counts.todo}, pending suites=${audit.counts.pendingSuites}`,
    );
  }
  return lines.join('\n');
}
