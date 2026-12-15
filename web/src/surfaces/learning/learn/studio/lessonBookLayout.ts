import { isMicroCodingCourseId } from '@/content/microCodingCourses';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';

/** Non-micro lessons that still use the facing book-page layout. */
export const BOOK_PAGE_LESSON_IDS = new Set([
  'arrays-two-pointer-sorted',
  'dp-overlapping-subproblems',
  'dp-1d-tables',
  'dp-2d-reconstruction',
]);

/** True when the lesson surface hosts the catalog pager on the book masthead. */
export function lessonHostsCatalogPagerOnBook(
  item: { id: string; kind?: string; courseId?: string } | undefined,
): boolean {
  if (!item || item.kind !== 'reading') return false;
  if (isNotebookSkinLesson(item.id)) return true;
  if (isMicroCodingCourseId(item.courseId)) return true;
  return BOOK_PAGE_LESSON_IDS.has(item.id);
}
