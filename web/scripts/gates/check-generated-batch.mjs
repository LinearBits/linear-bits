#!/usr/bin/env node
/**
 * Batched runner for `check:generated` (single source of truth:
 * `scripts/gates/generated.manifest.mjs`).
 *
 * `npm --prefix web run check:generated` spawns 44 separate `vite-node`
 * processes, each cold-booting Vite's config and transform pipeline. This
 * runner keeps every individual `check-*` npm script intact (so
 * `check-generated-wiring.mjs` stays green and devs can run any single check
 * alone) while executing all plain `vite-node` `.mts` checks inside ONE shared
 * `ViteNodeServer` + `ViteNodeRunner`, and running plain `node` / custom-env
 * checks in a bounded parallel pool.
 *
 * Usage:
 *   node scripts/gates/check-generated-batch.mjs
 *   node scripts/gates/check-generated-batch.mjs --content-synced
 *   node scripts/gates/check-generated-batch.mjs --only=problem-briefs,content-sql
 *   node scripts/gates/check-generated-batch.mjs --skip=api-types,judge-artifacts
 *   node scripts/gates/check-generated-batch.mjs --list
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED_ARTIFACTS } from './generated.manifest.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = resolve(HERE, '../..');
const require = createRequire(import.meta.url);

class ExitSentinel {
  constructor(code) {
    this.code = code ?? 0;
  }
}

export function isPlainViteNodeEntry(artifact) {
  const runner = artifact.runner ?? (artifact.entry.endsWith('.mts') ? 'vite-node' : 'node');
  if (runner !== 'vite-node') return false;
  if (artifact.runnerArgs?.length) return false;
  if (artifact.env && Object.keys(artifact.env).length > 0) return false;
  if (artifact.prelude) return false;
  return true;
}

export function selectArtifacts(artifacts = GENERATED_ARTIFACTS, { only = [], skip = [] } = {}) {
  const gated = artifacts.filter((artifact) => artifact.gated);
  const onlySet = only.length ? new Set(only) : null;
  const skipSet = new Set(skip);
  const selected = gated.filter((artifact) => {
    if (onlySet && !onlySet.has(artifact.id) && !onlySet.has(artifact.checkScript)) return false;
    if (skipSet.has(artifact.id) || skipSet.has(artifact.checkScript)) return false;
    return true;
  });
  if (onlySet) {
    const matched = new Set(selected.flatMap((a) => [a.id, a.checkScript]));
    const unknown = [...onlySet].filter((name) => !matched.has(name));
    if (unknown.length) {
      throw new Error(`Unknown gated artifact(s): ${unknown.join(', ')}`);
    }
  }
  return selected;
}

export function parseBatchArgs(argv) {
  const listFlag = (prefix) =>
    argv
      .filter((arg) => arg.startsWith(prefix))
      .flatMap((arg) => arg.slice(prefix.length).split(','))
      .map((s) => s.trim())
      .filter(Boolean);
  const concArg = argv.find((arg) => arg.startsWith('--concurrency='));
  const concurrency = concArg ? Number.parseInt(concArg.slice('--concurrency='.length), 10) : 4;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error(`Invalid --concurrency value: ${concArg}`);
  }
  return {
    only: listFlag('--only='),
    skip: listFlag('--skip='),
    contentSynced: argv.includes('--content-synced'),
    list: argv.includes('--list'),
    concurrency,
  };
}

function resolveBin(pkgName, binName) {
  const pkgPath = require.resolve(`${pkgName}/package.json`, { paths: [LEARN_ROOT] });
  const pkg = require(pkgPath);
  const rel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[binName];
  if (!rel) throw new Error(`Cannot locate bin "${binName}" in ${pkgName}`);
  return resolve(dirname(pkgPath), rel);
}

function runSubprocess(artifact, { contentSynced }) {
  return new Promise((done) => {
    const started = Date.now();
    const runner = artifact.runner ?? (artifact.entry.endsWith('.mts') ? 'vite-node' : 'node');
    const separator = artifact.argSeparator ?? (runner === 'vite-node' ? '--' : '');
    const execPath =
      runner === 'node' ? process.execPath : runner === 'vite-node' ? process.execPath : runner;
    const args =
      runner === 'vite-node'
        ? [
            resolveBin('vite-node', 'vite-node'),
            ...(artifact.runnerArgs ?? []),
            artifact.entry,
            ...(separator ? [separator] : []),
            ...(artifact.extraArgs ?? []),
            '--check',
          ]
        : [
            ...(artifact.runnerArgs ?? []),
            artifact.entry,
            ...(separator ? [separator] : []),
            ...(artifact.extraArgs ?? []),
            '--check',
          ];

    const runMain = () => {
      let output = '';
      const child = spawn(execPath, args, {
        cwd: LEARN_ROOT,
        env: { ...process.env, ...artifact.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', (chunk) => {
        output += chunk;
      });
      child.stderr.on('data', (chunk) => {
        output += chunk;
      });
      child.on('error', (error) => {
        done({
          id: artifact.id,
          ok: false,
          ms: Date.now() - started,
          output: error.message,
          mode: 'subprocess',
        });
      });
      child.on('close', (status) => {
        done({
          id: artifact.id,
          ok: status === 0,
          ms: Date.now() - started,
          output: output.trim(),
          mode: 'subprocess',
        });
      });
    };

    if (artifact.prelude && !contentSynced) {
      const preludeChild = spawn(artifact.prelude, {
        cwd: LEARN_ROOT,
        shell: true,
        env: { ...process.env, ...artifact.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let preludeOut = '';
      preludeChild.stdout.on('data', (c) => (preludeOut += c));
      preludeChild.stderr.on('data', (c) => (preludeOut += c));
      preludeChild.on('close', (status) => {
        if (status !== 0) {
          done({
            id: artifact.id,
            ok: false,
            ms: Date.now() - started,
            output: `prelude failed (${artifact.prelude}):\n${preludeOut.trim()}`,
            mode: 'subprocess',
          });
          return;
        }
        runMain();
      });
      return;
    }

    runMain();
  });
}

async function runPool(items, concurrency, fn) {
  const results = [];
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await fn(items[idx]);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function runSharedViteNodeBatch(artifacts) {
  if (artifacts.length === 0) return [];
  const { createServer } = await import('vite');
  const { ViteNodeServer } = await import('vite-node/server');
  const { ViteNodeRunner } = await import('vite-node/client');

  const bootStarted = Date.now();
  const server = await createServer({
    root: LEARN_ROOT,
    configFile: join(LEARN_ROOT, 'vite.config.ts'),
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });
  await server.pluginContainer.buildStart({});
  const nodeServer = new ViteNodeServer(server);
  const runner = new ViteNodeRunner({
    root: server.config.root,
    base: server.config.base,
    fetchModule(id) {
      return nodeServer.fetchModule(id);
    },
    resolveId(id, importer) {
      return nodeServer.resolveId(id, importer);
    },
  });
  const bootMs = Date.now() - bootStarted;
  console.log(`→ Booted shared vite-node server for ${artifacts.length} checks (${bootMs}ms)`);

  const origExit = process.exit;
  const origArgv = process.argv;
  const origCwd = process.cwd();
  const origStdoutWrite = process.stdout.write.bind(process.stdout);
  const origStderrWrite = process.stderr.write.bind(process.stderr);

  const results = [];
  try {
    for (const artifact of artifacts) {
      const started = Date.now();
      const absEntry = resolve(LEARN_ROOT, artifact.entry);
      let captured = '';
      process.stdout.write = (chunk) => {
        captured += String(chunk);
        return true;
      };
      process.stderr.write = (chunk) => {
        captured += String(chunk);
        return true;
      };
      process.argv = [process.execPath, absEntry, ...(artifact.extraArgs ?? []), '--check'];
      process.exitCode = 0;
      let exitCode = 0;
      process.exit = (code) => {
        throw new ExitSentinel(code);
      };

      try {
        process.chdir(LEARN_ROOT);
        // Always re-execute the generator entrypoint while reusing cached shared imports.
        runner.moduleCache.deleteByModuleId(absEntry);
        runner.moduleCache.delete(absEntry);
        await runner.executeFile(absEntry);
        exitCode = Number(process.exitCode ?? 0);
      } catch (err) {
        if (err instanceof ExitSentinel) {
          exitCode = err.code;
        } else {
          exitCode = 1;
          captured += `\n${err?.stack ?? err}`;
        }
      } finally {
        process.stdout.write = origStdoutWrite;
        process.stderr.write = origStderrWrite;
        process.exit = origExit;
        process.argv = origArgv;
        process.exitCode = 0;
        if (process.cwd() !== origCwd) process.chdir(origCwd);
      }

      results.push({
        id: artifact.id,
        ok: exitCode === 0,
        ms: Date.now() - started,
        output: captured.trim(),
        mode: 'shared-vite-node',
      });
    }
  } finally {
    process.stdout.write = origStdoutWrite;
    process.stderr.write = origStderrWrite;
    process.exit = origExit;
    process.argv = origArgv;
    process.exitCode = 0;
    await server.close();
  }
  return results;
}

async function main() {
  const opts = parseBatchArgs(process.argv.slice(2));
  const selected = selectArtifacts(GENERATED_ARTIFACTS, opts);
  const shared = selected.filter(isPlainViteNodeEntry);
  const isolated = selected.filter((artifact) => !isPlainViteNodeEntry(artifact));

  if (opts.list) {
    console.log(`shared-vite-node (${shared.length}): ${shared.map((a) => a.id).join(', ')}`);
    console.log(`subprocess (${isolated.length}): ${isolated.map((a) => a.id).join(', ')}`);
    return;
  }

  const totalStarted = Date.now();
  const [sharedResults, isolatedResults] = await Promise.all([
    runSharedViteNodeBatch(shared),
    runPool(isolated, opts.concurrency, (artifact) => runSubprocess(artifact, opts)),
  ]);

  const all = [...sharedResults, ...isolatedResults];
  const failed = all.filter((r) => !r.ok);
  for (const r of all) {
    const tag = r.ok ? '✓' : '✗';
    console.log(`${tag} ${r.id} [${r.mode}] (${r.ms}ms)`);
    if (!r.ok && r.output) {
      for (const line of r.output.split('\n')) console.error(`    ${line}`);
    }
  }
  const totalSec = ((Date.now() - totalStarted) / 1000).toFixed(1);
  if (failed.length > 0) {
    console.error(
      `✗ check:generated:batch failed in ${failed.length}/${all.length} checks (${totalSec}s): ${failed.map((f) => f.id).join(', ')}`,
    );
    process.exit(1);
  }
  console.log(`✓ check:generated:batch: ${all.length}/${all.length} clean (${totalSec}s)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
