import { lazy, Suspense, useId, useState } from 'react';
import { ShieldAlertIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useProgressMistakes } from '@/store/persistence';
import { DashboardMistakesPanel } from './DashboardMistakesPanel';

const SpacedMistakeJournalSection = lazy(() =>
  import('./SpacedMistakeJournalSection').then((m) => ({
    default: m.SpacedMistakeJournalSection,
  })),
);

type MistakeTab = 'journal' | 'checkpoints';

export interface UnifiedMistakesCardProps {
  readonly onOpenProblem: (id: string) => void;
}

/**
 * Unifies the spaced Mistake Journal and local Checkpoint Misses into one
 * organized tabbed card so the dashboard stays crisp without stacked walls.
 */
export function UnifiedMistakesCard({ onOpenProblem }: UnifiedMistakesCardProps) {
  const localMistakes = useProgressMistakes();
  const [tab, setTab] = useState<MistakeTab>(() =>
    localMistakes.length > 0 ? 'checkpoints' : 'journal',
  );
  const tabsId = useId();

  return (
    <section
      data-testid="unified-mistakes-card"
      aria-label="Mistake elimination lab"
      className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlertIcon className="size-4 text-warn" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-ink">Mistake Elimination Lab</h3>
        </div>
        <div
          role="tablist"
          aria-label="Mistake source view"
          className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel2/70 p-0.5"
        >
          <button
            id={`${tabsId}-journal`}
            role="tab"
            type="button"
            tabIndex={tab === 'journal' ? 0 : -1}
            aria-selected={tab === 'journal'}
            onClick={() => setTab('journal')}
            className={cn(
              'rounded px-2 py-1 text-xs font-medium transition-colors',
              tab === 'journal' ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
            )}
          >
            Spaced Journal
          </button>
          <button
            id={`${tabsId}-checkpoints`}
            role="tab"
            type="button"
            tabIndex={tab === 'checkpoints' ? 0 : -1}
            aria-selected={tab === 'checkpoints'}
            onClick={() => setTab('checkpoints')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors',
              tab === 'checkpoints' ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
            )}
          >
            <span>Checkpoint Misses</span>
            {localMistakes.length > 0 ? (
              <span className="font-mono text-xs tabular-nums text-warn">
                {localMistakes.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {tab === 'journal' ? (
        <Suspense
          fallback={
            <p className="text-xs text-ink3" role="status">
              Loading spaced mistake journal…
            </p>
          }
        >
          <SpacedMistakeJournalSection onOpenProblem={onOpenProblem} />
        </Suspense>
      ) : localMistakes.length > 0 ? (
        <DashboardMistakesPanel onOpenProblem={onOpenProblem} />
      ) : (
        <p className="m-0 rounded-md border border-edge bg-panel2/40 px-3 py-2.5 text-xs text-ink2">
          No unresolved checkpoint misses. Any wrong checkpoint answers appear here for fast review.
        </p>
      )}
    </section>
  );
}
