// .github/workspace-revisions.json pins the sibling checkouts CI builds against.
// A generator that writes committed output (catalog.json, content_seed.sql, the
// tech skills catalog) must read the same commits, so it refuses a sibling whose
// HEAD is not its pin or whose tree has uncommitted changes.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSiblingCoursesDir, resolveSiblingEncyclopediaDir } from './siblingCourses.mjs';

export const ALLOW_UNPINNED_SIBLINGS_ENV = 'LINEARBITS_ALLOW_UNPINNED_SIBLINGS';

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function readWorkspacePins(repoRoot = defaultRepoRoot) {
  return JSON.parse(readFileSync(join(repoRoot, '.github/workspace-revisions.json'), 'utf8'));
}

function git(dir, args) {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trimEnd();
}

/**
 * What keeps each sibling from matching its pin. `siblings` entries name a
 * repository from workspace-revisions.json, its checkout `dir` (skipped when
 * absent: callers own the "must be checked out" rule) and optional `paths`
 * that limit the clean-tree check.
 *
 * @param {{ repo: string, dir: string | null, paths?: string[] }[]} siblings
 */
export function siblingPinProblems(siblings, { repoRoot = defaultRepoRoot } = {}) {
  const pins = readWorkspacePins(repoRoot);
  const problems = [];
  for (const { repo, dir, paths = [] } of siblings) {
    if (!dir || !existsSync(dir)) continue;
    const pin = pins[repo];
    if (!/^[0-9a-f]{40}$/.test(pin ?? '')) {
      problems.push(`${repo}: no commit pinned in .github/workspace-revisions.json`);
      continue;
    }
    let head;
    try {
      head = git(dir, ['rev-parse', 'HEAD']);
    } catch {
      problems.push(`${repo}: ${dir} is not a Git checkout, so it cannot be held to ${pin}`);
      continue;
    }
    if (head !== pin) problems.push(`${repo}: HEAD is ${head}, pinned ${pin}`);
    const dirty = git(dir, ['status', '--porcelain', '--untracked-files=normal', '--', ...paths])
      .split('\n')
      .filter(Boolean);
    if (dirty.length) {
      problems.push(`${repo}: ${dirty.length} uncommitted change(s), first ${dirty[0].slice(3)}`);
    }
  }
  return problems;
}

/**
 * Throws when a sibling does not match its pin, naming every mismatch. With
 * LINEARBITS_ALLOW_UNPINNED_SIBLINGS=1 it warns instead, for trying a sibling
 * change locally; never commit output generated that way.
 */
export function assertSiblingsPinned(
  what,
  siblings,
  { repoRoot = defaultRepoRoot, env = process.env, warn = console.warn } = {},
) {
  const problems = siblingPinProblems(siblings, { repoRoot });
  if (!problems.length) return;
  const message =
    `${what} reads sibling checkouts that differ from .github/workspace-revisions.json:\n  ` +
    `${problems.join('\n  ')}\nCheck out the pinned commits, or set ` +
    `${ALLOW_UNPINNED_SIBLINGS_ENV}=1 to try unpinned sources (do not commit that output).`;
  if (env[ALLOW_UNPINNED_SIBLINGS_ENV] === '1') {
    warn(`warning: ${message}`);
    return;
  }
  throw new Error(message);
}

/** The course packs and encyclopedia every content generator reads. */
export function assertContentSiblingsPinned(what, options = {}) {
  const { repoRoot = defaultRepoRoot, env = process.env } = options;
  assertSiblingsPinned(
    what,
    [
      { repo: 'linear-courses-oss', dir: resolveSiblingCoursesDir(repoRoot, env) },
      { repo: 'linear-encyclopedia-oss', dir: resolveSiblingEncyclopediaDir(repoRoot, env) },
    ],
    options,
  );
}
