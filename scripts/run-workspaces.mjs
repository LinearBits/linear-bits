#!/usr/bin/env node
/**
 * Runs an npm script across every secondary workspace declared in the root
 * `package.json` (excluding `web` and core packages that have dedicated top-level
 * scripts), so adding a package or extension never requires editing root script lists.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

/** Workspaces executed by dedicated root scripts (`typecheck:ci-core`, `typecheck:shared`, etc.). */
export const DEDICATED_WORKSPACES = new Set([
  'web',
  '@linearbits/shared',
  '@linearbits/realtime',
  '@linearbits/sdk',
  '@linear-anim/runtime',
  '@linear-anim/animations',
]);

/** Expands root `workspaces` entries (plain dirs or single trailing `/*` globs) into relative dirs. */
export function expandWorkspaceDirs(repoRoot) {
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const patterns = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : [];
  const dirs = [];
  for (const pattern of patterns) {
    if (pattern.endsWith('/*')) {
      const base = pattern.slice(0, -2);
      const absBase = join(repoRoot, base);
      if (!existsSync(absBase)) continue;
      for (const entry of readdirSync(absBase, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        const rel = `${base}/${entry.name}`;
        if (existsSync(join(repoRoot, rel, 'package.json'))) dirs.push(rel);
      }
    } else if (existsSync(join(repoRoot, pattern, 'package.json'))) {
      dirs.push(pattern);
    }
  }
  return dirs;
}

/** Discovers secondary workspace package names that declare `scriptName`. */
export function discoverSecondaryWorkspaces(repoRoot = defaultRepoRoot, scriptName) {
  const names = [];
  for (const rel of expandWorkspaceDirs(repoRoot)) {
    const pkg = JSON.parse(readFileSync(join(repoRoot, rel, 'package.json'), 'utf8'));
    if (!pkg.name || DEDICATED_WORKSPACES.has(pkg.name)) continue;
    if (scriptName && !pkg.scripts?.[scriptName]) continue;
    names.push(pkg.name);
  }
  return names;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const scriptName = process.argv[2];
  if (!scriptName) {
    console.error('Usage: node scripts/run-workspaces.mjs <script>');
    process.exit(1);
  }
  const names = discoverSecondaryWorkspaces(defaultRepoRoot, scriptName);
  if (names.length === 0) {
    console.log(`No secondary workspaces define "${scriptName}".`);
    process.exit(0);
  }
  if (process.argv.includes('--list')) {
    for (const name of names) console.log(name);
    process.exit(0);
  }
  const args = ['run', scriptName, ...names.flatMap((name) => ['-w', name])];
  execFileSync(npmBin, args, { cwd: defaultRepoRoot, stdio: 'inherit' });
}
