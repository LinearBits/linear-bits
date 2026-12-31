#!/usr/bin/env node
/**
 * Runs the gates in manifest.mjs, in manifest order, stopping at the first
 * failure. Dependency-free on purpose: it has to work before `npm ci`.
 */

import { spawn as spawnChild } from 'node:child_process';
import { existsSync, realpathSync, writeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GATES, TIERS } from './manifest.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const GATE_FIELDS = new Set(['id', 'tier', 'command', 'cwd', 'env']);
const GATE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const USAGE = `usage: node scripts/gates/run.mjs [--list] [--tier <tier>] [--from <id>] [--only <id,...>] [--jobs <n>]

  --list          print the selected gates instead of running them
  --tier <tier>   select that tier and every cheaper tier (${TIERS.join(', ')})
  --from <id>     start at this gate, in manifest order (resume after a failure)
  --only <id,...> run only these gates, still in manifest order
  --jobs <n>      run up to n independent gates concurrently (default: 1)

With no selection flags every gate in the manifest runs.`;

/** Every problem in the manifest, as text; empty means it is well formed. */
export function validateManifest(gates, tiers, { root = null } = {}) {
  const problems = [];
  const seen = new Set();
  for (const [index, gate] of gates.entries()) {
    const label = typeof gate?.id === 'string' ? gate.id : `gate #${index + 1}`;
    if (gate === null || typeof gate !== 'object') {
      problems.push(`${label}: not a record`);
      continue;
    }
    for (const field of Object.keys(gate)) {
      if (!GATE_FIELDS.has(field)) problems.push(`${label}: unknown field "${field}"`);
    }
    if (typeof gate.id !== 'string' || !GATE_ID_PATTERN.test(gate.id)) {
      problems.push(`${label}: id must be kebab-case`);
    } else if (seen.has(gate.id)) {
      problems.push(`${label}: duplicate id`);
    } else {
      seen.add(gate.id);
    }
    if (!tiers.includes(gate.tier)) {
      problems.push(`${label}: tier must be one of ${tiers.join(', ')}`);
    }
    if (typeof gate.command !== 'string' || gate.command.trim() === '') {
      problems.push(`${label}: command must be a non-empty string`);
    }
    if (gate.cwd !== undefined) {
      if (typeof gate.cwd !== 'string' || path.isAbsolute(gate.cwd) || gate.cwd.startsWith('..')) {
        problems.push(`${label}: cwd must be a path inside the repository`);
      } else if (root !== null && !existsSync(path.resolve(root, gate.cwd))) {
        problems.push(`${label}: cwd ${gate.cwd} does not exist`);
      }
    }
    if (gate.env !== undefined) {
      const entries = gate.env && typeof gate.env === 'object' ? Object.entries(gate.env) : null;
      if (!entries || entries.some(([, value]) => typeof value !== 'string')) {
        problems.push(`${label}: env must map names to strings`);
      }
    }
  }
  return problems;
}

export function parseArgs(argv) {
  const options = { list: false, help: false, tier: null, from: null, only: null, jobs: 1 };
  for (let index = 0; index < argv.length; index += 1) {
    let flag = argv[index];
    let inline = null;
    const equals = flag.indexOf('=');
    if (flag.startsWith('--') && equals !== -1) {
      inline = flag.slice(equals + 1);
      flag = flag.slice(0, equals);
    }
    const value = () => {
      const next = inline ?? argv[(index += 1)];
      if (next === undefined || next === '' || (inline === null && next.startsWith('-'))) {
        throw new Error(`${flag} needs a value`);
      }
      return next;
    };
    switch (flag) {
      case '--list':
        options.list = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      case '--tier':
        options.tier = value();
        break;
      case '--from':
        options.from = value();
        break;
      case '--only':
        options.only = value()
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean);
        break;
      case '--jobs':
      case '-j': {
        const parsed = Number.parseInt(value(), 10);
        if (!Number.isInteger(parsed) || parsed < 1) {
          throw new Error(`${flag} must be a positive integer`);
        }
        options.jobs = parsed;
        break;
      }
      default:
        throw new Error(`unknown argument: ${argv[index]}`);
    }
  }
  return options;
}

/**
 * Narrow the manifest to what one invocation runs: tier first, then --from, then
 * --only. Manifest order is never changed, and an id that the tier does not
 * contain is an error rather than a silently empty run.
 */
