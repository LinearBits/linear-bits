import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const collectionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeDir = path.resolve(
  process.env.REGRESSION_RUNTIME_DIR?.trim() || path.join(collectionRoot, '.runtime'),
);
const [outputArg, roundsArg, runId] = process.argv.slice(2);
const expectedRounds = Number(roundsArg);
if (!outputArg || !Number.isInteger(expectedRounds) || expectedRounds < 1 || !runId) {
  throw new Error('usage: node write-run-manifest.mjs OUTPUT_JSON EXPECTED_ROUNDS RUN_ID');
}

function bruFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', 'reports', '.runtime'].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...bruFiles(absolute));
    else if (entry.isFile() && entry.name.endsWith('.bru')) files.push(absolute);
  }
  return files;
}

function selectedFiles(directory, predicate) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...selectedFiles(absolute, predicate));
    else if (entry.isFile() && predicate(absolute)) files.push(absolute);
  }
  return files;
}

function digestFiles(files, root) {
  const digest = crypto.createHash('sha256');
  for (const file of [...files].sort()) {
    digest.update(path.relative(root, file)).update('\0').update(fs.readFileSync(file)).update('\0');
  }
  return digest.digest('hex');
}

function digestFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const files = bruFiles(collectionRoot).sort();
const hash = crypto.createHash('sha256');
let expectedRequests = 0;
let expectedTests = 0;
for (const file of files) {
  const relative = path.relative(collectionRoot, file);
  const content = fs.readFileSync(file, 'utf8');
  hash.update(relative).update('\0').update(content).update('\0');
  if (/\btype:\s*http\b/.test(content)) expectedRequests++;
  expectedTests += (content.match(/\btest\s*\(/g) ?? []).length;
}

const routeMapBytes = fs.readFileSync(path.join(collectionRoot, '90-contract-surface', 'route-map.json'));
const routeMap = JSON.parse(routeMapBytes);
const serviceRoot = path.resolve(collectionRoot, '..');
const gitSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: serviceRoot, encoding: 'utf8' }).trim();
const gitDirty = execFileSync('git', ['status', '--porcelain'], { cwd: serviceRoot, encoding: 'utf8' }).trim() !== '';
const brunoVersion = execFileSync(path.join(collectionRoot, 'node_modules', '.bin', 'bru'), ['--version'], { encoding: 'utf8' }).trim().split('\n').at(-1);
const harnessFiles = [
  path.join(collectionRoot, 'package.json'),
  path.join(collectionRoot, 'package-lock.json'),
  ...selectedFiles(path.join(collectionRoot, 'scripts'), (file) => /\.(?:mjs|sh|sql)$/.test(file)),
  ...selectedFiles(path.join(collectionRoot, 'stress'), (file) => file.endsWith('.mjs')),
  ...selectedFiles(path.join(collectionRoot, 'tools'), (file) => file.endsWith('.go'))
];
const serverBinary = path.join(runtimeDir, 'gameserver');
const routeCheckerBinary = path.join(runtimeDir, 'route-mount-check');
if (!fs.existsSync(serverBinary) || !fs.existsSync(routeCheckerBinary)) throw new Error('runner binaries must exist before the manifest is written');
const manifest = {
  schemaVersion: 2,
  runId,
  createdAt: new Date().toISOString(),
  expectedRounds,
  expectedRequests,
  expectedTests,
  routeCount: routeMap.routeCount,
  statefulRequests: expectedRequests - routeMap.routeCount,
  collectionFiles: files.length,
  collectionSha256: hash.digest('hex'),
  routeMapSha256: crypto.createHash('sha256').update(routeMapBytes).digest('hex'),
  harnessFiles: harnessFiles.length,
  harnessSha256: digestFiles(harnessFiles, collectionRoot),
  serverBinarySha256: digestFile(serverBinary),
  routeCheckerBinarySha256: digestFile(routeCheckerBinary),
  gitSha,
  gitDirty,
  nodeVersion: process.version,
  brunoVersion,
  goVersion: execFileSync('go', ['version'], { encoding: 'utf8' }).trim()
};
fs.writeFileSync(path.resolve(outputArg), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
console.log(`Wrote run manifest for ${expectedRounds} rounds, ${expectedRequests} requests, and ${expectedTests} tests per round.`);
