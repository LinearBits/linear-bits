/**
 * Resolves a catalog problem into its public statement page — shared by the live
 * published statement metadata and crawler shells from the authoring catalog.
 */
import type { Catalog } from '@/content/catalog';
import { staticCatalog } from '@/content/staticCatalog';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from '@/content/publicProblemPreviewContract';
import type { ReadTierPublicBrief } from '@/content/readTierPublicBriefContract';
import type { Item } from '@/content/types';
import type { PublicStatement } from './publicProblemsSeo';

/** Tour rooms render their room at their problem path, so they get no statement page. */
const PREVIEW_IDS: ReadonlySet<string> = new Set(MEMORY_GALLERY_TOUR_ITEM_IDS);

/** Boards listed in sitemap.xml — the only ones a statement page links to. */
function publicBoardPath(courseId: string): string | undefined {
  return staticCatalog.getCourse(courseId) ? `/learn/map/${courseId}` : undefined;
}

function normalizedTitle(title: string): string {
  return title.trim().toLowerCase();
}

/**
 * Two problems may share a title (a curated problem and its prep twin). Every
 * page needs its own, so a shared title carries its topic.
 */
function statementTitle(catalog: Catalog, item: Item): string {
  const own = normalizedTitle(item.title);
  const shared = catalog.items.some(
    (other) =>
      other.kind === 'problem' && other.id !== item.id && normalizedTitle(other.title) === own,
  );
  const topic = catalog.getTopic(item.topicId)?.title;
  return shared && topic ? `${item.title} (${topic})` : item.title;
}

/** True when the id is a problem whose page is the public statement view. */
export function isPublicStatementItem(item: Item | undefined): item is Item {
  return Boolean(item && item.kind === 'problem' && !PREVIEW_IDS.has(item.id));
}

export function publicStatementFor(
  catalog: Catalog,
  item: Item,
  brief: ReadTierPublicBrief | undefined,
): PublicStatement | undefined {
  const statement = brief?.statements[0]?.trim();
  if (!isPublicStatementItem(item) || !statement) return undefined;
  const course = catalog.getCourse(item.courseId);
  const coursePath = course ? publicBoardPath(course.id) : undefined;
  return {
    itemId: item.id,
    title: statementTitle(catalog, item),
    ...(item.difficulty ? { difficulty: item.difficulty } : {}),
    ...(course
      ? {
          course: {
            id: course.id,
            title: course.title,
            ...(coursePath ? { path: coursePath } : {}),
          },
        }
      : {}),
    statement,
  };
}
