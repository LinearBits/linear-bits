import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { auditVitestReport, formatIncompleteTests } from './vitestAuditResults.lib.mjs';
import { resolveVitestAuditScope } from './vitestAuditScope.lib.mjs';

const REQUIRED_NODE_VERSION = '24.19.0';

if (process.versions.node !== REQUIRED_NODE_VERSION) {
  console.error(
    `test:audit:vitest requires Node ${REQUIRED_NODE_VERSION}; received ${process.versions.node}`,
  );
  process.exit(1);
}

const scope = resolveVitestAuditScope(fileURLToPath(new URL('../../../', import.meta.url)));
for (const diagnostic of scope.diagnostics) console.log(diagnostic);

const require = createRequire(import.meta.url);
const vitestPackagePath = require.resolve('vitest/package.json');
const vitestPackage = JSON.parse(await readFile(vitestPackagePath, 'utf8'));
const vitestBin = path.resolve(path.dirname(vitestPackagePath), vitestPackage.bin.vitest);
const reportDirectory = await mkdtemp(path.join(tmpdir(), 'linear-learn-vitest-audit-'));
const reportPath = path.join(reportDirectory, 'vitest.json');
let run;
let audit;
let reportFailure;

try {
  run = spawnSync(
    process.execPath,
    [
      vitestBin,
      'run',
      ...scope.excludedTests.map((file) => `--exclude=${file}`),
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${reportPath}`,
    ],
    { cwd: process.cwd(), env: process.env, stdio: 'inherit' },
  );

  try {
    const report = JSON.parse(await readFile(reportPath, 'utf8'));
    audit = auditVitestReport(report);
  } catch (error) {
    reportFailure = error;
  }
} finally {
  await rm(reportDirectory, { recursive: true, force: true });
}

if (run.error) {
  console.error(`test:audit:vitest could not start Vitest: ${run.error.message}`);
  process.exit(1);
}
if (run.signal) {
  console.error(`test:audit:vitest: Vitest terminated by ${run.signal}`);
  process.exit(1);
}
if (reportFailure) {
  console.error(`test:audit:vitest could not verify the Vitest report: ${reportFailure.message}`);
  process.exit(run.status || 1);
}
if (audit.incompleteTests.length > 0 || audit.hasIncompleteCounters) {
  console.error('test:audit:vitest found tests that did not execute:');
  console.error(formatIncompleteTests(audit));
}
if (run.status !== 0) {
  process.exit(run.status || 1);
}
if (!audit.complete) {
  console.error(
    `test:audit:vitest incomplete: total=${audit.counts.total}, passed=${audit.counts.passed}, failed=${audit.counts.failed}, pending=${audit.counts.pending}, todo=${audit.counts.todo}`,
  );
  process.exit(1);
}

console.log(`test:audit:vitest: ${audit.counts.passed}/${audit.counts.total} tests executed`);
