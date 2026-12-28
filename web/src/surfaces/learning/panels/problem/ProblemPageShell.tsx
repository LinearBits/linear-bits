import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { memo, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { ProblemPanelBody } from '@/surfaces/learning/panels/problem/ProblemPanelBody';
import {
  OverviewContentColumn,
  OverviewProblemColumn,
} from '@/surfaces/learning/panels/problem/overviewColumns';
import { StudioSplitLayout } from '@/surfaces/learning/panels/problem/studioSplitLayout';
import { useOverviewView } from '@/surfaces/learning/panels/problem/useOverviewView';
import { useCodeStudioContent } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';

export const ProblemPageShell = memo(function ProblemPageShell({
  hasAnimation,
}: {
  hasAnimation: boolean;
}) {
  const { item, plugin } = useCanvasStatic();
  const isMobile = useIsMobile();
  const { reference, variants } = useCodeStudioContent();
  const isStatic = !!plugin?.meta?.static;
  const hasSource = !!reference || (variants?.length ?? 0) > 0;
  const hasBoard = hasAnimation || isStatic;
  const [rawView, setView] = useOverviewView(item.id);
  const view = hasBoard ? (hasSource ? rawView : 'animate') : hasSource ? 'recall' : 'animate';
  const canToggle = hasBoard && hasSource;
  const showViz = view === 'animate';
  const [pickedMobileTab, setMobileTab] = useState<'statement' | 'visualize' | 'code'>('statement');
  // The page stays mounted across a prefetched problem switch, so a pick made
  // on the last problem can name a tab this one does not offer.
  const mobileTab =
    (pickedMobileTab === 'visualize' && !hasBoard) || (pickedMobileTab === 'code' && !hasSource)
      ? 'statement'
      : pickedMobileTab;

  if (isMobile) {
    return (
      <>
        <div
          role="tablist"
          aria-label="Problem views"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
          className="flex shrink-0 items-center gap-1 border-b border-edge bg-panel/85 px-3 py-1.5 backdrop-blur"
        >
          <button
            tabIndex={mobileTab === 'statement' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={mobileTab === 'statement'}
            onClick={() => setMobileTab('statement')}
            className={cn(
              'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
              mobileTab === 'statement'
                ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                : 'text-ink3 hover:bg-panel2 hover:text-ink',
            )}
          >
            Statement
          </button>
          {hasBoard ? (
            <button
              tabIndex={mobileTab === 'visualize' ? 0 : -1}
              type="button"
              role="tab"
              aria-selected={mobileTab === 'visualize'}
              onClick={() => setMobileTab('visualize')}
              className={cn(
                'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
                mobileTab === 'visualize'
                  ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                  : 'text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              {isStatic ? 'Design' : 'Visualize'}
            </button>
          ) : null}
          {hasSource ? (
            <button
              tabIndex={mobileTab === 'code' ? 0 : -1}
              type="button"
              role="tab"
              aria-selected={mobileTab === 'code'}
              onClick={() => setMobileTab('code')}
              className={cn(
                'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
                mobileTab === 'code'
                  ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                  : 'text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              Code & Recall
            </button>
          ) : null}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {mobileTab === 'statement' ? (
            <OverviewProblemColumn
              className="h-full min-h-0 w-full"
              view={view}
              onView={setView}
              canToggle={false}
              boardLabel={isStatic ? 'Design' : 'Animate'}
            >
              <ProblemPanelBody briefArt="illustration" />
            </OverviewProblemColumn>
          ) : mobileTab === 'visualize' ? (
            <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
              <OverviewContentColumn showViz={true} />
            </div>
          ) : (
            <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
              <OverviewContentColumn showViz={false} />
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <StudioSplitLayout
      problem={
        <OverviewProblemColumn
          className={cn(isMobile && 'max-h-[min(40vh,50%)] min-h-0 border-b border-edge')}
          view={view}
          onView={setView}
          canToggle={canToggle}
          boardLabel={isStatic ? 'Design' : 'Animate'}
        >
          <ProblemPanelBody briefArt="illustration" />
        </OverviewProblemColumn>
      }
      second={<OverviewContentColumn showViz={showViz} />}
    />
  );
});
