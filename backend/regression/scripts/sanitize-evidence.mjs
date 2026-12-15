import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const redacted = '__REDACTED__';
const sensitivePathPattern = () => /(\/api\/(?:interviews\/token|calendly\/(?:book|manage)|credentials\/public|rooms)\/)(?!__REDACTED__(?:[/?#"'\\\s]|$))([^/?#"'\\\s]+)/gi;
const sensitiveQueryPattern = () => /([?&](?:token|state|code|room|pid|guestToken|manageToken|nonce|signature|challenge_id)=)(?!__REDACTED__(?:[&#"'\\\s]|$))([^&#"'\\\s]+)/gi;
const hostnamePatterns = () => [
  /hostname="(?!local-regression")[^"]*"/g,
  /hostname=\\"(?!local-regression)[^\\"]*\\"/g
];

function replaceCount(text, pattern, replacement) {
  let count = 0;
  return {
    text: text.replace(pattern, (...args) => {
      count++;
      return typeof replacement === 'function' ? replacement(...args) : replacement;
    }),
    count
  };
}

export function inspectEvidence(text, workspaceRoot = '') {
  const sensitiveValues = [...text.matchAll(sensitivePathPattern()), ...text.matchAll(sensitiveQueryPattern())].length;
  const absolutePaths = workspaceRoot ? text.split(workspaceRoot).length - 1 : 0;
  const hostnames = hostnamePatterns().reduce((sum, pattern) => sum + (text.match(pattern) ?? []).length, 0);
  return { sensitiveValues, absolutePaths, hostnames, passed: sensitiveValues === 0 && absolutePaths === 0 && hostnames === 0 };
}

export function sanitizeEvidence(text, workspaceRoot = '') {
  let value = text;
  const paths = replaceCount(value, sensitivePathPattern(), (_match, prefix) => `${prefix}${redacted}`);
  value = paths.text;
  const queries = replaceCount(value, sensitiveQueryPattern(), (_match, prefix) => `${prefix}${redacted}`);
  value = queries.text;
  let absolutePaths = 0;
  if (workspaceRoot) {
    absolutePaths = value.split(workspaceRoot).length - 1;
    value = value.replaceAll(workspaceRoot, '<regression>');
  }
  let hostnames = 0;
  for (const pattern of hostnamePatterns()) {
    const normalized = replaceCount(value, pattern, (match) => match.includes('\\"') ? 'hostname=\\"local-regression\\"' : 'hostname="local-regression"');
    value = normalized.text;
    hostnames += normalized.count;
  }
  return {
    text: value,
    sensitiveValuesRedacted: paths.count + queries.count,
    localIdentifiersNormalized: absolutePaths + hostnames
  };
}

function evidenceFiles(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  if (!stat.isDirectory()) return [];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) => evidenceFiles(path.join(target, entry.name)));
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sanitizeFile(file, workspaceRoot) {
  const original = fs.readFileSync(file, 'utf8');
  const result = sanitizeEvidence(original, workspaceRoot);
  const inspection = inspectEvidence(result.text, workspaceRoot);
  if (!inspection.passed) throw new Error(`${path.basename(file)} still contains private evidence fields`);
  const temporary = `${file}.${process.pid}.redacting`;
  try {
    fs.writeFileSync(temporary, result.text, { mode: fs.statSync(file).mode & 0o777 });
    fs.renameSync(temporary, file);
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary);
  }
  return {
    file: path.basename(file),
    sensitiveValuesRedacted: result.sensitiveValuesRedacted,
    localIdentifiersNormalized: result.localIdentifiersNormalized,
    sha256: sha256(result.text)
  };
}

function parseArguments(args) {
  const parsed = { check: false, root: '', summary: '', targets: [] };
  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === '--check') parsed.check = true;
    else if (value === '--root') parsed.root = path.resolve(args[++index] ?? '');
    else if (value === '--summary') parsed.summary = path.resolve(args[++index] ?? '');
    else parsed.targets.push(path.resolve(value));
  }
  if (!parsed.root || parsed.targets.length === 0 || (!parsed.check && !parsed.summary)) {
    throw new Error('usage: sanitize-evidence.mjs [--check] --root ROOT [--summary SUMMARY_JSON] FILE_OR_DIRECTORY...');
  }
  return parsed;
}

function main() {
  const args = parseArguments(process.argv.slice(2));
  const files = [...new Set(args.targets.flatMap(evidenceFiles))].filter((file) => path.resolve(file) !== args.summary).sort();
  if (files.length === 0) throw new Error('no evidence files found');
  if (args.check) {
    const failed = files.map((file) => ({ file, ...inspectEvidence(fs.readFileSync(file, 'utf8'), args.root) })).filter((item) => !item.passed);
    if (failed.length > 0) {
      for (const item of failed) console.error(`${path.basename(item.file)} contains ${item.sensitiveValues} raw capability value(s), ${item.absolutePaths} absolute path(s), and ${item.hostnames} host identifier(s)`);
      process.exitCode = 1;
    }
    return;
  }
  const results = files.map((file) => sanitizeFile(file, args.root));
  const summary = {
    schemaVersion: 1,
    sanitizedAt: new Date().toISOString(),
    files: results,
    sensitiveValuesRedacted: results.reduce((sum, item) => sum + item.sensitiveValuesRedacted, 0),
    localIdentifiersNormalized: results.reduce((sum, item) => sum + item.localIdentifiersNormalized, 0),
    remainingPrivateFields: 0
  };
  fs.writeFileSync(args.summary, `${JSON.stringify(summary, null, 2)}\n`, { mode: 0o600 });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
