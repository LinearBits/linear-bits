import {
  ArrowDownUp,
  ArrowUpDown,
  Binary,
  Calculator,
  Combine,
  GitBranch,
  GitFork,
  Grid3x3,
  Hash,
  Layers,
  Link2,
  List,
  ListOrdered,
  MoveHorizontal,
  Network,
  RectangleHorizontal,
  Repeat,
  Route,
  Search,
  Sigma,
  Table2,
  TreeDeciduous,
  TrendingUp,
  Undo2,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { PatternIconKey } from './types';

const ICONS: Record<PatternIconKey, LucideIcon> = {
  bfs: Network,
  dfs: GitBranch,
  'binary-search': Search,
  'two-pointers': MoveHorizontal,
  'sliding-window': RectangleHorizontal,
  sorting: ArrowUpDown,
  dp: Table2,
  greedy: TrendingUp,
  backtracking: Undo2,
  'union-find': Link2,
  heap: Layers,
  stack: Layers,
  queue: ListOrdered,
  'hash-map': Hash,
  trie: GitFork,
  tree: TreeDeciduous,
  bitmask: Binary,
  'prefix-sum': Sigma,
  math: Calculator,
  intervals: ArrowDownUp,
  topo: ArrowDownUp,
  dijkstra: Route,
  combo: Combine,
  recursion: Repeat,
  'linked-list': List,
  matrix: Grid3x3,
  stream: Waves,
};

const LABEL_ICON_ALIASES: Array<{ match: RegExp; icon: PatternIconKey }> = [
  { match: /\bbfs\b/i, icon: 'bfs' },
  { match: /\bdfs\b/i, icon: 'dfs' },
  { match: /binary search|patience/i, icon: 'binary-search' },
  { match: /two[- ]pointers?/i, icon: 'two-pointers' },
  { match: /sliding window|window/i, icon: 'sliding-window' },
  { match: /\bdp\b|dynamic|knapsack|kadane|memo/i, icon: 'dp' },
  { match: /union[- ]?find|dsu/i, icon: 'union-find' },
  { match: /\bheap\b|priority/i, icon: 'heap' },
  { match: /\bstack\b|monotonic/i, icon: 'stack' },
  { match: /\bqueue\b|deque/i, icon: 'queue' },
  { match: /hash|map\b/i, icon: 'hash-map' },
  { match: /\btrie\b/i, icon: 'trie' },
  { match: /bitmask|bit\b/i, icon: 'bitmask' },
  { match: /prefix/i, icon: 'prefix-sum' },
  { match: /dijkstra/i, icon: 'dijkstra' },
  { match: /topo/i, icon: 'topo' },
  { match: /backtrack/i, icon: 'backtracking' },
  { match: /greedy/i, icon: 'greedy' },
  { match: /sort/i, icon: 'sorting' },
  { match: /interval/i, icon: 'intervals' },
];

export function patternQuestIcon(key: PatternIconKey): LucideIcon {
  return ICONS[key];
}

export function patternIconKeyFromLabel(label: string): PatternIconKey | null {
  const hit = LABEL_ICON_ALIASES.find((entry) => entry.match.test(label));
  return hit?.icon ?? null;
}

/** Infer up to two icon keys from a combo label like "BFS + bitmask". */
export function comboIconKeys(label: string, fallback: PatternIconKey = 'combo'): PatternIconKey[] {
  const parts = label
    .split(/\s*\+\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return [fallback];
  const keys: PatternIconKey[] = [];
  for (const part of parts.slice(0, 2)) {
    const hit = LABEL_ICON_ALIASES.find((a) => a.match.test(part));
    keys.push(hit?.icon ?? fallback);
  }
  return keys.length ? keys : [fallback];
}

export function PatternQuestIcon({
  icon,
  label,
  className,
  size = 16,
}: {
  icon: PatternIconKey;
  /** When set and icon is combo (or label has "+"), render a dual glyph. */
  label?: string;
  className?: string;
  size?: number;
}) {
  const dual =
    label && (icon === 'combo' || label.includes(' + ') || label.includes('+'))
      ? comboIconKeys(label, icon)
      : [icon];

  if (dual.length >= 2 && dual[0] !== dual[1]) {
    const A = ICONS[dual[0]!];
    const B = ICONS[dual[1]!];
    const half = Math.max(10, Math.round(size * 0.72));
    return (
      <span
        className={className}
        aria-hidden
        style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
      >
        <A size={half} />
        <span style={{ opacity: 0.45, fontSize: half * 0.7, lineHeight: 1 }}>+</span>
        <B size={half} />
      </span>
    );
  }

  const Icon = ICONS[icon];
  return <Icon className={className} size={size} aria-hidden />;
}
