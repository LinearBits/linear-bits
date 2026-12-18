#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  catalogProofBase,
  catalogR2Object,
  requireCloudflareAccount,
} from '../lib/remote-proof.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const manifestPath = path.join(
  repoRoot,
  'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json',
);
const defaultPlanPath = path.join(repoRoot, 'scripts/assets/problem-room-cleanup-2026-08-20.json');

export function validateStaleObjectCleanup(plan, manifest) {
  const keys = plan?.staleObjectKeys;
  if (plan?.schemaVersion !== 1 || !Array.isArray(keys) || keys.length === 0) {
    throw new Error('Cleanup plan must contain at least one stale object key.');
  }
  if (
    !Array.isArray(plan.removedLogicalPaths) ||
    !Array.isArray(plan.removedObjects) ||
    (plan.replacedObjects !== undefined && !Array.isArray(plan.replacedObjects)) ||
    plan.counts?.staleUnreferencedObjectKeys !== keys.length
  ) {
    throw new Error('Cleanup plan removal evidence is incomplete.');
  }
  if (new Set(keys).size !== keys.length) {
    throw new Error('Cleanup plan contains duplicate object keys.');
  }
  const retainedKeys = new Set(
    Object.values(manifest?.assets || {})
      .map((entry) => entry?.key)
      .filter(Boolean),
  );
  const removedPaths = new Set(plan.removedLogicalPaths);
  const evidencedStaleKeys = new Set(
    plan.removedObjects
      .filter((entry) => removedPaths.has(entry?.logicalPath) && !retainedKeys.has(entry?.key))
      .map((entry) => entry.key),
  );
  for (const entry of plan.replacedObjects ?? []) {
    if (
      typeof entry?.logicalPath === 'string' &&
      typeof entry?.oldKey === 'string' &&
      typeof entry?.newKey === 'string' &&
      manifest.assets?.[entry.logicalPath]?.key === entry.newKey &&
      entry.oldKey !== entry.newKey &&
      !retainedKeys.has(entry.oldKey)
    ) {
      evidencedStaleKeys.add(entry.oldKey);
    }
  }
  for (const key of keys) {
    if (
      typeof key !== 'string' ||
      !/^memory-scenes\/problems\/[a-z0-9/_-]+(?:\.[a-z0-9-]+)*\.[a-f0-9]{12}\.webp$/.test(key)
    ) {
      throw new Error(`Refusing unexpected stale object key: ${String(key)}`);
    }
    if (retainedKeys.has(key)) {
      throw new Error(`Refusing to delete retained catalog object: ${key}`);
    }
    if (!evidencedStaleKeys.has(key)) {
      throw new Error(`Refusing object without removed or replaced-room evidence: ${key}`);
    }
  }
  if (evidencedStaleKeys.size !== keys.length) {
    throw new Error('Cleanup plan stale-key evidence does not match its deletion set.');
  }
  return { keys, retainedKeys };
}

export function wranglerDeleteArgs(key, env = process.env) {
  return [
    '--yes',
    'wrangler@4',
    'r2',
    'object',
    'delete',
    catalogR2Object(key, env),
    '--remote',
    '-y',
  ];
}

function mapPool(values, concurrency, visit) {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, values.length) }, async () => {
    while (next < values.length) {
      const index = next++;
      await visit(values[index], index);
    }
  });
  return Promise.all(runners);
}

function deleteObject(key, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', wranglerDeleteArgs(key), {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => {
      if (status === 0) resolve();
      else reject(new Error(`R2 delete failed for ${key}: ${output.trim() || `exit ${status}`}`));
    });
  });
}

export function deletedCheckBase(env = process.env) {
  return catalogProofBase(env);
}

export async function verifyDeleted(keys, { baseUrl = deletedCheckBase(), fetcher = fetch } = {}) {
  const stamp = Date.now();
  const failures = [];
  await mapPool(keys, 24, async (key) => {
    // HEAD reads R2 metadata directly; a GET could be answered from the
    // Worker's edge cache for an object that no longer exists.
    const response = await fetcher(`${baseUrl}/catalog/${key}?deleted-check=${stamp}`, {
      method: 'HEAD',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (response.status !== 404) failures.push({ key, status: response.status });
  });
  if (failures.length) {
    throw new Error(`Deleted-object verification failed: ${JSON.stringify(failures.slice(0, 10))}`);
  }
}

async function main(argv = process.argv.slice(2)) {
  const apply = argv.includes('--apply');
  const verifyRemote = argv.includes('--verify-remote');
  const planArg = argv.find((arg) => arg.startsWith('--plan='));
  const releaseArg = argv.find((arg) => arg.startsWith('--release-tag='));
  const releaseTag = releaseArg?.slice('--release-tag='.length).trim();
  const planPath = planArg ? path.resolve(planArg.slice('--plan='.length)) : defaultPlanPath;
  if (!existsSync(planPath)) throw new Error(`Cleanup plan is missing: ${planPath}`);
  if (apply && !releaseTag) {
    throw new Error('--apply requires --release-tag=<deployed-tag>.');
  }
  if (apply) requireCloudflareAccount();

  // Resolved before anything is deleted: a bad proof origin must not be
  // discovered after the objects are already gone.
  const proofBase = verifyRemote ? deletedCheckBase() : null;

  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const { keys } = validateStaleObjectCleanup(plan, manifest);
  console.log(`Validated ${keys.length} unreferenced problem-room objects.`);
  if (!apply) {
    console.log('Dry run only; pass --apply after the reviewed manifest release is live.');
    return;
  }

  const wranglerCwd = process.env.ASSETS_CDN_DIR
    ? path.resolve(process.env.ASSETS_CDN_DIR)
    : path.join(repoRoot, 'linear-services/workers/assets-cdn');
  // NaN or 0 would start no workers and report a successful run that deleted nothing.
  const concurrency = Math.max(
    1,
    Math.floor(Number(process.env.ASSETS_DELETE_CONCURRENCY || 8)) || 8,
  );
  let deleted = 0;
  await mapPool(keys, concurrency, async (key) => {
    await deleteObject(key, wranglerCwd);
    deleted += 1;
    if (deleted % 25 === 0 || deleted === keys.length) {
      console.log(`Deleted ${deleted}/${keys.length}`);
    }
  });
  if (verifyRemote) await verifyDeleted(keys, { baseUrl: proofBase });
  console.log(
    `Removed ${deleted} R2 objects for deployed release ${releaseTag}${verifyRemote ? ' and verified CDN 404 responses' : ''}.`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
