#!/usr/bin/env node
/**
 * Prepare a fresh, history-free Git repository from the public source export and split
 * source and preview assets into commits under GitHub's 2 GiB push limit.
 *
 * Usage:
 *   node scripts/source-export-push.mjs [--revision HEAD] [--out <dir>] [--max-batch-mib 1400] [--dry-run]
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareSourceExport } from './prepare-source-export.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../..');
const PREVIEW_ASSETS_REL = 'web/public/assets/memory-scene-previews';
const MAX_BATCH_MIB = 1400;
const MIB = 1024 * 1024;
const DEFAULT_MAX_BATCH_BYTES = MAX_BATCH_MIB * MIB;
const importGitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
Object.assign(importGitEnv, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1' });

function collectFiles(root, relativeDir, skip = '') {
  const entries = [];
  function visit(rel) {
    if (rel && rel.split(sep).join('/') === skip) return;
    const info = lstatSync(join(root, rel));
    if (!info.isDirectory()) {
      if (info.size > 100 * MIB) throw new Error(`Source export file exceeds 100 MiB: ${rel}`);
      entries.push({ path: rel.split(sep).join('/'), bytes: info.size });
      return;
    }
    for (const name of readdirSync(join(root, rel))) visit(join(rel, name));
  }
  visit(relativeDir);
  return entries;
}

/**
 * Group entries `{ path, bytes }` into deterministic batches.
 */
export function partitionPathsBySize(entries, maxBytes = DEFAULT_MAX_BATCH_BYTES) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Invalid asset batch size.');
  const sorted = [...entries].sort((a, b) => {
    if (a.path === b.path) return 0;
    return a.path < b.path ? -1 : 1;
  });
  const batches = [];
  let current = [];
  let currentBytes = 0;

  for (const entry of sorted) {
    if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > maxBytes) {
      throw new Error(`Source export asset exceeds the batch budget: ${entry.path}`);
    }
    if (current.length > 0 && currentBytes + entry.bytes > maxBytes) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(entry);
    currentBytes += entry.bytes;
    if (currentBytes >= maxBytes) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export function collectPreviewBuckets(exportRoot) {
  let directory = exportRoot;
  for (const name of PREVIEW_ASSETS_REL.split('/')) {
    directory = join(directory, name);
    const entry = lstatSync(directory, { throwIfNoEntry: false });
    if (!entry) return [];
    if (!entry.isDirectory()) throw new Error('Expected a preview directory.');
  }
  return collectFiles(exportRoot, PREVIEW_ASSETS_REL);
}

function addBatch(cwd, batch) {
  const input = batch.map(({ path }) => path + '\0').join('');
  execFileSync('git', ['update-index', '--add', '-z', '--stdin'],
    { cwd, env: importGitEnv, input, stdio: ['pipe', 'inherit', 'inherit'] });
}

function runGit(cwd, args) {
  return execFileSync('git', args, { cwd, env: importGitEnv, stdio: 'inherit' });
}

function commitPublicBatch(cwd, message) {
  runGit(cwd, [
    '-c', 'user.name=LinearBits Source Export',
    '-c', 'user.email=source-export@example.invalid',
    '-c', 'commit.gpgSign=false',
    '-c', 'core.hooksPath=/dev/null',
    'commit', '--quiet', '-m', message,
  ]);
}

const isMain =
  process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  let stageDir;
  try {
    const { values } = parseArgs({
      options: {
        out: { type: 'string', default: join(repoRoot, '.local/source-release/public-repo') },
        'dry-run': { type: 'boolean', default: false },
        'max-batch-mib': { type: 'string', default: String(MAX_BATCH_MIB) },
        revision: { type: 'string', default: 'HEAD' },
      },
    });
    const out = resolve(values.out);
    const dryRun = values['dry-run'];
    const maxBatchMiB = Number(values['max-batch-mib']);
    if (!Number.isInteger(maxBatchMiB) || maxBatchMiB < 1 || maxBatchMiB > MAX_BATCH_MIB) {
      throw new Error(`--max-batch-mib must be an integer between 1 and ${MAX_BATCH_MIB}.`);
    }
    if (!dryRun && existsSync(out)) throw new Error(`Target directory already exists: ${out}`);
    if (!dryRun) mkdirSync(dirname(out), { recursive: true });
    stageDir = mkdtempSync(join(dryRun ? tmpdir() : dirname(out), '.oss-export-'));
    const source = await prepareSourceExport({ revision: values.revision, directory: stageDir });

    execFileSync(process.execPath, [join(stageDir, 'scripts/check-docs.mjs'), '--source-export'], {
      cwd: stageDir,
      stdio: 'inherit',
    });
    const stagedNodeModules = join(stageDir, 'node_modules');
    const stagedScope = join(stagedNodeModules, '@linearbits');
    const stagedTools = join(stageDir, 'packages/arch-tools');
    if (realpathSync(stagedTools) !== join(realpathSync(stageDir), 'packages/arch-tools') ||
        !lstatSync(join(stagedTools, 'package.json')).isFile()) {
      throw new Error('Expected the exported arch-tools workspace.');
    }
    mkdirSync(stagedNodeModules);
    try {
      mkdirSync(stagedScope);
      symlinkSync(stagedTools, join(stagedScope, 'arch-tools'), 'dir');
      execFileSync(
        process.execPath,
        [join(stageDir, 'scripts/check-oss-proof.mjs'), '--source-export'],
        { cwd: stageDir, stdio: 'inherit' },
      );
    } finally {
      rmSync(stagedNodeModules, { recursive: true, force: true });
    }

    const maxBatchBytes = maxBatchMiB * MIB;
    const initial = partitionPathsBySize(collectFiles(stageDir, '', PREVIEW_ASSETS_REL), maxBatchBytes);
    const buckets = collectPreviewBuckets(stageDir);
    const batches = partitionPathsBySize(buckets, maxBatchBytes);

    if (dryRun) {
      console.log(`Dry run: verified source commit ${source} (${initial.length} source batch(es), ${batches.length} asset batch(es)).`);
      batches.forEach((batch, index) => {
        const mib = (batch.reduce((s, e) => s + e.bytes, 0) / MIB).toFixed(1);
        console.log(`  Batch ${index + 1}/${batches.length} (${mib} MiB): ${batch.length} paths`);
      });
    } else {
      runGit(stageDir, ['init', '--quiet', '--template=', '-b', 'main']);
      initial.forEach((batch, index) => {
        addBatch(stageDir, batch);
        commitPublicBatch(stageDir, `chore: import LinearBits source ${index + 1}/${initial.length}`);
      });

      batches.forEach((batch, index) => {
        addBatch(stageDir, batch);
        commitPublicBatch(stageDir, `chore: add memory-scene-previews batch ${index + 1}/${batches.length}`);
      });

      const pending = execFileSync('git', ['status', '--porcelain', '--ignored', '--untracked-files=all'],
        { cwd: stageDir, env: importGitEnv });
      if (pending.length) throw new Error('Source import did not preserve all exported files.');
      if (existsSync(out)) throw new Error(`Target directory already exists: ${out}`);
      renameSync(stageDir, out);
      stageDir = undefined;
      console.log(`Prepared history-free repository for ${source} at ${out}`);
      console.log('Push one commit at a time to stay under GitHub 2 GiB push limits:');
      console.log('  git remote add origin <public-repo-url>');
      console.log('  for sha in $(git rev-list --reverse main); do git push origin "${sha}:refs/heads/main" || break; done');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (stageDir) rmSync(stageDir, { recursive: true, force: true });
  }
}
