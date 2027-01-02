import { useMemo } from 'react';
import {
  CompassIcon,
  EyeOffIcon,
  FileCode2Icon,
  FlagIcon,
  ShuffleIcon,
  SparklesIcon,
} from 'lucide-react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { FLAGSHIP_SHEETS } from '@/content/flagshipSheets';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import {
  countNeedsAttention,
  useProblemConfidenceMap,
} from '@/store/persistence/problemConfidence';
import { STUDY_LIST_COLORS, type StudyList } from '@/store/persistence/studyLists';
import type { GalleryFacets } from '@/store/study/studioGalleryFacets';
import { DailyChallengeStrip } from '@/surfaces/learning/learn/marks/DailyChallengeStrip';

export interface StudioLibraryDiscoveryHeaderProps {
  facets: GalleryFacets;
  solvedIds: ReadonlySet<string>;
  studyLists: readonly StudyList[];
  isPracticeBlocked: (itemId: string) => boolean;
  onOpenProblem: (itemId: string) => void;
  onFacetsChange: (updater: (cur: GalleryFacets) => GalleryFacets) => void;
  blindMode?: boolean;
  onToggleBlindMode?: () => void;
  onStartBlindMock?: () => void;
}

export function StudioLibraryDiscoveryHeader({
  facets,
  solvedIds,
  studyLists,
  isPracticeBlocked,
  onOpenProblem,
  onFacetsChange,
  blindMode = false,
  onToggleBlindMode,
  onStartBlindMock,
}: StudioLibraryDiscoveryHeaderProps) {
  const onSelectSheet = (sheetId: string | null) =>
    onFacetsChange((cur) => ({ ...cur, sheet: sheetId, listId: null }));
  const onSelectList = (listId: string | null) =>
    onFacetsChange((cur) => ({ ...cur, listId, sheet: null }));
  const onFilterUnsolvedMediums = () =>
    onFacetsChange((cur) =>
      cur.difficulty === 'Medium' && cur.status === 'todo'
        ? { ...cur, difficulty: null, status: 'all' }
        : { ...cur, difficulty: 'Medium', status: 'todo' },
    );
  const runtime = useAppRuntime();
  const confidenceMap = useProblemConfidenceMap();
  const attention = useMemo(() => countNeedsAttention(confidenceMap), [confidenceMap]);
  const nextFlaggedId = useMemo(() => {
    for (const level of ['tricky-edge', 'revisit', 'shaky'] as const) {
      const match = Object.entries(confidenceMap).find(([, entry]) => entry.level === level);
      if (match && !isPracticeBlocked(match[0])) return match[0];
    }
    return null;
  }, [confidenceMap, isPracticeBlocked]);

  const unsolvedMediumActive = facets.difficulty === 'Medium' && facets.status === 'todo';

  return (
    <div className="space-y-2 border-b border-edge bg-studio px-3 py-2.5">
      <DailyChallengeStrip
        onOpenProblem={onOpenProblem}
        isPracticeBlocked={isPracticeBlocked}
        compact
      />
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Flagship sheets and quick lists"
        data-testid="library-sheet-bar"
      >
        <button
          tabIndex={0}
          type="button"
          aria-pressed={!facets.sheet && !facets.listId}
          onClick={() => {
            onSelectSheet(null);
            onSelectList(null);
          }}
          className={cn(
            'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
            !facets.sheet && !facets.listId
              ? 'border-accent bg-accent/12 text-ink'
              : 'border-edge bg-panel text-ink2 hover:border-accent/40 hover:text-ink',
          )}
        >
          All problems
        </button>
        {FLAGSHIP_SHEETS.map((sheet) => {
          const active = facets.sheet === sheet.id;
          const solvedInSheet = sheet.itemIds.filter((id) => solvedIds.has(id)).length;
          return (
            <button
              tabIndex={0}
              key={sheet.id}
              type="button"
              aria-pressed={active}
              data-testid={`library-sheet-pill-${sheet.id}`}
              onClick={() => onSelectSheet(active ? null : sheet.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                active
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/40 hover:text-ink',
              )}
              title={sheet.tagline}
            >
              <span>{sheet.shortLabel}</span>
              <span className="font-mono text-xs tabular-nums text-ink3">
                {solvedInSheet}/{sheet.itemIds.length}
              </span>
            </button>
          );
        })}
        {studyLists.slice(0, 3).map((list) => {
          const active = facets.listId === list.id;
          const dot = STUDY_LIST_COLORS.find((c) => c.id === list.color)?.dot ?? '#3b82f6';
          return (
            <button
              tabIndex={0}
              key={list.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectList(active ? null : list.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                active
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/40 hover:text-ink',
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: dot }}
                aria-hidden="true"
              />
              <span className="max-w-[120px] truncate">{list.title}</span>
              <span className="font-mono text-xs tabular-nums text-ink3">
                {list.itemIds.length}
              </span>
            </button>
          );
        })}
        <button
          tabIndex={0}
          type="button"
          onClick={() => navigateToAppUrl('/learn/map?view=roadmap')}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/8 px-2.5 py-1 text-xs font-semibold text-accent transition hover:bg-accent/15"
        >
          <CompassIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Skill Roadmap
        </button>
      </div>

      {/* Interview Quick-Action Bar */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Interview quick filters and actions"
        data-testid="library-interview-bar"
      >
        {onStartBlindMock ? (
          <button
            tabIndex={0}
            type="button"
            data-testid="library-blind-mock-btn"
            onClick={onStartBlindMock}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-solid px-2.5 py-1 text-xs font-semibold text-primary-solid-foreground transition-[background-color,transform] duration-150 hover:bg-primary-solid-hover active:scale-[0.98]"
          >
            <ShuffleIcon className="size-3.5" aria-hidden="true" />
            <span>Start Blind Mock</span>
          </button>
        ) : null}

        {onToggleBlindMode ? (
          <button
            tabIndex={0}
            type="button"
            aria-pressed={blindMode}
            onClick={onToggleBlindMode}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
              blindMode
                ? 'border-accent bg-accent-bg text-accent'
                : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
            )}
          >
            <EyeOffIcon className="size-3.5" aria-hidden="true" />
            <span>{blindMode ? 'Blind Mode On' : 'Hide Tags (Blind)'}</span>
          </button>
        ) : null}

        <button
          tabIndex={0}
          type="button"
          aria-pressed={unsolvedMediumActive}
          onClick={onFilterUnsolvedMediums}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
            unsolvedMediumActive
              ? 'border-warn/40 bg-warnbg text-warn'
              : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
          )}
        >
          <SparklesIcon className="size-3.5" aria-hidden="true" />
          <span>Unsolved Mediums</span>
        </button>

        {nextFlaggedId && attention.totalFlagged > 0 ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => onOpenProblem(nextFlaggedId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-bad/30 bg-badbg px-2.5 py-1 text-xs font-medium text-bad transition-colors hover:border-bad"
          >
            <FlagIcon className="size-3.5" aria-hidden="true" />
            <span>Drill Flagged ({attention.totalFlagged})</span>
          </button>
        ) : null}

        <button
          tabIndex={0}
          type="button"
          data-testid="library-paste-code-btn"
          onClick={() => openQuickScratch({ initialType: 'code' }, runtime)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel px-2.5 py-1 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
        >
          <FileCode2Icon className="size-3.5" aria-hidden="true" />
          <span>Paste &amp; Test Solution</span>
        </button>

        <button
          tabIndex={0}
          type="button"
          onClick={() => navigateToAppUrl('/learn/map?view=flowchart')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel px-2.5 py-1 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
        >
          <span>Pattern Flowchart</span>
        </button>
      </div>
    </div>
  );
}
