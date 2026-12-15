import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../../web/scripts/lib/memoryLanguage.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export function catalogScanRoots({ twoPointerClassShaByName, depthPreviewShaByName, graphWorkshopShaByName } = {}) {
  return Object.freeze([
    { root: memoryLanguagePath('catalog/generated/image-variants'), logicalPrefix: 'image-variants', extensions: new Set(['.webp']) },
    {
      root: path.join(repoRoot, 'web/public/assets/two-pointer-memory-class'),
      logicalPrefix: 'memory-room-classes/two-pointers',
      extensions: new Set(['.webp']),
      selectedFiles: twoPointerClassShaByName,
    },
    {
      root: memoryLanguagePath('catalog/generated/memory-scenes'),
      logicalPrefix: 'memory-scenes',
    },
    {
      root: memoryLanguagePath('assets/memory-scene-previews'),
      logicalPrefix: 'memory-room-previews',
      extensions: new Set(['.png']),
      selectedFiles: depthPreviewShaByName,
    },
    {
      root: path.join(repoRoot, 'web/public/assets/scene-book'),
      logicalPrefix: 'scene-book',
      extensions: new Set(['.webp']),
      selectedFiles: graphWorkshopShaByName,
    },
    {
      root: memoryLanguagePath('catalog/generated/pattern-verse'),
      logicalPrefix: 'pattern-verse',
    },
    {
      root: path.join(repoRoot, 'web/public/assets/mind-map-memory'),
      logicalPrefix: 'mind-map-memory',
    },
    {
      root: path.join(repoRoot, 'web/src/assets/scenes'),
      logicalPrefix: 'learn-scenes',
    },
    {
      root: path.join(repoRoot, 'web/src/assets/characters'),
      logicalPrefix: 'learn-scenes/characters',
    },
    {
      root: memoryLanguagePath('catalog/generated/learn-scenes/characters'),
      logicalPrefix: 'learn-scenes/characters',
    },
  ]);
}

const localRoots = catalogScanRoots();

export function localFileForLogicalPath(logicalPath, roots = localRoots) {
  let best = null;
  let bestLen = -1;
  for (const root of roots) {
    const prefix = `${root.logicalPrefix}/`;
    if (!logicalPath.startsWith(prefix)) continue;
    const rel = logicalPath.slice(prefix.length);
    if (!rel || rel.split('/').includes('..')) continue;
    const full = path.join(root.root, ...rel.split('/'));
    if (existsSync(full) && root.logicalPrefix.length >= bestLen) {
      best = full;
      bestLen = root.logicalPrefix.length;
    }
  }
  return best;
}
