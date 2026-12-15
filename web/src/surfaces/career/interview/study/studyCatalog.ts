import type { Catalog } from '@/content/catalog';
import type { Difficulty, Item } from '@/content/types';
import { gistFor } from '@/content/gists';

export type StudyDifficultyFilter = 'all' | Difficulty;

const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'your',
  'our',
  'session',
  'study',
  'group',
  'practice',
  'solve',
  'what',
  'how',
  'why',
]);

function tokens(value: string): string[] {
  return value
    .toLocaleLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

export function catalogStudyProblems(catalog: Catalog): Item[] {
  return catalog.items.filter((item) => item.kind === 'problem');
}

export function studyProblemTags(items: readonly Item[], limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.tags) {
      const key = tag.trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag);
}

export function searchStudyProblems(
  items: readonly Item[],
  query: string,
  options: {
    exclude?: ReadonlySet<string>;
    difficulty?: StudyDifficultyFilter;
    tag?: string;
    limit?: number;
  } = {},
): Item[] {
  const exclude = options.exclude ?? new Set<string>();
  const difficulty = options.difficulty ?? 'all';
  const tag = options.tag?.toLocaleLowerCase();
  const needle = query.trim().toLocaleLowerCase();
  const limit = options.limit ?? 8;
  const matches: Item[] = [];
  for (const item of items) {
    if (exclude.has(item.id)) continue;
    if (difficulty !== 'all' && item.difficulty !== difficulty) continue;
    if (tag && !item.tags.some((value) => value.toLocaleLowerCase() === tag)) continue;
    if (
      needle &&
      !`${item.title} ${item.tags.join(' ')} ${item.summary ?? ''} ${item.gist ?? ''}`
        .toLocaleLowerCase()
        .includes(needle)
    ) {
      continue;
    }
    matches.push(item);
    if (matches.length >= limit) break;
  }
  return matches;
}

/** Suggested starters: brief keywords first, then unlocked Easy problems. */
export function suggestStudyProblems(
  items: readonly Item[],
  options: {
    exclude?: ReadonlySet<string>;
    brief?: string;
    limit?: number;
  } = {},
): Item[] {
  const exclude = options.exclude ?? new Set<string>();
  const limit = options.limit ?? 5;
  const needles = tokens(options.brief ?? '');
  const scored = items
    .filter((item) => !exclude.has(item.id))
    .map((item) => {
      const hay = `${item.title} ${item.tags.join(' ')} ${item.summary ?? ''}`.toLocaleLowerCase();
      const score =
        needles.reduce((sum, token) => sum + (hay.includes(token) ? 3 : 0), 0) +
        (item.locked ? 0 : 2) +
        (item.difficulty === 'Easy' ? 2 : item.difficulty === 'Medium' ? 1 : 0);
      return { item, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.slice(0, limit).map((row) => row.item);
}

export function studyProblemBlurb(item: Item | undefined, fallback = ''): string {
  if (!item) return fallback;
  const gist = gistFor(item).trim();
  if (gist) return gist;
  return item.summary?.trim() || fallback;
}
