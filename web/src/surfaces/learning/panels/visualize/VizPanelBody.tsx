import { useMemo, useRef, useState } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { ErrorBoundary } from '../../../../shell/ErrorBoundary';
import { FlipFrame } from '@/components/shared/FlipFrame';
import { BigOPanelBody } from './BigOPanelBody';
import { Transport } from '../shared/Transport';
import { useHighlightFrameChanges } from '../shared/highlightFrameChanges';

import { isConceptCourse } from '@/lib/canvas/conceptCourse';
import {
  useCanvasFrame,
  useCanvasStatic,
  ControlsAccordion,
  nodeText,
  VizFitBox,
} from '@/surfaces/collaboration/canvas';
import { useCanvasFrameFollow } from '@/surfaces/collaboration/collab/sync/useCanvasFrameFollow';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import { studioViewOwnsFit, viewSizesItself } from './vizPanelFit';
import { footprintFrameIndices } from '@/lib/canvas/vizFitMeasure';
import type { VizFitFootprint } from '@/components/shared/vizFit';

const NO_CHANGED_KEYS: readonly string[] = [];
const noSelect = () => {};

/**
 * Counts the recorded runs (frames arrays) this panel has shown, for the fit's
 * footprint key. The fit caches its measurement per instance, so the number only
 * has to change when this panel's frames do.
 */
function useRunNumber(frames: object): number {
  const [run, setRun] = useState({ frames, number: 0 });
  if (run.frames === frames) return run.number;
  const next = { frames, number: run.number + 1 };
  setRun(next);
  return next.number;
}

/**
 * Stacked: the board renders at natural size on the top row, the Controls rail
 * below it. Replay lives in the right sidebar Analysis tab.
 */
