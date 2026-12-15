import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const collectionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeDir = path.resolve(
  process.env.REGRESSION_RUNTIME_DIR?.trim() || path.join(collectionRoot, '.runtime'),
);
const reportDir = path.resolve(collectionRoot, process.argv[2] ?? 'reports/regression/latest');
const outputPath = path.resolve(collectionRoot, process.argv[3] ?? path.join(reportDir, 'summary.md'));
const manifestPath = path.join(reportDir, 'run-manifest.json');
if (!fs.existsSync(manifestPath)) throw new Error(`missing immutable run manifest: ${manifestPath}`);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const routeMapPath = path.join(collectionRoot, '90-contract-surface', 'route-map.json');
const routeMapBytes = fs.readFileSync(routeMapPath);
const routeMap = JSON.parse(routeMapBytes);

function filesBelow(directory, predicate, skipped = new Set()) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (skipped.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...filesBelow(absolute, predicate, skipped));
    else if (entry.isFile() && predicate(absolute)) files.push(absolute);
  }
  return files;
}

function digestFiles(files, root) {
  const digest = crypto.createHash('sha256');
  for (const file of [...files].sort()) digest.update(path.relative(root, file)).update('\0').update(fs.readFileSync(file)).update('\0');
  return digest.digest('hex');
}

function digestFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const currentCollectionFiles = filesBelow(collectionRoot, (file) => file.endsWith('.bru'), new Set(['node_modules', 'reports', '.runtime']));
const currentHarnessFiles = [
  path.join(collectionRoot, 'package.json'),
  path.join(collectionRoot, 'package-lock.json'),
  ...filesBelow(path.join(collectionRoot, 'scripts'), (file) => /\.(?:mjs|sh|sql)$/.test(file)),
  ...filesBelow(path.join(collectionRoot, 'stress'), (file) => file.endsWith('.mjs')),
  ...filesBelow(path.join(collectionRoot, 'tools'), (file) => file.endsWith('.go'))
];
if (manifest.schemaVersion !== 2) throw new Error('unsupported run manifest schema');
if (currentCollectionFiles.length !== manifest.collectionFiles || digestFiles(currentCollectionFiles, collectionRoot) !== manifest.collectionSha256) throw new Error('Bruno collection changed after this run started');
if (currentHarnessFiles.length !== manifest.harnessFiles || digestFiles(currentHarnessFiles, collectionRoot) !== manifest.harnessSha256) throw new Error('regression harness changed after this run started');
if (digestFile(routeMapPath) !== manifest.routeMapSha256) throw new Error('route map changed after this run started');
if (digestFile(path.join(runtimeDir, 'gameserver')) !== manifest.serverBinarySha256) throw new Error('tested server binary changed after this run started');
if (digestFile(path.join(runtimeDir, 'route-mount-check')) !== manifest.routeCheckerBinarySha256) throw new Error('route checker binary changed after this run started');

const reportFiles = fs.readdirSync(reportDir)
  .filter((name) => /^round-\d+\.json$/.test(name))
  .sort((left, right) => Number(left.match(/\d+/)[0]) - Number(right.match(/\d+/)[0]));
const expectedNames = Array.from({ length: manifest.expectedRounds }, (_, index) => `round-${index + 1}.json`);
if (JSON.stringify(reportFiles) !== JSON.stringify(expectedNames)) {
  throw new Error(`expected exactly ${expectedNames.join(', ')}, found ${reportFiles.join(', ') || 'none'}`);
}
if (manifest.routeCount !== routeMap.routeCount) throw new Error('route count changed after this run started');

const rounds = reportFiles.map((name) => {
  const round = Number(name.match(/\d+/)[0]);
  const payload = JSON.parse(fs.readFileSync(path.join(reportDir, name), 'utf8'));
  const summary = (Array.isArray(payload) ? payload[0] : payload).summary;
  if (!summary) throw new Error(`${name} does not contain a Bruno summary`);
  const requiredFiles = [`round-${round}.xml`, `round-${round}-server.log`, `round-${round}-routes.json`, `round-${round}-redaction.json`];
  for (const requiredFile of requiredFiles) {
    if (!fs.existsSync(path.join(reportDir, requiredFile))) throw new Error(`missing evidence file ${requiredFile}`);
  }
  if (summary.totalRequests !== manifest.expectedRequests || summary.totalTests !== manifest.expectedTests) {
    throw new Error(`${name} totals drifted: ${summary.totalRequests} requests/${summary.totalTests} tests, expected ${manifest.expectedRequests}/${manifest.expectedTests}`);
  }
  const routeComposition = JSON.parse(fs.readFileSync(path.join(reportDir, `round-${round}-routes.json`), 'utf8'));
  const redaction = JSON.parse(fs.readFileSync(path.join(reportDir, `round-${round}-redaction.json`), 'utf8'));
  const expectedRedactedFiles = [name, `round-${round}.xml`, `round-${round}-server.log`, `round-${round}-routes.json`].sort();
  const redactedFiles = redaction.files.map((item) => item.file).sort();
  if (JSON.stringify(redactedFiles) !== JSON.stringify(expectedRedactedFiles)) throw new Error(`round ${round} redaction manifest is incomplete`);
  if (redaction.remainingPrivateFields !== 0 || redaction.sensitiveValuesRedacted < 1 || redaction.localIdentifiersNormalized < 1) throw new Error(`round ${round} evidence privacy gate failed`);
  for (const item of redaction.files) {
    if (digestFile(path.join(reportDir, item.file)) !== item.sha256) throw new Error(`${item.file} changed after evidence sanitization`);
  }
  const serverLog = fs.readFileSync(path.join(reportDir, `round-${round}-server.log`), 'utf8');
  const criticalMarkers = (serverLog.match(/\bpanic\b|"level":"FATAL"/gi) ?? []).length;
  const passed = summary.failedRequests === 0
    && summary.errorRequests === 0
    && summary.failedTests === 0
    && summary.skippedRequests === 0
    && summary.skippedByBail === 0
    && criticalMarkers === 0
    && routeComposition.compositionValid === true
    && routeComposition.activeRoutes + routeComposition.transportRoutes === manifest.routeCount;
  return { round, summary, criticalMarkers, routeComposition, redaction, passed };
});

