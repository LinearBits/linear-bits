#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePrivateRepoRoot } from './private-repo.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TARGETS = {
  'check-railway-config': {
    required: false,
    passRoot: true,
    cmd: process.execPath,
    args: ['tests/check-railway-config.mjs'],
  },
  'test-railway-deploy': {
    required: false,
    passRoot: false,
    cmd: process.execPath,
    args: [
      '--test',
      'linear-bits/scripts/stage-app-context.test.mjs',
      'linear-bits/scripts/railway-deploy.test.mjs',
      'tests/railway-contracts.test.mjs',
    ],
  },
  'test-launch-state': {
    required: false,
    passRoot: false,
    cmd: process.execPath,
    args: ['--test', 'linear-bits/scripts/check-launch-state.test.mjs'],
  },
  'test-assets-remote-proof': {
    required: false,
    passRoot: false,
    cmd: process.execPath,
    args: ['--test', 'linear-bits/scripts/assets-remote-proof.test.mjs'],
  },
  'check-launch-state': {
    required: true,
    passRoot: true,
    cmd: process.execPath,
    args: ['linear-bits/scripts/check-launch-state.mjs'],
  },
  'stage-app-check': {
    required: true,
    passRoot: true,
    cmd: 'bash',
    args: ['linear-bits/scripts/stage-app-context.sh', '--check'],
  },
  'build-release-image': {
    required: true,
    passRoot: true,
    cmd: 'python3',
    args: ['-B', 'linear-bits/scripts/release_image.py', 'dispatch'],
  },
  ship: {
    required: true,
    passRoot: true,
    cmd: 'bash',
    args: ['linear-bits/scripts/ship.sh'],
  },
};

const [targetName, ...extraArgs] = process.argv.slice(2);
const spec = targetName ? TARGETS[targetName] : null;
if (!spec) {
  console.error(
    `Usage: node scripts/lib/run-private.mjs <${Object.keys(TARGETS).join('|')}> [args...]`,
  );
  process.exit(1);
}

const privRoot = resolvePrivateRepoRoot(REPO_ROOT);
if (!privRoot) {
  if (spec.required) {
    console.error(
      `ERROR: "${targetName}" requires the private ops repository at ../linear-private (or set LINEARBITS_PRIVATE_ROOT).`,
    );
    process.exit(1);
  }
  console.log(
    `SKIP: "${targetName}" skipped (private ops repository ../linear-private not present).`,
  );
  process.exit(0);
}

const childEnv = { ...process.env };
if (spec.passRoot) {
  childEnv.LINEARBITS_ROOT = REPO_ROOT;
} else {
  delete childEnv.LINEARBITS_ROOT;
}

const result = spawnSync(spec.cmd, [...spec.args, ...extraArgs], {
  cwd: privRoot,
  stdio: 'inherit',
  env: childEnv,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
