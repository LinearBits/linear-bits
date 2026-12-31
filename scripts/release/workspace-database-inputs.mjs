import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { releaseDependencyLayout } from '../stage-release-dependencies.mjs';
import { alternateName, readArchivedRevisions } from '../portable/release-pins.mjs';

// Only the backend build stage produces the migration executable and seed files.
const databaseInputs = new Map(releaseDependencyLayout('all').map(({ name }) => [name, []]));
for (const { name, paths } of releaseDependencyLayout('backend')) databaseInputs.set(name, paths);
databaseInputs.set('linear-mobile', []);
databaseInputs.set('linear-private', [
  'linear-bits/.railway',
  'linear-bits/backend',
  'linear-bits/scripts',
  'linear-erp/backend',
]);

try {
  const [root, baseRef, releaseRef, stagedRoot, privateRoot] = process.argv.slice(2);
  const [base, release] = [baseRef, releaseRef].map((ref) => readArchivedRevisions(root, ref));
  for (const pins of [base, release]) {
    if (!pins || typeof pins !== 'object' || Object.keys(pins).length !== databaseInputs.size)
      throw new Error('Unexpected workspace dependency set');
    for (const name of databaseInputs.keys()) {
      if (typeof pins[name] !== 'string' || !/^(?!0{40}$)[a-f0-9]{40}$/.test(pins[name]))
        throw new Error('Missing or invalid workspace pin');
    }
  }
  if (stagedRoot) {
    const staged = JSON.parse(
      readFileSync(resolve(stagedRoot, '.release-deps/manifest.json'), 'utf8'),
    );
    if (staged.schemaVersion !== 1 || staged.target !== 'all')
      throw new Error('Invalid staged manifest');
    for (const { name } of releaseDependencyLayout('backend')) {
      const matches = staged.repositories.filter((repo) => repo.name === name);
      if (
        matches.length !== 1 ||
        matches[0].revision !== release[name] ||
        matches[0].dirty !== false ||
        matches[0].pushed !== true
      ) {
        throw new Error('Unverified staged backend revision');
      }
    }
  }
  for (const [name, paths] of databaseInputs) {
    const before = base[name];
    const after = release[name];
    if (before === after || paths.length === 0) continue;
    const primary =
      name === 'linear-private' && privateRoot ? privateRoot : resolve(root, '..', name);
    const repo = existsSync(primary) ? primary : resolve(root, '..', alternateName(name));
    execFileSync(
      'git',
      [
        '--no-replace-objects',
        '-C',
        repo,
        'diff',
        '--quiet',
        '--no-ext-diff',
        '--ignore-submodules=none',
        `${before}^{commit}`,
        `${after}^{commit}`,
        '--',
        ...paths,
      ],
      { stdio: 'ignore', timeout: 15000 },
    );
  }
} catch {
  process.exitCode = 1;
}