export function VizPanelBody({
  nodeId,
  showBigO,
  onBigOOpenChange,
  showTransport = true,
  stretchStage = true,
  maxFitUpscale,
  fitPad,
  showDeltaStrip = true,
  compactView = false,
}: {
  nodeId?: string;
  showBigO?: boolean;
  onBigOOpenChange?: (open: boolean) => void;
  showTransport?: boolean;
  stretchStage?: boolean;
  maxFitUpscale?: number;
  fitPad?: number;
  showDeltaStrip?: boolean;
  /** Forwarded to the plugin's View as `compact` — a code panel is on screen
   *  beside this board (the replay dialog), so raw state-dump text it hand-rolls
   *  is redundant and should stay hidden. */
  compactView?: boolean;
}) {
  const { plugin, inputId, selectedNode, setSelectedNode, item } = useCanvasStatic();
  const { frames, frame, player, changedKeys } = useCanvasFrame();
  const previousFrame = player.index > 0 ? (frames[player.index - 1] ?? null) : null;
  const { mode } = useWorkspaceNavigation();
  useCanvasFrameFollow(nodeId ?? 'viz', !!nodeId && mode === 'visualize');
  const View = plugin.View;
  const inVisualize = mode === 'visualize';
  const conceptCourse = isConceptCourse(item);
  const hybridHidesTransport = useDesignHybridHidesTransport(plugin.meta.designHybrid);
  const isStatic = !!plugin.meta.static || hybridHidesTransport;
  const vizMeasureRef = useRef<HTMLDivElement>(null);
  const showDelta = useHighlightFrameChanges() && changedKeys.length > 0;

  const studioLearn = mode === 'learn';
  // Must win over isStatic/designHybrid — those Views still own fitView / fill
  // the design-board cell; transport hiding is orthogonal to letterboxing.
  const studioSelfFit = studioViewOwnsFit(mode, View, plugin.meta);

  // Every frame of this run, so the fit holds one scale for the whole walk
  // instead of zooming as the board grows or shrinks. Keyed by the frames array
  // itself: a custom input, or another variant with the same frame count, is a
  // new run and must be measured (and its error boundary reset) afresh.
  const selfSizing = viewSizesItself(View, plugin.meta);
  const runNumber = useRunNumber(frames);
  const footprint = useMemo<VizFitFootprint | undefined>(() => {
    if (conceptCourse || isStatic || studioSelfFit || selfSizing) return undefined;
    return {
      key: `${plugin.meta.id}:run${runNumber}:${compactView ? 'compact' : 'full'}`,
      frames: footprintFrameIndices(frames.length).map((i) => (
        <View
          key={i}
          frame={frames[i]!}
          previousFrame={i > 0 ? (frames[i - 1] ?? null) : null}
          onSelectNode={noSelect}
          selectedNode={null}
          changedKeys={NO_CHANGED_KEYS}
          compact={compactView}
        />
      )),
    };
  }, [
    conceptCourse,
    isStatic,
    studioSelfFit,
    selfSizing,
    plugin.meta.id,
    compactView,
    frames,
    runNumber,
    View,
  ]);

  // A self-sizing board holds its zoom across a run, so a new run gets a new board.
  const viewInner = (
    <ErrorBoundary resetKey={`${plugin.meta.id}:${inputId}`} label={plugin.meta.id}>
      <View
        key={selfSizing ? runNumber : undefined}
        frame={frame}
        previousFrame={previousFrame}
        onSelectNode={setSelectedNode}
        selectedNode={selectedNode}
        changedKeys={showDelta ? changedKeys : []}
        compact={compactView}
      />
    </ErrorBoundary>
  );

  const viewEl =
    conceptCourse || isStatic ? (
      viewInner
    ) : (
      <FlipFrame
        frameKey={player.index}
        resetKey={`${plugin.meta.id}:${inputId}`}
        {...(studioSelfFit ? { className: 'h-full min-h-0 min-w-0 flex-1' } : {})}
        {...(plugin.meta.transition ? { transition: plugin.meta.transition } : {})}
      >
        {viewInner}
      </FlipFrame>
    );

  return (
    <div
      className={cn(
        nodeText.base,
        inVisualize && !(isStatic || studioSelfFit)
          ? 'flex flex-col gap-0'
          : 'flex h-full min-h-0 flex-1 flex-col gap-0',
      )}
    >
      {studioSelfFit ? (
        // React Flow / design hybrids fill the mosaic cell; fitView sizes nodes.
        <div className="viz-algorithm-host relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {viewEl}
        </div>
      ) : isStatic ? (
        // Static design diagrams fill the panel — grow with snapFill / resize.
        <div className="viz-design-stage flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {viewEl}
        </div>
      ) : inVisualize ? (
        <div ref={vizMeasureRef} className="viz-panel-stage flex min-w-0 justify-center">
          <VizFitBox
            layout="hug"
            measureRef={vizMeasureRef}
            className="viz-board-col viz-board-col--fit viz-board-col--canvas"
            remeasureKey={`${inputId}-${player.index}-${frame.move.type}`}
            stretchStage={stretchStage}
            {...(maxFitUpscale === undefined ? {} : { maxUpscale: maxFitUpscale })}
            {...(fitPad === undefined ? {} : { fitPad })}
            {...(footprint ? { footprint } : {})}
          >
            {viewEl}
          </VizFitBox>
        </div>
      ) : conceptCourse ? (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className={cn(
              'viz-trace-panel viz-panel-card flex min-h-0 flex-1 flex-col overflow-hidden',
              !studioLearn &&
                'rounded-[calc(var(--radius)-2px)] border border-edge/60 bg-panel2/30 p-2',
            )}
          >
            {viewEl}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            'viz-board-col viz-board-col--fit viz-panel-card relative flex min-h-0 flex-1 flex-col overflow-hidden transition-colors duration-200',
            !studioLearn && 'rounded-[calc(var(--radius)-2px)] border bg-panel2/30',
            !studioLearn &&
              (showDelta ? 'border-accent/50 ring-1 ring-accent/20' : 'border-edge/60'),
          )}
        >
          {showDeltaStrip && showDelta && !plugin.meta.deltaInCanvas && (
            <div className="viz-delta-strip flex shrink-0 flex-wrap gap-1 px-2 pb-0.5 pt-1.5">
              <span className="viz-delta-chip rounded-full border border-accent/40 bg-accentbg/40 px-1.5 py-px font-mono text-[length:var(--fs-tight)] text-accent">
                Δ from previous
              </span>
              {changedKeys.map((key) => (
                <span
                  key={key}
                  className="viz-delta-chip rounded-full border border-accent/40 bg-accentbg/40 px-1.5 py-px font-mono text-[length:var(--fs-tight)] text-accent"
                >
                  Δ {key}
                </span>
              ))}
            </div>
          )}
          <VizFitBox
            remeasureKey={`${inputId}-${player.index}-${frame.move.type}`}
            stretchStage={stretchStage}
            {...(maxFitUpscale === undefined ? {} : { maxUpscale: maxFitUpscale })}
            {...(fitPad === undefined ? {} : { fitPad })}
            {...(footprint ? { footprint } : {})}
          >
            {viewEl}
          </VizFitBox>
        </div>
      )}
      {inVisualize && showBigO && onBigOOpenChange && (
        <ControlsAccordion
          title="Cost · Big-O"
          open={showBigO}
          onOpenChange={onBigOOpenChange}
          className="shrink-0 border-t border-edge/60"
        >
          <div className="ws-scroll max-h-[220px] overflow-auto">
            <BigOPanelBody />
          </div>
        </ControlsAccordion>
      )}
      {!inVisualize && showTransport && !isStatic && mode !== 'learn' && (
        <ControlsAccordion>
          <Transport />
        </ControlsAccordion>
      )}
    </div>
  );
}
