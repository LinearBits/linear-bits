import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OVERRIDE = 'LINEARBITS_MOBILE_LEARN_ROOT';

/**
 * Root of the native Linear Learn app in the sibling `linear-mobile` repository
 * (`../linear-mobile/apps/linear-learn`). Null when no checkout sits beside
 * linear-bits, and its generated data is then skipped. `LINEARBITS_MOBILE_LEARN_ROOT`
 * names a checkout elsewhere (either the `linear-mobile` repo root or
 * `apps/linear-learn`); one that is not there is an error, not a skip.
 */
export function nativeLearnAppRoot(padRoot, env = process.env) {
  const override = env[OVERRIDE]?.trim();
  const base = resolve(override || join(padRoot, '..', 'linear-mobile'));
  const nested = join(base, 'apps', 'linear-learn');
  if (existsSync(join(nested, 'package.json'))) return nested;
  if (existsSync(join(base, 'package.json'))) return base;
  if (override) {
    throw new Error(
      `${OVERRIDE} is set to ${override}, which has no package.json. Point it at linear-mobile/apps/linear-learn or unset it.`,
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
    'Skipped native Learn app output because linear-mobile/apps/linear-learn is missing beside linear-bits.',
  );
  return [];
}
