import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectEvidence, sanitizeEvidence } from '../scripts/sanitize-evidence.mjs';
import { writeStressReports } from './report.mjs';
import { inspectServerLog } from './resources.mjs';

const shutdownStatuses = new Set([0, 143]);

function replaceCheck(checks, name, replacement) {
  const index = checks.findIndex((check) => check.name === name);
  if (index === -1) checks.push(replacement);
  else checks[index] = replacement;
}

export function finalizeStressReport(report, { serverLog, serverExitStatus, collectionRoot }) {
  const sanitized = sanitizeEvidence(serverLog, collectionRoot);
  const inspection = inspectEvidence(sanitized.text, collectionRoot);
  const logMetrics = inspectServerLog(sanitized.text);
  const resources = {
    ...report.resources,
    ...logMetrics,
    serverExitStatus,
    serverLogSensitiveValuesRedacted: sanitized.sensitiveValuesRedacted,
    serverLogLocalIdentifiersNormalized: sanitized.localIdentifiersNormalized,
    serverLogPrivateFieldsRemaining: inspection.sensitiveValues + inspection.absolutePaths + inspection.hostnames
  };
  const checks = report.thresholds.checks.map((check) => ({ ...check }));
  replaceCheck(checks, 'server log captured', { name: 'server log captured', actual: resources.serverLogBytes, operator: '>=', limit: 1, passed: resources.serverLogBytes >= 1 });
  replaceCheck(checks, 'critical server log markers', { name: 'critical server log markers', actual: resources.criticalLogMarkers, operator: '<=', limit: 0, passed: resources.criticalLogMarkers === 0 });
  replaceCheck(checks, 'server shutdown exit status', { name: 'server shutdown exit status', actual: serverExitStatus, operator: 'in', limit: '0,143', passed: shutdownStatuses.has(serverExitStatus) });
  replaceCheck(checks, 'server log private fields remaining', { name: 'server log private fields remaining', actual: resources.serverLogPrivateFieldsRemaining, operator: '<=', limit: 0, passed: resources.serverLogPrivateFieldsRemaining === 0 });
  return {
    report: {
      ...report,
      metadata: { ...report.metadata, evidenceFinalizedAt: new Date().toISOString() },
      resources,
      thresholds: { checks, passed: checks.every((check) => check.passed) }
    },
    sanitizedLog: sanitized.text
  };
}

function atomicWrite(file, value) {
  const temporary = `${file}.${process.pid}.finalizing`;
  try {
    fs.writeFileSync(temporary, value, { mode: fs.statSync(file).mode & 0o777 });
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary);
  }
}

function main() {
  const [reportDir, serverLogPath, collectionRoot, rawExitStatus] = process.argv.slice(2);
  if (!reportDir || !serverLogPath || !collectionRoot || rawExitStatus === undefined) {
    throw new Error('usage: finalize.mjs REPORT_DIR SERVER_LOG COLLECTION_ROOT SERVER_EXIT_STATUS');
  }
  const serverExitStatus = Number(rawExitStatus);
  if (!Number.isInteger(serverExitStatus)) throw new Error('server exit status must be an integer');
  const reportPath = path.join(path.resolve(reportDir), 'stress-result.json');
  const serverLog = fs.readFileSync(path.resolve(serverLogPath), 'utf8');
  const finalized = finalizeStressReport(JSON.parse(fs.readFileSync(reportPath, 'utf8')), {
    serverLog,
    serverExitStatus,
    collectionRoot: path.resolve(collectionRoot)
  });
  atomicWrite(path.resolve(serverLogPath), finalized.sanitizedLog);
  writeStressReports(path.resolve(reportDir), finalized.report);
  if (!finalized.report.thresholds.passed) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
