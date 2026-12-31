import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { alternateName, readArchivedRevisions } from '../portable/release-pins.mjs';

// Keep seed programs, ERP suite reconciliation, content packs, and the private
// staging tools covered. Only paths known to be outside these inputs may pass.
const safePaths = new Map([
  ['linear-erp', ['web']],
  ['linear-job', ['web', 'browser']],
  ['linear-private', ['linear-bits/docs', 'tests']],
  ['linear-browser-extension', ['extensions']],
  ['linear-memory-language', ['web', 'city']],
  ['linear-courses', []],
  ['linear-encyclopedia', []],
  ['linear-mobile', []],
]);
try {
  const [root, baseRef, releaseRef] = process.argv.slice(2);
  const [base, release] = [baseRef, releaseRef].map((ref) => readArchivedRevisions(root, ref));
  for (const pins of [base, release]) {
    if (!pins || typeof pins !== 'object' || Object.keys(pins).length !== safePaths.size)
      throw new Error('Unexpected workspace dependency set');
    for (const name of safePaths.keys()) {
      if (typeof pins[name] !== 'string' || !/^(?!0{40}$)[a-f0-9]{40}$/.test(pins[name]))
        throw new Error('Missing or invalid workspace pin');
    }
  }
  for (const [name, allowed] of safePaths) {
    const before = base[name];
    const after = release[name];
    if (before === after) continue;
    if (name === 'linear-mobile') continue; // Not part of the deployed application.
    const primary = resolve(root, '..', name);
    const repo = existsSync(primary) ? primary : resolve(root, '..', alternateName(name));
    const excluded = ['docs', 'README.md', ...allowed].map((path) => `:(exclude)${path}`);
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
        ...excluded,
      ],
      { stdio: 'ignore', timeout: 15000 },
    );
  }
} catch {
  process.exitCode = 1;
}
