#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { GoTestAudit } from './goTestAudit.lib.mjs';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const workspaceRoots = [...new Set([workspaceRoot, realpathSync(workspaceRoot)])];

const args = process.argv.slice(2);
const separator = args.indexOf('--');
const options = separator === -1 ? args : args.slice(0, separator);
const goFlags = separator === -1 ? [] : args.slice(separator + 1);
const excludeArg = options.find((value) => value.startsWith('--exclude-pkg='))?.slice('--exclude-pkg='.length);
const excludePatterns = excludeArg ? excludeArg.split(',').map((p) => p.trim()).filter(Boolean) : [];
const includeArg = options.find((value) => value.startsWith('--include-pkgs='))?.slice('--include-pkgs='.length);
const includePkgs = includeArg ? includeArg.split(',').map((p) => p.trim()).filter(Boolean) : [];
const mode = options.find((value) => value.startsWith('--mode='))?.slice('--mode='.length);
const label = options.find((value) => value.startsWith('--label='))?.slice('--label='.length);
if ((mode !== 'hermetic' && mode !== 'integration') || !label) {
  console.error('usage: go-test-audit.mjs --mode=hermetic|integration --label=name [--include-pkgs=a,b] [--exclude-pkg=x,y] -- [go flags]');
  process.exit(2);
}

async function writeLine(stream, line) {
  if (!stream.write(`${line}\n`)) await once(stream, 'drain');
}

function reportEvent(event) {
  if (event.kind === 'failure') return writeLine(process.stderr, event.message);
  const state = event.allowed ? 'allowed' : 'unexpected';
  const reason = event.reason || 'no reason';
  return writeLine(process.stdout, `[skip:${state}] ${event.package} ${event.test} — ${reason}`);
}

async function resolvePackages(goFlags, excludePatterns, includePkgs) {
  if (includePkgs.length > 0) {
    return includePkgs.filter((pkg) => !excludePatterns.some((pat) => pkg.includes(pat)));
  }
  if (excludePatterns.length === 0) return ['./...'];
  const listArgs = ['list', ...goFlags.filter((f) => f.startsWith('-tags=') || f.startsWith('--tags=')), './...'];
  // Handle separated `-tags <val>` pairs.
  for (let i = 0; i < goFlags.length - 1; i += 1) {
    if (goFlags[i] === '-tags' || goFlags[i] === '--tags') {
      listArgs.splice(1, 0, '-tags', goFlags[i + 1]);
    }
  }
  const child = spawn('go', listArgs, { stdio: ['ignore', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const pkgs = [];
  for await (const line of lines) {
    const pkg = line.trim();
    if (!pkg) continue;
    if (excludePatterns.some((pat) => pkg.includes(pat))) continue;
    pkgs.push(pkg);
  }
  const [status] = await once(child, 'close');
  if (status !== 0) throw new Error(`go list exited with ${status}`);
  return pkgs;
}

async function runAudit() {
  const audit = new GoTestAudit(mode, { workspaceRoots });
  const pkgs = await resolvePackages(goFlags, excludePatterns, includePkgs);
  if (pkgs.length === 0) {
    await writeLine(process.stdout, `[ok] ${label}: 0 packages selected after exclusions.`);
    return 0;
  }
  await writeLine(process.stdout, `[run] ${label}: starting Go tests.`);
  const child = spawn('go', ['test', '-json', ...goFlags, ...pkgs], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exit = new Promise((resolve) => {
    child.once('error', (error) => resolve({ error }));
    child.once('close', (status, signal) => resolve({ status, signal }));
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const heartbeat = setInterval(() => {
    if (process.stdout.writableNeedDrain) return;
    const progress = audit.progress();
    const active = progress.activeSample.length ? ` (${progress.activeSample.join(', ')})` : '';
    process.stdout.write(
      `[progress] ${label}: ${progress.completedPackages} packages finished, ${progress.activePackages} active${active}; ${progress.completedTests} tests finished.\n`,
    );
  }, 15_000).unref();

  let streamError;
  try {
    for await (const line of lines) {
      let event;
      try {
        event = audit.readLine(line);
      } catch (error) {
        if (!streamError) await writeLine(process.stderr, `${label}: ${error.message}.`);
        streamError ??= error;
      }
      if (event) await reportEvent(event);
    }
  } catch (error) {
    child.kill();
    throw error;
  } finally {
    clearInterval(heartbeat);
  }

  const result = await exit;
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (audit.progress().failures === 0) {
      await writeLine(process.stderr, 'Go test failed without a JSON failure event.');
    }
    if (result.signal) await writeLine(process.stderr, `Go test terminated by ${result.signal}.`);
    return result.status ?? 1;
  }
  if (streamError) return 1;
  if (audit.progress().failures > 0) {
    await writeLine(
      process.stderr,
      `${label}: Go test exited successfully after reporting failures.`,
    );
    return 1;
  }

  const report = audit.finish();
  if (report.unexpected > 0) {
    await writeLine(
      process.stderr,
      `${label}: ${report.unexpected} undocumented skipped Go test(s).`,
    );
    return 1;
  }
  await writeLine(
    process.stdout,
    `[ok] ${label}: ${report.passed} tests passed; ${report.skipped} documented skips.`,
  );
  return 0;
}

try {
  process.exitCode = await runAudit();
} catch (error) {
  await writeLine(process.stderr, `${label}: ${error.message}.`);
  process.exitCode = 1;
}
