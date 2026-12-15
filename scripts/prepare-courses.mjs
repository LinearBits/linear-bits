#!/usr/bin/env node
/**
 * Ensures the sibling `linear-courses-oss` and `linear-encyclopedia-oss` checkouts
 * exist beside `linear-bits-oss` when running standalone contributor or CI flows
 * (using `.github/workspace-revisions.json` when available).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSiblingCoursesDir, resolveSiblingEncyclopediaDir } from './lib/siblingCourses.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const SIBLING_SPECS = [
  {
    name: 'linear-courses-oss',
    legacyKey: 'linear-courses',
    remoteEnv: 'LINEARBITS_COURSES_REMOTE',
    defaultRemote: 'https://github.com/LinearBits/linear-courses-oss.git',
    resolveExisting: resolveSiblingCoursesDir,
  },
  {
    name: 'linear-encyclopedia-oss',
    legacyKey: 'linear-encyclopedia',
    remoteEnv: 'LINEARBITS_ENCYCLOPEDIA_REMOTE',
    defaultRemote: 'https://github.com/LinearBits/linear-encyclopedia-oss.git',
    resolveExisting: resolveSiblingEncyclopediaDir,
  },
];

function readRevisions(root) {
  const revPath = join(root, '.github', 'workspace-revisions.json');
  if (!existsSync(revPath)) return {};
  return JSON.parse(readFileSync(revPath, 'utf8'));
}

function cloneAtPin(remote, dest, revision) {
  mkdirSync(dirname(dest), { recursive: true });
  const stage = mkdtempSync(join(dirname(dest), '.linearbits-fetch-'));
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: stage,
      stdio: 'inherit',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
  try {
    git('init', '--quiet');
    git('remote', 'add', 'origin', remote);
    if (revision) {
      git('fetch', '--quiet', '--depth=1', 'origin', revision);
      git('checkout', '--quiet', '--detach', revision);
    } else {
      git('fetch', '--quiet', '--depth=1', 'origin', 'HEAD');
      git('checkout', '--quiet', '--detach', 'FETCH_HEAD');
    }
    renameSync(stage, dest);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

export function prepareSiblingCourses(root = repoRoot, env = process.env) {
  const revisions = readRevisions(root);
  for (const spec of SIBLING_SPECS) {
    if (spec.resolveExisting(root, env)) continue;
    const target = resolve(root, '..', spec.name);
    if (existsSync(target)) {
      throw new Error(
        `Expected a valid ${spec.name} checkout at ${target}. Existing files were preserved.`,
      );
    }
    const remote = env[spec.remoteEnv]?.trim() || spec.defaultRemote;
    console.log(`→ Fetching sibling ${spec.name} into ${target}`);
    cloneAtPin(remote, target, revisions[spec.name] ?? revisions[spec.legacyKey]);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prepareSiblingCourses();
}
