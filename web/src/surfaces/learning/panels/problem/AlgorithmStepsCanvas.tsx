import { memo, useMemo, type ComponentType } from 'react';
import type { Frame, PluginViewProps, ProblemPlugin } from '@/core';
import { problemContentIdForItem } from '@/content/catalog';
import { diffFrameStates } from '@/lib/canvas/frameDiff';
import { useCanvasFrame, useCanvasStatic, VizFitBox } from '@/surfaces/collaboration/canvas';
import { ErrorBoundary } from '../../../../shell/ErrorBoundary';
import { StepGalleryControls } from './StepGalleryControls';
import { TwoSumStepsCanvas } from './TwoSumStepsCanvas';
import { useStepGallery } from './useStepGallery';
import './two-sum-steps.css';
import './algorithm-steps.css';
import { isRecord } from '@/lib/utils/isRecord';
import { memoizePure } from '@/lib/utils/pureMemo';

const TWO_SUM_ID = 'prep-arrays-two-sum';

function stateRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? (value as Record<string, unknown>) : undefined;
}

const formatMoveType = memoizePure((type: string): string => {
  const label = type.trim().replace(/[_-]+/g, ' ').toLowerCase();
  return label ? label.replace(/^./, (letter) => letter.toUpperCase()) : 'Step';
});

const FrozenStepPhoto = memo(function FrozenStepPhoto({
  frame,
  index,
  total,
  inputId,
  plugin,
  changedKeys,
  previousFrame,
}: {
  readonly frame: Frame;
  readonly index: number;
  readonly total: number;
  readonly inputId: string;
  readonly plugin: ProblemPlugin<any, any>;
  readonly changedKeys: readonly string[];
  readonly previousFrame: Frame | null;
}) {
  const View = plugin.View as ComponentType<PluginViewProps<any>>;
  const moveLabel = formatMoveType(frame.move.type);
  const resetKey = `${plugin.meta.id}:${inputId}:${index}`;
  const selfFit = Boolean(plugin.meta.selfFitCanvas);
  const note = frame.move.note.trim() || frame.move.caption.trim();
  const view = (
    <ErrorBoundary
      resetKey={`${resetKey}:canvas`}
      label={`${plugin.meta.id} step ${index + 1}`}
      fallback={<span className="algorithm-step__fallback">Canvas unavailable</span>}
    >
      <View
        frame={frame}
        previousFrame={previousFrame}
        selectedNode={null}
        changedKeys={changedKeys}
      />
    </ErrorBoundary>
  );

  return (
    <article
      className={`two-sum-step algorithm-step algorithm-step--photo ${
        selfFit ? 'algorithm-step--canvas' : 'algorithm-step--standard'
      }`}
      data-move={frame.move.type.toLowerCase()}
      aria-label={`Step ${index + 1} of ${total}: ${moveLabel}`}
      title={frame.move.caption || frame.move.note}
    >
      <header className="algorithm-step__photo-header">
        <span className="two-sum-step__number">{index + 1}</span>
        <code>{moveLabel}</code>
        {note ? <p className="algorithm-step__photo-note">{note}</p> : null}
      </header>
      <div className="algorithm-step__visual algorithm-step__visual--photo">
        {selfFit ? (
          <div className="algorithm-step__self-fit">{view}</div>
        ) : (
          <VizFitBox
            className="algorithm-step__fit viz-board-col viz-board-col--fit viz-board-col--canvas"
            remeasureKey={resetKey}
          >
            {view}
          </VizFitBox>
        )}
      </div>
    </article>
  );
});

const GenericAlgorithmStepsCanvas = memo(function GenericAlgorithmStepsCanvas() {
  const { plugin, inputId } = useCanvasStatic();
  const { frames } = useCanvasFrame();
  const { rootRef, index, setIndex, rangeLabel } = useStepGallery(frames.length);
  const frame = frames[index];
  const previous = frames[index - 1];
  const changedKeys = useMemo(
    () => (frame ? diffFrameStates(stateRecord(previous?.state), stateRecord(frame.state)) : []),
    [frame, previous],
  );

  return (
    <section
      ref={rootRef}
      className="two-sum-steps algorithm-steps two-sum-steps--browser"
      data-step-window=""
      tabIndex={0}
      aria-label={`${plugin.meta.title} steps`}
      aria-roledescription="gallery"
      onPointerDownCapture={(event) => {
        if (event.button !== 0) return;
        rootRef.current?.focus({ preventScroll: true });
      }}
    >
      <div className="two-sum-steps__stage nowheel nodrag">
        {frame ? (
          <FrozenStepPhoto
            key={`${inputId}-${index}`}
            frame={frame}
            index={index}
            total={frames.length}
            inputId={inputId}
            plugin={plugin}
            changedKeys={changedKeys}
            previousFrame={previous ?? null}
          />
        ) : null}
      </div>
      <StepGalleryControls
        total={frames.length}
        index={index}
        rangeLabel={rangeLabel}
        onChange={setIndex}
      />
    </section>
  );
});

export const AlgorithmStepsCanvas = memo(function AlgorithmStepsCanvas() {
  const { item, plugin } = useCanvasStatic();
  const problemId = problemContentIdForItem(item) || plugin.meta.id || item.id;
  return problemId === TWO_SUM_ID ? <TwoSumStepsCanvas /> : <GenericAlgorithmStepsCanvas />;
});