export function selectGates(gates, { tier = null, from = null, only = null } = {}, tiers = TIERS) {
  let selected = gates;
  if (tier !== null) {
    const ceiling = tiers.indexOf(tier);
    if (ceiling === -1) throw new Error(`unknown tier "${tier}" (known: ${tiers.join(', ')})`);
    selected = selected.filter((gate) => {
      const rank = tiers.indexOf(gate.tier);
      return rank !== -1 && rank <= ceiling;
    });
  }
  const scope = tier === null ? 'the manifest' : `tier "${tier}"`;
  const inScope = new Set(selected.map((gate) => gate.id));
  if (only !== null) {
    const unknown = only.filter((id) => !inScope.has(id));
    if (unknown.length > 0) {
      throw new Error(`--only names gates that are not in ${scope}: ${unknown.join(', ')}`);
    }
  }
  if (from !== null) {
    if (!inScope.has(from)) throw new Error(`--from names a gate that is not in ${scope}: ${from}`);
    selected = selected.slice(selected.findIndex((gate) => gate.id === from));
  }
  if (only !== null) {
    const wanted = new Set(only);
    selected = selected.filter((gate) => wanted.has(gate.id));
  }
  return selected;
}

export function formatDuration(milliseconds) {
  const seconds = milliseconds / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const whole = Math.round(seconds);
  const pad = (value) => String(value).padStart(2, '0');
  if (whole < 3600) return `${Math.floor(whole / 60)}m ${pad(whole % 60)}s`;
  return `${Math.floor(whole / 3600)}h ${pad(Math.floor((whole % 3600) / 60))}m ${pad(whole % 60)}s`;
}

function describeCommand(gate) {
  const env = Object.entries(gate.env ?? {}).map(([name, value]) => `${name}=${value} `);
  return `${env.join('')}${gate.command}${gate.cwd ? `  (in ${gate.cwd})` : ''}`;
}

