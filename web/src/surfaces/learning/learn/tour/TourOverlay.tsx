/**
 * The dim, the spotlight, and the card. Presentational: it is handed a step and
 * a rect and draws them, and every control calls back out to the run.
 *
 * The dim and the cutout are one element. A single box-shadow with a spread
 * wider than any viewport paints everything outside the spotlight's border box
 * and leaves the box itself untouched, so there is no mask, no four-panel
 * scaffold, and animating the box's position slides the hole across the screen
 * for free.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
import { cx } from '@linearbits/design/ui/cx';
import type { TourStep } from './tourScript';
import {
  clampSpotlightRect,
  placeTourPopover,
  type TourPlacement,
  type TourRect,
} from './tourPlacement';
import './tour.css';

export interface TourOverlayProps {
  readonly step: TourStep;
  readonly index: number;
  readonly total: number;
  /** Null for a centred step, or while the anchor is still resolving. */
  readonly rect: TourRect | null;
  readonly onNext: () => void;
  readonly onBack: () => void;
  readonly onStop: () => void;
  /** Offered on an automatic page tour's first card: turn page tours off. */
  readonly onMute?: (() => void) | undefined;
}

function tourViewport(): { readonly width: number; readonly height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function spotlightStyle(rect: TourRect | null): CSSProperties | undefined {
  if (!rect) return undefined;
  const box = clampSpotlightRect(rect, tourViewport());
  return {
    transform: `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`,
    width: `${Math.round(box.width)}px`,
    height: `${Math.round(box.height)}px`,
  };
}

export function TourOverlay({
  step,
  index,
  total,
  rect,
  onNext,
  onBack,
  onStop,
  onMute,
}: TourOverlayProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const hadRectRef = useRef(false);
  const [placement, setPlacement] = useState<TourPlacement | null>(null);
  const titleId = useId();
  const bodyId = useId();
  const instantSpot = rect !== null && !hadRectRef.current;

  useEffect(() => {
    hadRectRef.current = rect !== null;
  }, [rect]);

  // Measured after paint, because where the card goes depends on how tall this
  // step's copy made it.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || !rect) {
      setPlacement(null);
      return;
    }
    const viewport = tourViewport();
    const nextPlacement = placeTourPopover({
      target: clampSpotlightRect(rect, viewport),
      card: { width: card.offsetWidth, height: card.offsetHeight },
      viewport,
      prefer: step.side,
    });
    setPlacement((prev) =>
      prev &&
      prev.x === nextPlacement.x &&
      prev.y === nextPlacement.y &&
      prev.side === nextPlacement.side &&
      prev.arrow === nextPlacement.arrow
        ? prev
        : nextPlacement,
    );
  }, [rect, step.side, step.id]);

  // Hand focus back where it was. Ending the run unmounts the card, and focus
  // left on a detached node drops the caret to the top of the document — a
  // keyboard learner would have to tab back through the whole page.
  // Declared before the focus effect below: effects run in order, and reading
  // activeElement after the card took focus would record the card itself.
  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  // Focus moves with the step so a screen reader announces each card, and so
  // Enter and the arrow keys reach the handler below without a pointer.
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [step.id]);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onStop();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onNext();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onBack();
        return;
      }
      if (event.key !== 'Tab') return;
      // The page behind is inert, so Tab has to cycle inside the card instead of
      // walking into controls the learner cannot see or reach — also from the
      // card itself, where focus rests when a step opens.
      const card = cardRef.current;
      if (!card) return;
      const target = tabWrapTarget(listFocusables(card), document.activeElement, event.shiftKey);
      if (target) {
        event.preventDefault();
        target.focus();
      }
    },
    [onNext, onBack, onStop],
  );

  // Two different things, deliberately separate: a CENTRED step has no target
  // at all (the opening and closing beats), while a FLOATING card is one whose
  // target has not resolved yet — it rests in the middle of the screen during
  // the navigation and then glides onto its anchor. Hiding it instead left the
  // page dimmed and wordless for as long as the next screen took to arrive.
  const centred = step.anchor === null;
  const cardStyle: CSSProperties | undefined = placement
    ? { transform: `translate(${Math.round(placement.x)}px, ${Math.round(placement.y)}px)` }
    : undefined;

  return createPortal(
    <div className={cx('tour', centred && 'tour--centred')} data-tour-step={step.id}>
      {/* Swallows clicks on the page: the run advances from the card only, so a
          stray click on the dim cannot navigate out from under the spotlight. */}
      <div className="tour__catch" aria-hidden="true" />
      <div
        className="tour__spot"
        data-empty={rect === null ? 'true' : undefined}
        data-instant={instantSpot ? 'true' : undefined}
        style={spotlightStyle(rect)}
        aria-hidden="true"
      />

      <div
        ref={cardRef}
        className={cx(
          'tour__card',
          placement ? `tour__card--${placement.side}` : 'tour__card--floating',
        )}
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        {placement ? (
          <span
            className="tour__arrow"
            style={{ '--tour-arrow': `${Math.round(placement.arrow)}px` } as CSSProperties}
            aria-hidden="true"
          />
        ) : null}

        <button
          tabIndex={0}
          type="button"
          className="tour__close"
          onClick={onStop}
          aria-label="Skip the walkthrough"
        >
          <XIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>

        <p className="tour__kicker">
          <span>{step.kicker}</span>
          <bdi dir="ltr" className="tour__count">
            {index + 1} / {total}
          </bdi>
        </p>
        <h2 id={titleId} className="tour__title" dir="auto">
          {step.title}
        </h2>
        <div id={bodyId} dir="auto">
          {step.body.map((paragraph, line) => (
            <p key={`${step.id}-${line}`} className="tour__body">
              {paragraph}
            </p>
          ))}
        </div>

        <div className="tour__foot">
          {/* The count above carries this for assistive tech; the dots are the
              same information for people who read the shape, not the number. */}
          <span className="tour__dots" aria-hidden="true">
            {Array.from({ length: total }, (_, dot) => (
              <span
                key={dot}
                className={cx(
                  'tour__dot',
                  dot === index && 'tour__dot--on',
                  dot < index && 'tour__dot--done',
                )}
              />
            ))}
          </span>
          {onMute ? (
            <button tabIndex={0} type="button" className="tour__mute" onClick={onMute}>
              Don&rsquo;t show page tours
            </button>
          ) : null}
          {index > 0 ? (
            <button
              tabIndex={0}
              type="button"
              className="tour__btn tour__btn--ghost"
              onClick={onBack}
            >
              Back
            </button>
          ) : null}
          <button tabIndex={0} type="button" className="tour__btn" onClick={onNext}>
            {step.primaryLabel ?? 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
