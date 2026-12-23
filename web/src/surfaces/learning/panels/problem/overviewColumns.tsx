import type { ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { VizPanelBody } from '../visualize/VizPanelBody';
import { RecallPane } from '@/surfaces/learning/learn/studio/components/RecallPane';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { TransportBar } from '@/surfaces/collaboration/canvas/ui/TransportBarCore';
import { OverviewViewSwitch, type OverviewView } from './OverviewViewSwitch';
import { useProblemColumnCollapse } from './problemColumnCollapse';
import { StageCaption } from './StageCaption';
import { StudioContentPanel } from './studioSplitLayout';

export function ProblemStatementColumn({
  className,
  toolbar,
  footer,
  children,
}: {
  className?: string | undefined;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const collapse = useProblemColumnCollapse();

  return (
    <aside
      className={cn(
        'problem-statement-column h-full min-h-0 overflow-hidden bg-panel/25',
        className,
      )}
    >
      <div className="problem-statement-column__inner flex h-full min-h-0 flex-col p-1">
        <div className="problem-study-card relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-edge bg-panel/85 p-[var(--studio-pad,var(--pad))] shadow-[var(--shadow-sm)]">
          {collapse && (
            <Tooltip
              label="Collapse problem statement (\)"
              side="left"
              className="absolute right-[var(--gap)] top-[var(--gap)] z-10"
            >
              <button
                tabIndex={0}
                type="button"
                onClick={collapse.onCollapse}
                aria-label="Collapse problem statement (\)"
                className="problem-collapse-btn grid h-[var(--row)] w-[var(--row)] place-items-center rounded-md border border-edge bg-panel2 text-ink3 transition-colors hover:border-accent/40 hover:bg-panel2 hover:text-ink"
              >
                <ChevronDownIcon className="h-3.5 w-3.5 -rotate-90" />
              </button>
            </Tooltip>
          )}
          <div className="problem-study-card__body ws-scroll nowheel flex min-h-0 flex-1 flex-col overflow-y-auto pt-1">
            {children}
          </div>
          {toolbar}
          {footer}
        </div>
      </div>
    </aside>
  );
}

export function OverviewProblemColumn({
  className,
  view,
  onView,
  canToggle,
  boardLabel,
  children,
}: {
  className?: string;
  view: OverviewView;
  onView: (view: OverviewView) => void;
  canToggle: boolean;
  boardLabel?: string;
  children: ReactNode;
}) {
  return (
    <ProblemStatementColumn
      className={className}
      toolbar={
        <OverviewViewSwitch
          view={view}
          onView={onView}
          canToggle={canToggle}
          {...(boardLabel !== undefined ? { boardLabel } : {})}
          className="mt-2 shrink-0"
        />
      }
    >
      {children}
    </ProblemStatementColumn>
  );
}

function OverviewAnimateColumn() {
  const { plugin } = useCanvasStatic();
  const isStatic = !!plugin.meta.static;
  return (
    <StudioContentPanel>
      <StageCaption />
      <div className="overview-content-column overview-content-column--animate ws-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <VizPanelBody showTransport={false} />
      </div>
      {!isStatic && (
        <aside className="overview-transport-strip flex shrink-0 justify-center border-t border-edge bg-panel/85 px-2 py-1.5 backdrop-blur">
          <TransportBar />
        </aside>
      )}
    </StudioContentPanel>
  );
}

function OverviewRecallColumn() {
  return (
    <StudioContentPanel>
      <RecallPane className="min-h-0 flex-1" />
    </StudioContentPanel>
  );
}

export function OverviewContentColumn({ showViz }: { showViz: boolean }) {
  return showViz ? <OverviewAnimateColumn /> : <OverviewRecallColumn />;
}