function table(rows) {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows
    .map((row) =>
      row
        .map((cell, column) => (column === row.length - 1 ? cell : cell.padEnd(widths[column])))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

export function formatList(selected) {
  return table([
    ['#', 'id', 'tier', 'command'],
    ...selected.map((gate, index) => [
      String(index + 1),
      gate.id,
      gate.tier,
      describeCommand(gate),
    ]),
  ]);
}

export function formatSummary(selected, results) {
  const byId = new Map(results.map((result) => [result.id, result]));
  const rows = selected.map((gate) => {
    const result = byId.get(gate.id);
    if (!result) return ['not run', '-', gate.id];
    const status = result.ok ? 'pass' : `FAIL (exit ${result.exitCode})`;
    return [status, formatDuration(result.milliseconds), gate.id];
  });
  const total = results.reduce((sum, result) => sum + result.milliseconds, 0);
  const passed = results.filter((result) => result.ok).length;
  return [
    'Gate summary',
    table([['status', 'time', 'gate'], ...rows]),
    `${passed}/${selected.length} gates passed in ${formatDuration(total)}`,
  ].join('\n');
}

/**
 * Process output is written synchronously so a gate's own output cannot overtake
 * the header printed before it when stdout is a pipe.
 */
function emit(text) {
  try {
    writeSync(1, `${text}\n`);
  } catch {
    process.stdout.write(`${text}\n`);
  }
}

const FORWARDED_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/**
 * Runs one command and resolves with how it ended. While it runs, a signal
 * that would stop the runner is passed on to it, so a `timeout` or a harness
 * kill never leaves a gate running behind a dead runner.
 */
function runCommand(command, args, options) {
  return new Promise((resolve) => {
    const child = spawnChild(command, args, options);
    const capture = Array.isArray(options?.stdio);
    const stdoutChunks = [];
    const stderrChunks = [];
    if (capture && child.stdout) child.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
    if (capture && child.stderr) child.stderr.on('data', (chunk) => stderrChunks.push(chunk));
    const handlers = FORWARDED_SIGNALS.map((signal) => {
      const handler = () => child.kill(signal);
      process.on(signal, handler);
      return [signal, handler];
    });
    const finish = (result) => {
      for (const [signal, handler] of handlers) process.off(signal, handler);
      if (capture) {
        result.stdout = Buffer.concat(stdoutChunks).toString('utf8');
        result.stderr = Buffer.concat(stderrChunks).toString('utf8');
      }
      resolve(result);
    };
    child.on('error', (error) => finish({ status: null, signal: null, error }));
    child.on('close', (status, signal) => finish({ status, signal }));
  });
}

export async function runGates(
  selected,
  { root = REPO_ROOT, spawn = runCommand, log = emit, now = () => performance.now(), jobs = 1 } = {},
) {
  if (jobs <= 1 || selected.length <= 1) {
    const results = [];
    for (const [index, gate] of selected.entries()) {
      log(`\n==> [${index + 1}/${selected.length}] ${gate.id}: ${describeCommand(gate)}`);
      const started = now();
      const child = await spawn('bash', ['-eu', '-o', 'pipefail', '-c', gate.command], {
        cwd: path.resolve(root, gate.cwd ?? '.'),
        env: { ...process.env, ...gate.env },
        stdio: 'inherit',
      });
      const milliseconds = now() - started;
      const ok = !child.error && child.status === 0;
      const exitCode = ok
        ? 0
        : typeof child.status === 'number' && child.status !== 0
          ? child.status
          : 1;
      results.push({ id: gate.id, ok, exitCode, milliseconds });
      if (child.error) log(`gates: could not start ${gate.id}: ${child.error.message}`);
      else if (child.signal) log(`gates: ${gate.id} was stopped by ${child.signal}`);
      log(`<== ${gate.id}: ${ok ? 'pass' : 'FAIL'} in ${formatDuration(milliseconds)}`);
      if (!ok) break;
    }
    return results;
  }

  const byIndex = new Array(selected.length);
  let nextIndex = 0;
  let failed = false;
  const runWorker = async () => {
    while (!failed) {
      const index = nextIndex;
      if (index >= selected.length) return;
      nextIndex += 1;
      const gate = selected[index];
      log(`==> [${index + 1}/${selected.length}] ${gate.id}: ${describeCommand(gate)}`);
      const started = now();
      const child = await spawn('bash', ['-eu', '-o', 'pipefail', '-c', gate.command], {
        cwd: path.resolve(root, gate.cwd ?? '.'),
        env: { ...process.env, ...gate.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const milliseconds = now() - started;
      const ok = !child.error && child.status === 0;
      const exitCode = ok
        ? 0
        : typeof child.status === 'number' && child.status !== 0
          ? child.status
          : 1;
      if (!ok) failed = true;
      byIndex[index] = { id: gate.id, ok, exitCode, milliseconds };
      if (child.stdout) log(child.stdout.trimEnd());
      if (child.stderr) log(child.stderr.trimEnd());
      if (child.error) log(`gates: could not start ${gate.id}: ${child.error.message}`);
      else if (child.signal) log(`gates: ${gate.id} was stopped by ${child.signal}`);
      log(`<== ${gate.id}: ${ok ? 'pass' : 'FAIL'} in ${formatDuration(milliseconds)}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, selected.length) }, () => runWorker()));
  return byIndex.filter(Boolean);
}

async function main(argv) {
  let options;
  let selected;
  try {
    options = parseArgs(argv);
    if (options.help) {
      emit(USAGE);
      return 0;
    }
    const problems = validateManifest(GATES, TIERS, { root: REPO_ROOT });
    if (problems.length > 0)
      throw new Error(`manifest.mjs is invalid:\n  ${problems.join('\n  ')}`);
    selected = selectGates(GATES, options);
    if (selected.length === 0) throw new Error('the selection is empty; nothing would run');
  } catch (error) {
    console.error(`gates: ${error.message}\n\n${USAGE}`);
    return 2;
  }

  if (options.list) {
    emit(formatList(selected));
    return 0;
  }

  const results = await runGates(selected, { jobs: options.jobs });
  emit(`\n${formatSummary(selected, results)}`);
  const failed = results.find((result) => !result.ok);
  if (!failed) return 0;
  const tier = options.tier === null ? '' : ` --tier ${options.tier}`;
  emit(`Resume from the failed gate: node scripts/gates/run.mjs${tier} --from ${failed.id}`);
  return failed.exitCode;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (invokedDirectly) process.exitCode = await main(process.argv.slice(2));
