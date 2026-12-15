import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapStressData } from './bootstrap.mjs';
import { assertLoopbackURL } from './http.mjs';
import { evaluateThresholds, StressMetrics } from './metrics.mjs';
import { loadProfile } from './profiles.mjs';
import { runColdCacheProbe, runHotRowProbe, runRecoveryProbe } from './probes.mjs';
import { runRateLimitContracts } from './rate-limits.mjs';
import { runHocuspocusProbe } from './hocuspocus.mjs';
import { runRealtimeWorkload } from './realtime.mjs';
import { runMetadata, writeStressReports } from './report.mjs';
import { startResourceMonitor } from './resources.mjs';
import { operations, runHTTPWorkload } from './workload.mjs';

const stressRoot = path.dirname(fileURLToPath(import.meta.url));
const collectionRoot = path.resolve(stressRoot, '..');
const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const profile = loadProfile(process.env.STRESS_PROFILE ?? 'stress', Number(process.env.STRESS_DURATION_SCALE ?? '1'));
const mode = process.env.STRESS_MODE === 'rate' ? 'rate' : 'load';
const reportDir = path.resolve(required('STRESS_REPORT_DIR'));
const config = {
  baseUrl: assertLoopbackURL(required('STRESS_BASE_URL')),
  origin: required('STRESS_ORIGIN'),
  adminEmail: required('STRESS_ADMIN_EMAIL'),
  adminPassword: required('STRESS_ADMIN_PASSWORD'),
  learnerPassword: required('STRESS_LEARNER_PASSWORD')
};
const serverPid = Number(required('STRESS_SERVER_PID'));
const databaseUrl = required('STRESS_DATABASE_URL');
const serverLog = required('STRESS_SERVER_LOG');
const metadata = runMetadata({ collectionRoot, profile, mode, runId: required('STRESS_RUN_ID') });

try {
  const bootstrap = await bootstrapStressData(config, mode === 'rate' ? Math.min(8, profile.accounts) : profile.accounts);
  const stopResources = await startResourceMonitor({ pid: serverPid, databaseUrl, serverLog });

  if (mode === 'rate') {
    const rateLimits = await runRateLimitContracts(config, bootstrap);
    const recovery = await runRecoveryProbe(config);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const resources = await stopResources();
    const checks = [
      ...rateLimits.cases.map((item) => ({ name: `${item.name} limiter`, actual: item.passed ? 1 : 0, operator: '>=', limit: 1, passed: item.passed })),
      { name: 'recovery health success rate', actual: recovery.successRate, operator: '>=', limit: 1, passed: recovery.successRate >= 1 },
      { name: 'recovery room count', actual: recovery.roomsAfter, operator: '===', limit: 0, passed: recovery.roomsAfter === 0 },
      { name: 'database pool ceiling', actual: resources.maxDatabaseConnections, operator: '<=', limit: 38, passed: resources.maxDatabaseConnections <= 38 },
      { name: 'idle-in-transaction after recovery', actual: resources.finalIdleInTransaction, operator: '<=', limit: 0, passed: resources.finalIdleInTransaction <= 0 },
      { name: 'resource sample count', actual: resources.samples, operator: '>=', limit: 2, passed: resources.samples >= 2 },
      { name: 'resource sampler errors', actual: resources.sampleErrors, operator: '<=', limit: 0, passed: resources.sampleErrors === 0 },
      { name: 'RSS recovered', actual: resources.rssRecovered ? 1 : 0, operator: '>=', limit: 1, passed: resources.rssRecovered },
      { name: 'file descriptors recovered', actual: resources.fileDescriptorsRecovered ? 1 : 0, operator: '>=', limit: 1, passed: resources.fileDescriptorsRecovered },
      { name: 'server alive after recovery', actual: resources.serverAliveAtStop ? 1 : 0, operator: '>=', limit: 1, passed: resources.serverAliveAtStop },
      { name: 'server log captured', actual: resources.serverLogBytes, operator: '>=', limit: 1, passed: resources.serverLogBytes >= 1 },
      { name: 'critical server log markers', actual: resources.criticalLogMarkers, operator: '<=', limit: 0, passed: resources.criticalLogMarkers === 0 }
    ];
    const report = { metadata: { ...metadata, completedAt: new Date().toISOString() }, rateLimits, recovery, resources, thresholds: { checks, passed: checks.every((check) => check.passed) } };
    writeStressReports(reportDir, report);
    if (!report.thresholds.passed) process.exitCode = 1;
  } else {
    const coldCache = await runColdCacheProbe(config);
    const metrics = new StressMetrics();
    const [_, websocket] = await Promise.all([
      runHTTPWorkload({ config, bootstrap, profile, metrics }),
      runRealtimeWorkload({ config, bootstrap, profile })
    ]);
    const hotRow = await runHotRowProbe(config, bootstrap);
    const recovery = await runRecoveryProbe(config);
    const hocuspocus = await runHocuspocusProbe({ ...config, accounts: bootstrap.accounts });
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const resources = await stopResources();
    const http = metrics.summarize();
    const thresholds = evaluateThresholds({ profile, http, coldCache, websocket, recovery, hotRow, resources, requiredOperations: operations.map((operation) => operation.name) });
    if (!hocuspocus.skipped) {
      thresholds.checks.push(
        { name: 'hocuspocus health', actual: hocuspocus.healthOk ? 1 : 0, operator: '>=', limit: 1, passed: hocuspocus.healthOk },
        { name: 'hocuspocus token path', actual: hocuspocus.tokenOk ? 1 : 0, operator: '>=', limit: 1, passed: hocuspocus.tokenOk }
      );
      thresholds.passed = thresholds.checks.every((check) => check.passed);
    }
    const report = {
      metadata: { ...metadata, completedAt: new Date().toISOString() },
      configuration: {
        accounts: bootstrap.accounts.length,
        stages: profile.stages.map(({ name, durationMs, vus, rps, synchronized = false }) => ({ name, durationMs, vus, rps, synchronized })),
        websocket: profile.websocket,
        hocuspocusUrl: process.env.STRESS_HOCUSPOCUS_URL ?? null,
        padmlIncluded: true
      },
      http,
      websocket,
      hocuspocus,
      coldCache,
      hotRow,
      recovery,
      resources,
      thresholds
    };
    writeStressReports(reportDir, report);
    if (!thresholds.passed) process.exitCode = 1;
  }
} catch (error) {
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'stress-fatal.json'), `${JSON.stringify({
    metadata,
    error: error instanceof Error ? error.message : String(error)
  }, null, 2)}\n`);
  throw error;
}
