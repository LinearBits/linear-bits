#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { findSecretLeaks } from './assertNoSecretLeaks.lib.mjs';

const args = process.argv.slice(2);
const separator = args.indexOf('--');
const secretsIndex = args.indexOf('--secrets-file');
const excludesIndex = args.indexOf('--exclude-list');
if (separator < 0 || secretsIndex < 0 || excludesIndex < 0) {
  throw new Error(
    'usage: assert-no-secret-leaks.mjs --secrets-file <path> --exclude-list <path> -- <targets...>',
  );
}
const secretsFile = args[secretsIndex + 1];
const excludesFile = args[excludesIndex + 1];
if (!secretsFile || !excludesFile) throw new Error('secret and exclusion files are required');
const secrets = (await readFile(secretsFile, 'utf8')).split(/\r?\n/).filter(Boolean);
const excluded = (await readFile(excludesFile, 'utf8')).split(/\r?\n/).filter(Boolean);
const report = await findSecretLeaks({ secrets, excluded, targets: args.slice(separator + 1) });
if (report.leaks.length) {
  throw new Error(
    `secret sentinel detected in ${report.leaks.length} file(s): ${report.leaks.join(', ')}`,
  );
}
console.log(`[ok] secret leak scan: ${report.filesScanned} files`);
