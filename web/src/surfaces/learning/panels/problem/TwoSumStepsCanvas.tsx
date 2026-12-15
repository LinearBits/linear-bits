import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { StepGalleryControls } from './StepGalleryControls';
import { useStepGallery } from './useStepGallery';
import './two-sum-steps.css';
import './algorithm-steps.css';

interface TwoSumStepState {
  readonly nums: readonly number[];
  readonly target: number;
  readonly i: number | null;
  readonly need: number | null;
  readonly seen: readonly (readonly [number, number])[];
  readonly hit: number | null;
  readonly result: readonly [number, number] | null;
}

function labelForMove(type: string): string {
  const label = type.trim().replace(/[_-]+/g, ' ').toLowerCase();
  return label ? label.replace(/^./, (letter) => letter.toUpperCase()) : 'Step';
}

function ArrayCanvas({ state }: { readonly state: TwoSumStepState }) {
  return (
    <div className="two-sum-array__track" aria-label="Indexed array">
      {state.nums.map((value, index) => {
        const pointer =
          state.i === index
            ? { label: 'i', tone: 'accent' }
            : state.hit === index
              ? { label: 'j', tone: 'good' }
              : null;
        const found = state.result?.includes(index) ?? false;
        return (
          <div
            className="two-sum-array__item"
            key={`cell-${index}`}
            aria-label={`Index ${index}, value ${value}`}
          >
            <span className="two-sum-array__index">[{index}]</span>
            <span
              className={`two-sum-array__pointer${pointer ? ` two-sum-array__pointer--${pointer.tone}` : ''}`}
              aria-hidden={!pointer}
            >
              {pointer ? `${pointer.label} ↓` : '·'}
            </span>
            <span
              className={`two-sum-array__cell${found ? ' two-sum-array__cell--found' : pointer ? ` two-sum-array__cell--${pointer.tone}` : ''}`}
            >
              {value}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function TwoSumStepsCanvas() {
  const { frames } = useCanvasFrame();
  const { inputId } = useCanvasStatic();
  const { rootRef, index, setIndex, rangeLabel } = useStepGallery(frames.length);
  const frame = frames[index];
  const state = frame?.state as TwoSumStepState | undefined;
  const moveLabel = frame ? labelForMove(frame.move.type) : 'Step';

  return (
    <section
      ref={rootRef}
      className="two-sum-steps two-sum-steps--browser"
      data-step-window=""
      tabIndex={0}
      aria-label="Two Sum steps"
      aria-roledescription="gallery"
      onPointerDownCapture={(event) => {
        if (event.button !== 0) return;
        rootRef.current?.focus({ preventScroll: true });
      }}
    >
      <div className="two-sum-steps__stage nowheel nodrag">
        {frame && state ? (
          <article
            className="two-sum-step algorithm-step algorithm-step--photo"
            key={`${inputId}-${index}`}
            data-move={frame.move.type.toLowerCase()}
            aria-label={`Step ${index + 1} of ${frames.length}: ${moveLabel}`}
            title={frame.move.caption}
          >
            <header className="algorithm-step__photo-header">
              <span className="two-sum-step__number">{index + 1}</span>
              <code>{moveLabel}</code>
              {frame.move.caption ? (
                <p className="algorithm-step__photo-note">{frame.move.caption}</p>
              ) : null}
            </header>
            <div className="algorithm-step__visual algorithm-step__visual--photo">
              <ArrayCanvas state={state} />
            </div>
          </article>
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
}
