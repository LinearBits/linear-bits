import { Code2Icon, GitMergeIcon, SearchIcon, XIcon, type LucideIcon } from 'lucide-react';
import { getTag } from './tags';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { patternIconKeyFromLabel, patternQuestIcon } from './patternQuests/icons';
import type { PatternIconKey } from './patternQuests/types';

const TAG_ICON: Readonly<Partial<Record<string, PatternIconKey>>> = {
  bfs: 'bfs',
  dfs: 'dfs',
  '2-coloring': 'bfs',
  'union-find': 'union-find',
  'topological-sort': 'topo',
  'shortest-path': 'dijkstra',
  dijkstra: 'dijkstra',
  mst: 'bfs',
  'binary-search': 'binary-search',
  'two-pointers': 'two-pointers',
  'sliding-window': 'sliding-window',
  sorting: 'sorting',
  dp: 'dp',
  greedy: 'greedy',
  backtracking: 'backtracking',
  recursion: 'recursion',
  graph: 'bfs',
  tree: 'tree',
  heap: 'heap',
  'priority-queue': 'heap',
  trie: 'trie',
  array: 'matrix',
  grid: 'matrix',
  string: 'stream',
  'linked-list': 'linked-list',
  intervals: 'intervals',
  stack: 'stack',
  queue: 'queue',
};

const TITLE_ICON: ReadonlyArray<{ match: RegExp; icon: LucideIcon }> = [
  { match: /\bproduct\b|multiply/i, icon: XIcon },
  { match: /\bintersection\b/i, icon: GitMergeIcon },
  { match: /\bsearch\b|binary search|\bfind\b/i, icon: SearchIcon },
];

const TITLE_PATTERN_ICON: ReadonlyArray<{ match: RegExp; icon: PatternIconKey }> = [
  { match: /\bmerge\b/i, icon: 'two-pointers' },
  { match: /\breverse\b|\brotate\b|\bpermute/i, icon: 'two-pointers' },
  { match: /\bsort/i, icon: 'sorting' },
  { match: /\bsubarray\b|\bprefix\b|\bsuffix\b/i, icon: 'prefix-sum' },
  { match: /\bpalindrome\b/i, icon: 'two-pointers' },
  { match: /\bcycle\b|\bloop\b/i, icon: 'linked-list' },
  { match: /\bisland\b|\bconnected\b|\bcomponent\b/i, icon: 'dfs' },
  { match: /\bknapsack\b|\bdp\b/i, icon: 'dp' },
  { match: /\bwindow\b/i, icon: 'sliding-window' },
  { match: /\binterval\b/i, icon: 'intervals' },
  { match: /\btree\b|\bbst\b/i, icon: 'tree' },
  { match: /\bgraph\b|\bbfs\b|\bdfs\b/i, icon: 'bfs' },
  { match: /\bheap\b|\bpriority queue\b/i, icon: 'heap' },
  { match: /\bhash\b|\bmap\b|\bset\b/i, icon: 'hash-map' },
  { match: /\bstack\b|\bqueue\b|\bmonotonic\b/i, icon: 'stack' },
];

function patternKeyFromTags(tags: readonly string[]): PatternIconKey | null {
  for (const tagId of tags) {
    const tag = getTag(tagId);
    if (tag.kind !== 'pattern') continue;
    const key = hasOwn(TAG_ICON, tagId) ? TAG_ICON[tagId] : undefined;
    if (key) return key;
  }
  return null;
}

function structureKeyFromTags(tags: readonly string[]): PatternIconKey | null {
  for (const tagId of tags) {
    const key = hasOwn(TAG_ICON, tagId) ? TAG_ICON[tagId] : undefined;
    if (key) return key;
  }
  return null;
}

/** Familiar Lucide icon for a catalog problem — pattern tags, title cues, then structure. */
export function problemIconFor(
  item: { tags: readonly string[]; title: string },
  briefPattern?: string | null,
): LucideIcon {
  const fromPatternTags = patternKeyFromTags(item.tags);
  if (fromPatternTags) return patternQuestIcon(fromPatternTags);

  for (const { match, icon } of TITLE_ICON) {
    if (match.test(item.title)) return icon;
  }

  for (const { match, icon } of TITLE_PATTERN_ICON) {
    if (match.test(item.title)) return patternQuestIcon(icon);
  }

  const fromBrief = briefPattern ? patternIconKeyFromLabel(briefPattern) : null;
  if (fromBrief) return patternQuestIcon(fromBrief);

  const fromStructure = structureKeyFromTags(item.tags);
  if (fromStructure) return patternQuestIcon(fromStructure);

  return Code2Icon;
}