const smtpPath = path.join(reportDir, 'smtp-summary.json');
if (!fs.existsSync(smtpPath)) throw new Error('missing local SMTP sink summary');
const smtp = JSON.parse(fs.readFileSync(smtpPath, 'utf8'));
if (smtp.messages < 1) throw new Error('local SMTP sink captured no messages; mail path was not exercised');

const total = (key) => rounds.reduce((sum, round) => sum + round.summary[key], 0);
const label = manifest.expectedRounds === 5 ? 'Five-round review' : `${manifest.expectedRounds}-round review`;
const tableRows = rounds.map(({ round, summary, criticalMarkers, routeComposition, redaction, passed }) =>
  `| ${round} | ${summary.passedRequests}/${summary.totalRequests} | ${summary.passedTests}/${summary.totalTests} | ${summary.failedRequests + summary.errorRequests} | ${summary.failedTests} | ${summary.skippedRequests + summary.skippedByBail} | ${routeComposition.activeRoutes}/${routeComposition.checkedRoutes} | ${redaction.sensitiveValuesRedacted} | ${criticalMarkers} | ${passed ? 'PASS' : 'FAIL'} |`,
);

const markdown = `# Linear Pad Bruno regression report — ${manifest.runId}

## Immutable run contract

- Git: ${manifest.gitSha}${manifest.gitDirty ? ' (dirty)' : ''}
- Collection: ${manifest.collectionFiles} Bruno files, SHA-256 \`${manifest.collectionSha256}\`
- Route manifest: ${manifest.routeCount} calls, SHA-256 \`${manifest.routeMapSha256}\`
- Harness: ${manifest.harnessFiles} files, SHA-256 \`${manifest.harnessSha256}\`
- Binaries: server \`${manifest.serverBinarySha256}\`; route checker \`${manifest.routeCheckerBinarySha256}\`
- Tools: Node ${manifest.nodeVersion}; Bruno ${manifest.brunoVersion}; ${manifest.goVersion}
- Per round: ${manifest.expectedRequests} requests (${manifest.statefulRequests} stateful dynamic workflows plus ${manifest.routeCount} source-derived route contracts) and ${manifest.expectedTests} tests.
- Isolation: a uniquely marked local PostgreSQL database, loopback-only API, and local SMTP sink for each run; external OAuth, Stripe, Jobs, PadML, storage, and voice integrations remain disabled.

## ${label}

| Round | Requests | Tests | Failed requests | Failed tests | Skipped | Runtime routes | Redacted capabilities | Critical markers | Result |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
${tableRows.join('\n')}

Aggregate: ${total('passedRequests')}/${total('totalRequests')} requests and ${total('passedTests')}/${total('totalTests')} tests passed across ${rounds.length} independent rounds; ${smtp.messages} local-only email message(s) were captured.

## Review gates

1. The core registry and transport inventory matched ${manifest.routeCount}/${manifest.routeCount} generated Bruno probes.
2. Runtime composition verified every service route in every round; transport routes were exercised over the live loopback server.
3. Plain ServeMux 404 fallthrough, method mismatch, throttling, 5xx responses, failed tests, skips, panic/fatal logs, stale evidence, and report total drift are hard failures.
4. Stateful flows generate unique identities and resource IDs, validate positive CRUD and trust boundaries, and clean up run-owned mutable records before the marked database is dropped.
5. JSON/JUnit reporters omit bodies and headers; capability-bearing URLs, absolute workspace paths, and host identifiers are atomically sanitized and hash-verified before aggregation.
6. Third-party routes are validated through local failure contracts or explicit local stubs; this report does not claim live third-party delivery.

## Reproduce

\`\`\`bash
cd regression
npm ci
npm run check:coverage
npm run test:local
\`\`\`
`;

fs.writeFileSync(outputPath, markdown);
console.log(`Wrote ${outputPath}`);
if (!rounds.every((round) => round.passed)) process.exitCode = 1;
