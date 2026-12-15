import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Authoring previews live in the memory-language sibling; the dev server serves them here. */
export const MEMORY_SCENE_PREVIEW_PREFIX = '/assets/memory-scene-previews/';

const previewRoot = resolve(
  process.env.MEMORY_LANGUAGE_DIR ?? resolve(process.cwd(), '../../linear-memory-language-oss'),
  'assets/memory-scene-previews',
);

/**
 * The preview's file in the sibling, or null when the sibling is not checked out
 * (unless LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE=1 demands it).
 */
export function memoryScenePreviewFile(name: string): string | null {
  if (existsSync(previewRoot) || process.env.LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE === '1') {
    return join(previewRoot, name);
  }
  return null;
}

/**
 * The file behind a public image URL: previews resolve into the sibling, other
 * URLs into `public/`. Null for a preview when the sibling is not checked out.
 */
export function publicImageFile(imageUrl: string): string | null {
  if (imageUrl.startsWith(MEMORY_SCENE_PREVIEW_PREFIX)) {
    return memoryScenePreviewFile(imageUrl.slice(MEMORY_SCENE_PREVIEW_PREFIX.length));
  }
  return resolve(process.cwd(), 'public', imageUrl.replace(/^\//, ''));
}
