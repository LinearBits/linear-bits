import { hasPluginMeta } from '@/core/pluginBoot';
import { legacyItemIdsFor } from '@/lib/content/itemAliases';
import type { ItemKind } from './types';

/**
 * An item's kind read from its id alone, for paints and prefetches that run
 * before the catalog arrives: the route skeleton and the boot warm-up of a
 * pasted studio link. Both modules it reads already ship in the boot graph.
 *
 * Only a hint, never a gate. `itemKindHint.test.ts` pins it against every
 * item in the authoring catalog, so a new id shape fails there first.
 */
export function itemKindHint(id: string): ItemKind {
  const key = id.trim();
  if (/-(checkpoint|quest)$/.test(key)) return 'quiz';
  if (hasPluginMeta(key) || /-core$/.test(key)) return 'problem';
  // Curated problems whose plugin still lives under the imported id.
  if (legacyItemIdsFor(key).some(hasPluginMeta)) return 'problem';
  return 'reading';
}

/** Every lesson paints as the two-page notebook spread (the lesson book standard). */
export function isNotebookLessonIdHint(id: string): boolean {
  return id.trim().length > 0 && itemKindHint(id) === 'reading';
}
