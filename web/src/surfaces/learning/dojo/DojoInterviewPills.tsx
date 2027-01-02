import { FlameIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { DojoGameMeta } from '@/content/dojo/dojoRegistry';
import type { DojoGameStats } from './useDojoHubStats';

/**
 * The 15 highest-yield algorithm pattern games for technical interviews — eliminates
 * choice paralysis when a candidate has 2–4 weeks before an onsite loop.
 */
export const INTERVIEW_ESSENTIAL_15_IDS: ReadonlySet<string> = new Set([
  'two-pointers',
  'sliding-window',
  'binary-search',
  'hash-map',
  'prefix-sum',
  'mono-stack',
  'linked-list',
  'tree-walk',
  'bfs-flood',
  'toposort',
  'union-find',
  'heap',
  'greedy-intervals',
  'backtrack',
  'dp-coins',
]);

export type DojoInterviewLens = 'all' | 'essential-15' | 'weak-spots';

export function filterDojoByInterviewLens(
  games: readonly DojoGameMeta[],
  lens: DojoInterviewLens,
  statsLookup: (game: DojoGameMeta) => DojoGameStats,
): readonly DojoGameMeta[] {
  if (lens === 'essential-15') {
    return games.filter((g) => INTERVIEW_ESSENTIAL_15_IDS.has(g.id));
  }
  if (lens === 'weak-spots') {
    return games.filter((g) => {
      const st = statsLookup(g);
      return INTERVIEW_ESSENTIAL_15_IDS.has(g.id) && !st.mastered;
    });
  }
  return games;
}

export interface DojoInterviewPillsProps {
  readonly lens: DojoInterviewLens;
  readonly essentialCount: number;
  readonly unmasteredEssentialCount: number;
  readonly onChange: (next: DojoInterviewLens) => void;
}

export function DojoInterviewPills({
  lens,
  essentialCount,
  unmasteredEssentialCount,
  onChange,
}: DojoInterviewPillsProps) {
  return (
    <div
      role="group"
      aria-label="Interview focus filter"
      data-testid="dojo-interview-pills"
      className="flex flex-wrap items-center gap-1.5"
    >
      <button
        tabIndex={0}
        type="button"
        aria-pressed={lens === 'all'}
        onClick={() => onChange('all')}
        className={cn(
          'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
          lens === 'all'
            ? 'border-accent bg-accent-bg font-semibold text-accent'
            : 'border-edge bg-panel text-ink2 hover:text-ink',
        )}
      >
        All games
      </button>
      <button
        tabIndex={0}
        type="button"
        aria-pressed={lens === 'essential-15'}
        data-testid="dojo-essential-15-btn"
        onClick={() => onChange(lens === 'essential-15' ? 'all' : 'essential-15')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
          lens === 'essential-15'
            ? 'border-accent bg-accent-bg font-semibold text-accent'
            : 'border-edge bg-panel text-ink2 hover:text-ink',
        )}
      >
        <SparklesIcon className="size-3.5" aria-hidden="true" />
        <span>Interview Essential ({essentialCount})</span>
      </button>
      {unmasteredEssentialCount > 0 ? (
        <button
          tabIndex={0}
          type="button"
          aria-pressed={lens === 'weak-spots'}
          data-testid="dojo-weak-spots-btn"
          onClick={() => onChange(lens === 'weak-spots' ? 'all' : 'weak-spots')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
            lens === 'weak-spots'
              ? 'border-warn/45 bg-warnbg font-semibold text-warn'
              : 'border-edge bg-panel text-ink2 hover:text-ink',
          )}
        >
          <FlameIcon className="size-3.5" aria-hidden="true" />
          <span>Focus Unmastered ({unmasteredEssentialCount})</span>
        </button>
      ) : null}
    </div>
  );
}
