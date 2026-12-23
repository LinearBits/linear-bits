import { ANALYTICS_PATTERN_VALUES, type AnalyticsPattern } from '@/lib/analytics/track';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { GENERATED_DIFFICULTY_CALIBRATION } from './_generated/difficultyCalibration';
import { staticCatalog } from './staticCatalog';
import type { Item } from './types';
import { publicProblemPreviewAsset } from './publicProblemPreviewAssets';
import { approvedPublicProblemRoom } from './approvedPublicProblemRooms';
import { GENERATED_PROBLEM_BRIEFS } from './_generated/problemBriefs';
import { isProProblemId } from './proProblemIds';
import {
  MEMORY_GALLERY_TOUR_ITEM_IDS,
  PUBLIC_PROBLEM_PREVIEW_VERSION,
  type MemoryGalleryTourItemId,
  type PublicProblemPreview,
} from './publicProblemPreviewContract';

const ANALYTICS_PATTERNS: ReadonlySet<string> = new Set(ANALYTICS_PATTERN_VALUES);

/** The fields a preview is built from. */
type PreviewSource = Pick<Item, 'id' | 'title' | 'difficulty' | 'courseId' | 'tags' | 'pluginId'>;

/**
 * Tour rooms outside the offline catalog (which carries the 24 Easy plan steps
 * only): the course and plugin each belongs to. Title, calibrated difficulty,
 * and tags come from the problem's own metadata, as the full catalog takes them.
 */
const TOUR_ONLY_SOURCES: Readonly<
  Partial<Record<MemoryGalleryTourItemId, { courseId: string; pluginId: string }>>
> = {
  'two-sum-sorted': { courseId: 'arrays', pluginId: 'two-sum-sorted' },
  'trie-methods-core': { courseId: 'tries', pluginId: 'prep-tries-implement-trie-methods' },
  'heap-operations': { courseId: 'heaps', pluginId: 'heap-operations' },
  'sorted-matrix-search-core': {
    courseId: 'matrices',
    pluginId: 'prep-matrices-search-in-sorted-matrix',
  },
  'department-salaries-core': {
    courseId: 'database',
    pluginId: 'prep-database-department-top-three-salaries',
  },
  subsets: { courseId: 'backtracking', pluginId: 'imp-26-subsets' },
  'number-of-islands': { courseId: 'graphs', pluginId: 'imp-24-number-of-islands' },
  'topological-sort': { courseId: 'graphs', pluginId: 'imp-0-08-topological-sort-with-dfs' },
  'edit-distance': { courseId: 'dynamic-programming', pluginId: 'imp-61-edit-distance' },
  'interval-scheduling': { courseId: 'greedy', pluginId: 'interval-scheduling' },
  'minimum-window-substring-core': {
    courseId: 'sliding-window',
    pluginId: 'prep-sliding-window-minimum-window-substring',
  },
  'three-sum-core': { courseId: 'sorting', pluginId: 'prep-sorting-3sum' },
  'merge-intervals-core': { courseId: 'intervals', pluginId: 'prep-intervals-merge-intervals' },
  'subarray-sum-k-core': {
    courseId: 'prefix-sum',
    pluginId: 'prep-prefix-sum-subarray-sum-equals-k',
  },
  'powx-n-core': { courseId: 'math', pluginId: 'prep-math-powx-n' },
  'file-line-iterator-core': {
    courseId: 'streams-io',
    pluginId: 'prep-streams-io-file-line-iterator',
  },
  'lru-cache-core': { courseId: 'design', pluginId: 'prep-design-lru-cache' },
};

