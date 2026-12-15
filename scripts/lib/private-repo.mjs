import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export function resolvePrivateRepoRoot(repoRoot) {
  if (Object.hasOwn(process.env, 'LINEARBITS_PRIVATE_ROOT')) {
    const envRoot = process.env.LINEARBITS_PRIVATE_ROOT?.trim();
    if (!envRoot) return null;
    const abs = resolve(envRoot);
    return existsSync(abs) ? abs : null;
  }
  const sibling = resolve(repoRoot, '../linear-private');
  return existsSync(sibling) ? sibling : null;
}

export function resolvePrivateBitsPath(repoRoot, relPath) {
  const local = join(repoRoot, relPath);
  if (existsSync(local)) return local;
  const priv = resolvePrivateRepoRoot(repoRoot);
  if (!priv) return null;
  const mirrored = join(priv, 'linear-bits', relPath);
  return existsSync(mirrored) ? mirrored : null;
}

export function writablePrivateBitsPath(repoRoot, relPath) {
  const priv = resolvePrivateRepoRoot(repoRoot);
  if (priv) return join(priv, 'linear-bits', relPath);
  return join(repoRoot, relPath);
}
