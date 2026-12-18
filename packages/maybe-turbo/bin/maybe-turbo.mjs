#!/usr/bin/env node
/**
 * Runs a package script directly when already inside a Turborepo invocation
 * (preventing nested Turbo lock/daemon contention) or via `turbo run` otherwise.
 *
 * Usage: maybe-turbo <task> [-- <direct command...>]
 */
import { spawnSync } from 'node:child_process';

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
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: false });
  process.exit(res.status ?? 1);
}

const res = spawnSync('npx', ['turbo', 'run', task, ...args.slice(1, sep)], {
  stdio: 'inherit',
  shell: false,
});
process.exit(res.status ?? 1);
