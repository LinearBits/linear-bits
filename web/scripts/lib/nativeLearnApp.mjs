import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OVERRIDE = 'LINEARBITS_MOBILE_LEARN_ROOT';

/**
 * Root of the unified native app in the sibling `linear-mobile-oss` repository.
 * Null when no checkout sits beside linear-bits-oss, and its generated data is then
 * skipped. `LINEARBITS_MOBILE_LEARN_ROOT` names a checkout elsewhere (a
 * worktree, CI); one that is not there is an error, not a skip.
 */
export function nativeLearnAppRoot(padRoot, env = process.env) {
  const override = env[OVERRIDE]?.trim();
  const root = resolve(override || join(padRoot, '..', 'linear-mobile-oss'));
  if (existsSync(join(root, 'package.json'))) return root;
  if (override) {
    throw new Error(
      `${OVERRIDE} is set to ${override}, which has no package.json. Point it at linear-mobile-oss or unset it.`,
    );
  }
  return null;
}

/**
 * `emit()` targets for files inside the native Learn app, or none, with one
 * notice, when its checkout is absent.
 */
export function nativeLearnAppTargets(padRoot, files, env = process.env) {
  const root = nativeLearnAppRoot(padRoot, env);
  if (root) return files.map(([path, body]) => [join(root, path), body]);
  console.log(
    'Skipped native Learn app output because linear-mobile-oss is missing beside linear-bits-oss.',
  );
  return [];
}
