import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { ResizablePanels } from '@/components/shared/ResizablePanels';
import {
  OVERVIEW_PROBLEM_CONCEPT_DEFAULT,
  OVERVIEW_PROBLEM_CONCEPT_MAX,
  OVERVIEW_PROBLEM_DEFAULT,
  OVERVIEW_PROBLEM_MAX,
  OVERVIEW_PROBLEM_MIN,
} from '@/lib/editor/resizeSplit';
import { useOverviewLayoutPrefs } from '@/store/user-prefs/overviewLayoutPrefs';
import { conceptOverviewProblemPct, isConceptCourse } from '@/lib/canvas/conceptCourse';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  ProblemCollapsedRail,
  ProblemColumnCollapseProvider,
  PROBLEM_COLUMN_RAIL_W,
} from './problemColumnCollapse';

/** Resizable problem | content columns shared by Overview, Quiz, and Play. */
export function StudioSplitLayout({ problem, second }: { problem: ReactNode; second: ReactNode }) {
  const isMobile = useIsMobile();
  const { item } = useCanvasStatic();
  const conceptCourse = isConceptCourse(item);
  const [layout, setLayout] = useOverviewLayoutPrefs();
  const problemSplit = conceptCourse
    ? conceptOverviewProblemPct(layout.problemPct)
    : layout.problemPct;
  const collapsed = layout.problemCollapsed;
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isEditableTarget(e.target)) return;
      // A dialog open over the studio owns the keyboard (same rule as the canvas
      // shortcuts) — unless the studio itself lives in that dialog.
      const modal = e.target instanceof Element ? e.target.closest('[aria-modal="true"]') : null;
      if (modal && !(rootRef.current && modal.contains(rootRef.current))) return;
      if (e.key !== '\\' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      setLayout({ problemCollapsed: !collapsed });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collapsed, isMobile, setLayout]);

  if (isMobile) {
    return (
      <div className="studio-split-layout studio-split-layout--mobile flex min-h-0 flex-1 flex-col overflow-clip">
        {problem}
        <SecondColumn>{second}</SecondColumn>
      </div>
    );
  }

  return (
    <ProblemColumnCollapseProvider onCollapse={() => setLayout({ problemCollapsed: true })}>
      <div
        ref={rootRef}
        className="studio-split-layout studio-split-layout--desktop flex min-h-0 flex-1 flex-col overflow-clip"
      >
        <ResizablePanels
          direction="horizontal"
          splitPct={problemSplit}
          onSplitPctChange={(problemPct) => setLayout({ problemPct })}
          minPct={OVERVIEW_PROBLEM_MIN}
          maxPct={conceptCourse ? OVERVIEW_PROBLEM_CONCEPT_MAX : OVERVIEW_PROBLEM_MAX}
          defaultPct={conceptCourse ? OVERVIEW_PROBLEM_CONCEPT_DEFAULT : OVERVIEW_PROBLEM_DEFAULT}
          disabled={collapsed}
          {...(collapsed ? { firstWidthPx: PROBLEM_COLUMN_RAIL_W } : {})}
          firstClassName="studio-problem-pane"
          className="min-h-0 flex-1"
          first={
            collapsed ? (
              <ProblemCollapsedRail onExpand={() => setLayout({ problemCollapsed: false })} />
            ) : (
              problem
            )
          }
          second={<SecondColumn>{second}</SecondColumn>}
        />
      </div>
    </ProblemColumnCollapseProvider>
  );
}

function SecondColumn({ children }: { children: ReactNode }) {
  return (
    <div className="studio-split-second flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
      {/* overflow-clip (not auto): children like DesignBoard fill the band height. */}
      <div className="studio-split-second__body flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
        {children}
      </div>
    </div>
  );
}

export function StudioContentPanel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="studio-content-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
      <div className="studio-content-panel__inner flex min-h-0 flex-1 flex-col overflow-clip p-1">
        <div
          className={cn(
            'studio-content-card flex min-h-0 flex-1 flex-col overflow-clip rounded-lg border border-edge bg-panel/85 shadow-[var(--shadow-sm)]',
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