function tourItem(itemId: MemoryGalleryTourItemId): PreviewSource | undefined {
  const item = staticCatalog.getItem(itemId);
  if (item) return item.kind === 'problem' ? item : undefined;
  const source = TOUR_ONLY_SOURCES[itemId];
  const meta = source ? getPluginMeta(source.pluginId) : undefined;
  if (!source || !meta) return undefined;
  return {
    id: itemId,
    title: meta.title,
    difficulty: GENERATED_DIFFICULTY_CALIBRATION[source.pluginId]?.level ?? meta.difficulty,
    courseId: source.courseId,
    tags: meta.tags,
    pluginId: source.pluginId,
  };
}

function humanize(value: string): string {
  return value
    .replace(/^prep-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function publicPattern(item: PreviewSource): { label: string; analytics: AnalyticsPattern } {
  const course = item.courseId.replace(/^prep-/, '').replace(/-all$/, '');
  return {
    label: staticCatalog.getCourse(item.courseId)?.title ?? humanize(course),
    analytics: ANALYTICS_PATTERNS.has(course) ? (course as AnalyticsPattern) : 'arrays',
  };
}

function relatedItemIds(item: PreviewSource, items: readonly PreviewSource[]): readonly string[] {
  const ownTags = new Set(item.tags.map((tag) => tag.trim().toLowerCase()));
  return items
    .filter((candidate) => candidate.id !== item.id)
    .map((candidate, index) => ({
      id: candidate.id,
      index,
      score:
        (candidate.courseId === item.courseId ? 100 : 0) +
        candidate.tags.reduce(
          (total, tag) => total + (ownTags.has(tag.trim().toLowerCase()) ? 1 : 0),
          0,
        ),
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, 3)
    .map(({ id }) => id);
}

function buildPreview(
  item: PreviewSource,
  freeItems: readonly PreviewSource[],
): PublicProblemPreview | null {
  if (!item.difficulty) return null;
  const approvedAsset = publicProblemPreviewAsset(item.id);
  if (!approvedAsset) return null;

  const pattern = publicPattern(item);
  const approvedRoom = approvedPublicProblemRoom(item.id as MemoryGalleryTourItemId);
  const recallPattern = GENERATED_PROBLEM_BRIEFS[item.pluginId ?? item.id]?.pattern;
  if (!recallPattern) {
    throw new Error(`Missing authored recall pattern for ${item.id}`);
  }
  const cue = approvedRoom.cue.trim();
  const cueSentence = /[.!?]$/.test(cue) ? cue : `${cue}.`;
  // `isProProblemId` defaults built-in tour problems to open; live custom
  // paywalls are applied by the catalog and API.
  const locked = isProProblemId(item.pluginId ?? item.id);
  return Object.freeze({
    version: PUBLIC_PROBLEM_PREVIEW_VERSION,
    itemId: item.id,
    title: item.title,
    summary: approvedRoom.summary,
    difficulty: item.difficulty,
    pattern: pattern.label,
    analyticsPattern: pattern.analytics,
    locked,
    room: locked
      ? null
      : Object.freeze({
          imageUrl: approvedAsset.imageUrl,
          imageWidth: approvedAsset.imageWidth,
          imageHeight: approvedAsset.imageHeight,
          imageAlt: `${item.title} memory room`,
          caption: approvedRoom.caption,
          cue: approvedRoom.cue,
        }),
    recall: Object.freeze({
      prompt: 'With the notes hidden, what pattern should this room bring back?',
      answer: recallPattern,
      feedback: locked
        ? `The pattern is ${recallPattern}.`
        : `${cueSentence} The pattern is ${recallPattern}.`,
    }),
    relatedItemIds: Object.freeze(relatedItemIds(item, freeItems)),
  });
}

export function buildPublicProblemPreviews(): readonly PublicProblemPreview[] {
  const freeItems = MEMORY_GALLERY_TOUR_ITEM_IDS.flatMap((itemId) => {
    const item = tourItem(itemId);
    return item ? [item] : [];
  });
  return Object.freeze(
    freeItems.flatMap((item) => {
      const preview = buildPreview(item, freeItems);
      return preview ? [preview] : [];
    }),
  );
}
