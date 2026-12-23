import { CompassIcon } from 'lucide-react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { FLAGSHIP_SHEETS } from '@/content/flagshipSheets';
import { cn } from '@/lib/utils/cn';
import { STUDY_LIST_COLORS, type StudyList } from '@/store/persistence/studyLists';
import type { GalleryFacets } from '@/store/study/studioGalleryFacets';
import { DailyChallengeStrip } from '@/surfaces/learning/learn/marks/DailyChallengeStrip';

export interface StudioLibraryDiscoveryHeaderProps {
  facets: GalleryFacets;
  solvedIds: ReadonlySet<string>;
  studyLists: readonly StudyList[];
  isPracticeBlocked: (itemId: string) => boolean;
  onOpenProblem: (itemId: string) => void;
  onSelectSheet: (sheetId: string | null) => void;
  onSelectList: (listId: string | null) => void;
}

export function StudioLibraryDiscoveryHeader({
  facets,
  solvedIds,
  studyLists,
  isPracticeBlocked,
  onOpenProblem,
  onSelectSheet,
  onSelectList,
}: StudioLibraryDiscoveryHeaderProps) {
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
              <span className="font-mono text-[10px] tabular-nums text-ink3">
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
              <span className="font-mono text-[10px] tabular-nums text-ink3">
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
    </div>
  );
}
