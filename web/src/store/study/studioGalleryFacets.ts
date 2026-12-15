import { getInterviewCompany } from '@/content/companyInterviews';
import type { Difficulty, Item, ItemKind } from '@/content/types';
import type { LibraryGameStage } from './libraryGames';
import { libraryCompanyIds } from './libraryPreview';

export type GalleryStatusFacet = 'all' | 'todo' | 'attempted' | 'solved';
export type GalleryKindFacet = 'all' | ItemKind;
type GalleryGameFacet = 'all' | LibraryGameStage;

export interface GalleryFacets {
  status: GalleryStatusFacet;
  difficulty: Difficulty | null;
  saved: boolean;
  kind: GalleryKindFacet;
  /** Where the learner stands in the row's own Game Dojo. */
  game: GalleryGameFacet;
  /** Interview company id, e.g. `google`. */
  company: string | null;
}

export const EMPTY_GALLERY_FACETS: GalleryFacets = {
  status: 'all',
  difficulty: null,
  saved: false,
  kind: 'problem',
  game: 'all',
  company: null,
};

export interface GalleryFacetMarks {
  attemptedIds: ReadonlySet<string>;
  solvedIds: ReadonlySet<string>;
  savedIds: ReadonlySet<string>;
  /** Game stage by item id; an item missing here has no game. */
  gameStages?: ReadonlyMap<string, LibraryGameStage>;
}

const EMPTY_GALLERY_MARKS: GalleryFacetMarks = {
  attemptedIds: new Set(),
  solvedIds: new Set(),
  savedIds: new Set(),
};

export const GALLERY_STATUS_FACETS: readonly {
  id: Exclude<GalleryStatusFacet, 'all'>;
  label: string;
}[] = [
  { id: 'todo', label: 'To do' },
  { id: 'attempted', label: 'Attempted' },
  { id: 'solved', label: 'Solved' },
];

export const GALLERY_KIND_FACETS: readonly { id: GalleryKindFacet; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'problem', label: 'Problems' },
  { id: 'reading', label: 'Lessons' },
  { id: 'quiz', label: 'Quizzes' },
];

export const GALLERY_GAME_FACETS: readonly { id: LibraryGameStage; label: string }[] = [
  { id: 'unplayed', label: 'Unplayed' },
  { id: 'playing', label: 'Playing' },
  { id: 'cleared', label: 'Cleared' },
];

export const GALLERY_DIFFICULTY_FACETS: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

export function galleryFacetsActive(facets: GalleryFacets): boolean {
  return (
    facets.status !== 'all' ||
    facets.difficulty !== null ||
    facets.saved ||
    facets.kind !== 'all' ||
    facets.game !== 'all' ||
    facets.company !== null
  );
}

/** Choices the learner made: the default kind is not one, a course and its topic are two. */
export function libraryActiveFilterCount(
  facets: GalleryFacets,
  trackId: string | null = null,
  categoryId: string | null = null,
): number {
  return [
    trackId !== null,
    categoryId !== null,
    facets.status !== 'all',
    facets.difficulty !== null,
    facets.saved,
    facets.kind !== EMPTY_GALLERY_FACETS.kind,
    facets.game !== 'all',
    facets.company !== null,
  ].filter(Boolean).length;
}

export function matchesGalleryItem(
  item: Item,
  facets: GalleryFacets,
  marks: GalleryFacetMarks = EMPTY_GALLERY_MARKS,
): boolean {
  if (facets.kind !== 'all' && item.kind !== facets.kind) return false;
  if (facets.saved && !marks.savedIds.has(item.id)) return false;
  if (facets.difficulty && item.difficulty !== facets.difficulty) return false;
  if (facets.game !== 'all' && marks.gameStages?.get(item.id) !== facets.game) return false;
  if (facets.company && !libraryCompanyIds(item).includes(facets.company)) return false;
  const solved = marks.solvedIds.has(item.id);
  const attempted = marks.attemptedIds.has(item.id);
  if (facets.status === 'todo' && (attempted || solved)) return false;
  if (facets.status === 'attempted' && (!attempted || solved)) return false;
  if (facets.status === 'solved' && !solved) return false;
  return true;
}

export function filterGalleryItems<T extends Item>(
  items: readonly T[],
  facets: GalleryFacets,
  marks: GalleryFacetMarks = EMPTY_GALLERY_MARKS,
): readonly T[] {
  if (!galleryFacetsActive(facets)) return items;
  return items.filter((item) => matchesGalleryItem(item, facets, marks));
}

export function toggleGalleryStatus(
  facets: GalleryFacets,
  status: GalleryStatusFacet,
): GalleryFacets {
  return { ...facets, status: facets.status === status ? 'all' : status };
}

export function toggleGalleryDifficulty(
  facets: GalleryFacets,
  difficulty: Difficulty,
): GalleryFacets {
  return { ...facets, difficulty: facets.difficulty === difficulty ? null : difficulty };
}

export function galleryGameLabel(stage: LibraryGameStage): string {
  return GALLERY_GAME_FACETS.find((entry) => entry.id === stage)?.label ?? stage;
}

export function galleryCompanyLabel(companyId: string): string {
  return getInterviewCompany(companyId)?.name ?? companyId;
}

function facetLabel(facets: GalleryFacets): string {
  const parts: string[] = [];
  if (facets.status !== 'all') {
    parts.push(
      GALLERY_STATUS_FACETS.find((entry) => entry.id === facets.status)?.label ?? facets.status,
    );
  }
  if (facets.difficulty) parts.push(facets.difficulty);
  if (facets.game !== 'all') parts.push(`Game ${galleryGameLabel(facets.game).toLowerCase()}`);
  if (facets.company) parts.push(galleryCompanyLabel(facets.company));
  if (facets.saved) parts.push('Saved');
  // The default kind (and "All") is not a choice the learner made, so naming
  // it read "Nothing matches “Problem”" when a search alone came up empty.
  if (facets.kind !== 'all' && facets.kind !== EMPTY_GALLERY_FACETS.kind) {
    parts.push(GALLERY_KIND_FACETS.find((entry) => entry.id === facets.kind)?.label ?? facets.kind);
  }
  return parts.join(' + ');
}

/** Empty-state copy that names the active chips so the learner knows what to undo. */
export function describeGalleryExclusion(facets: GalleryFacets): string {
  const label = facetLabel(facets);
  if (!label) return 'Nothing matches this filter.';
  return `Nothing matches “${label}”. Clear a filter to see more.`;
}
