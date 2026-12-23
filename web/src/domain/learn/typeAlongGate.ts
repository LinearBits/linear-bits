import type { Item } from '@/content/types';
import { memoizeByObject } from '@/lib/utils/pureMemo';
import { meaningfulLength } from '@linearbits/typealong/typeAlongEngine';

export function hasTypeAlongCode(code: string, lang?: string): boolean {
  return code.trim().length > 0 && meaningfulLength(code, lang) > 0;
}

/**
 * Readings re-parse their whole lesson body (and build a comment mask per code
 * block) to answer this, and the learning-state resolver asks again on every
 * generation. The answer is a pure function of the item's own fields, so it is
 * cached per Item OBJECT — never per id: the thin boot catalog and the live one
 * share ids but not bodies.
 */
const itemHasTypeAlongContentMemo = memoizeByObject<
  Pick<Item, 'kind' | 'id' | 'title' | 'summary' | 'estimatedMinutes' | 'lessonId' | 'lessonBody'>,
  boolean
>((item) =>
  // Scan the raw body instead of lessonFromBody: that parse sanitizes html
  // blocks with DOMPurify, which would pull it onto every learner route.
  rawLessonBlocks(item.lessonBody).some((raw) => {
    if (!raw || typeof raw !== 'object') return false;
    const block = raw as { kind?: unknown; code?: unknown; lang?: unknown };
    if (block.kind !== 'code' || block.code == null) return false;
    const code = String(block.code);
    return hasTypeAlongCode(code, block.lang == null ? '' : String(block.lang));
  }),
);

/** Same body shapes lessonFromBody accepts: a block array or `{ blocks }`. */
function rawLessonBlocks(body: unknown): readonly unknown[] {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && 'blocks' in body) {
    const blocks = (body as { blocks: unknown }).blocks;
    if (Array.isArray(blocks)) return blocks;
  }
  return [];
}

/**
 * Whether a curriculum item exposes a type-along / code snippet that gates
 * completion. Readings are detected from authored lesson blocks; problems are
 * registered at runtime on the first keystroke (solutions are often loaded
 * async) — mounting a surface must not gate an already-earned completion.
 *
 * Read only the entitlement-filtered body carried by the active API catalog.
 */
export function itemHasTypeAlongContent(
  item: Pick<
    Item,
    'kind' | 'id' | 'title' | 'summary' | 'estimatedMinutes' | 'lessonId' | 'lessonBody'
  >,
): boolean {
  if (item.kind === 'quiz') return false;
  if (item.kind !== 'reading') return false;
  return itemHasTypeAlongContentMemo(item);
}
