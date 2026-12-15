import type { Item } from './types';
import type { AnalyticsPattern } from '@/lib/analytics/track';

export const PUBLIC_PROBLEM_PREVIEW_VERSION = 'v1' as const;

/**
 * The Memory gallery's 25-stop tour, paired 1:1 with the API's public-preview
 * manifest (`canonicalPublicProblemItemIDs` in backend/internal/domains/learning/content):
 * 8 open Easy Memory Rooms and 17 locked Medium/Hard Pro preview stops.
 */
export const MEMORY_GALLERY_TOUR_ITEM_IDS = [
  'two-sum-sorted',
  'prep-arrays-two-sum',
  'valid-palindrome-core',
  'frequency-counts-core',
  'reverse-linked-list',
  'validate-parentheses-core',
  'tree-traversals',
  'trie-methods-core',
  'heap-operations',
  'sorted-matrix-search-core',
  'department-salaries-core',
  'subsets',
  'number-of-islands',
  'topological-sort',
  'binary-search',
  'climbing-stairs',
  'edit-distance',
  'interval-scheduling',
  'minimum-window-substring-core',
  'three-sum-core',
  'merge-intervals-core',
  'subarray-sum-k-core',
  'powx-n-core',
  'file-line-iterator-core',
  'lru-cache-core',
] as const;

export type MemoryGalleryTourItemId = (typeof MEMORY_GALLERY_TOUR_ITEM_IDS)[number];

export type PublicProblemPreview = Readonly<{
  version: typeof PUBLIC_PROBLEM_PREVIEW_VERSION;
  itemId: string;
  title: string;
  summary: string;
  difficulty: NonNullable<Item['difficulty']>;
  pattern: string;
  analyticsPattern: AnalyticsPattern;
  /**
   * A Pro problem's teaser: the room is the paid part, so a locked preview
   * carries no image, caption or cue (`room` is null) and its recall feedback
   * names only the pattern. Mirrors the API's `locked` row.
   */
  locked: boolean;
  room: Readonly<{
    imageUrl: string;
    imageWidth: number | null;
    imageHeight: number | null;
    imageAlt: string;
    caption: string;
    cue: string;
  }> | null;
  recall: Readonly<{
    prompt: string;
    answer: string;
    feedback: string;
  }>;
  relatedItemIds: readonly string[];
}>;
