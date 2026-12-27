#!/usr/bin/env node
/**
 * Runs a package script directly when already inside a Turborepo invocation
 * (preventing nested Turbo lock/daemon contention) or via `turbo run` otherwise.
 *
 * Usage: maybe-turbo <task> [-- <direct command...>]
 */
import { spawnSync } from 'node:child_process';

/** Exits with the command's own code; a command that never started says why. */
function run(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: false });
  if (res.error) console.error(`maybe-turbo: could not run ${cmd}: ${res.error.message}`);
  else if (res.signal) console.error(`maybe-turbo: ${cmd} was stopped by ${res.signal}`);
  process.exit(res.status ?? 1);
}

const args = process.argv.slice(2);
const sep = args.indexOf('--');
const task = sep >= 0 ? args[0] : args[0];
const direct = sep >= 0 ? args.slice(sep + 1) : [];

if (!task) {
  console.error('Usage: maybe-turbo <task> -- <cmd> [args...]');
  process.exit(2);
}

const insideTurbo = Boolean(process.env.TURBO_HASH || process.env.TURBO_INVOCATION_DIR);

if (insideTurbo || direct.length === 0) {
  const [cmd, ...cmdArgs] = direct;
  if (!cmd) {
    console.error('maybe-turbo: missing direct command after --');
    process.exit(2);
  }
  run(cmd, cmdArgs);
}

run('npx', ['turbo', 'run', task, ...args.slice(1, sep)]);
