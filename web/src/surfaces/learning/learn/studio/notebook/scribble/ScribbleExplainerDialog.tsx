import './scribble-explainer.css';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils/cn';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { BOOK_TYPE_SCALE } from '@/surfaces/learning/book';
import { useBookAppearancePrefs } from '@/store/user-prefs/bookAppearancePrefs';

import {
  MethodPicker,
  ScribbleStepContext,
  type ScribbleExplainer,
  type ScribbleMethod,
} from './ScribbleStepLayout';

const CLOSE_STROKE: CSSProperties = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.6,
  strokeLinecap: 'round',
};

/** Wavy connector between two stops on the step trail. */
function TrailLink({ done }: { done: boolean }) {
  return (
    <svg className="sx-trail__link" viewBox="0 0 40 16" aria-hidden="true" focusable="false">
      <path
        d="M2 9q5 -6 10 0t10 0t10 0"
        style={{ fill: 'none', strokeWidth: 2, strokeLinecap: 'round' }}
        className={done ? 'sx-trail__wave sx-trail__wave--done' : 'sx-trail__wave'}
      />
      <path
        d="M29 4l7 5l-7 4"
        style={{ fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }}
        className={done ? 'sx-trail__wave sx-trail__wave--done' : 'sx-trail__wave'}
      />
    </svg>
  );
}

/**
 * A sheet of notebook paper that teaches one problem in doodled steps. Each
 * step draws itself in; the trail at the bottom shows how the steps lead into
 * each other and jumps anywhere. Arrow keys page, Escape closes. Like the
 * notebook quiz, it wears the book's own paper theme and type size.
 *
 * When the problem has more than one solution, chips under the kicker switch
 * between their explainers: the host loads the picked one (`onMethod`) and
 * hands it back as `explainer`, and the sheet starts again at step 1.
 */
export function ScribbleExplainerDialog({
  explainer,
  methods = explainer.methods,
  pendingMethod,
  onMethod,
  onClose,
}: {
  explainer: ScribbleExplainer;
  /** Every solution with doodles, reference first (the reference explainer's list). */
  methods?: readonly ScribbleMethod[] | undefined;
  /** The approach being loaded ('' for the reference), shown busy. */
  pendingMethod?: string | null;
  onMethod?: (approachId: string | undefined) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLElement>(null);
  const [appearance] = useBookAppearancePrefs();
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const [shown, setShown] = useState(explainer);
  if (shown !== explainer) {
    // Another method's explainer: start it from its first step.
    setShown(explainer);
    setIndex(0);
    setReached(0);
  }
  const { steps } = explainer;
  const total = steps.length;
  const singleStep = total <= 1;
  const current = Math.min(index, total - 1);
  const step = steps[current]!;
  const last = current === total - 1;

  useFocusTrap(true, panelRef, {
    onEscape: onClose,
    initialFocusSelector: singleStep ? '.sx-dialog__close' : '.sx-nav__next',
  });
  useBodyScrollLock(true);

  const go = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(total - 1, next));
      setIndex(target);
      setReached((value) => Math.max(value, target));
      bodyRef.current?.scrollTo?.({ top: 0 });
    },
    [total],
  );

  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [explainer]);

  // Keep the current stop in view when the trail scrolls (narrow sheets),
  // without scrolling the page or the sheet behind it.
  useEffect(() => {
    const trail = trailRef.current;
    const dot = trail?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!trail || !dot || trail.scrollWidth <= trail.clientWidth) return;
    const trailBox = trail.getBoundingClientRect();
    const dotBox = dot.getBoundingClientRect();
    const delta = dotBox.left + dotBox.width / 2 - (trailBox.left + trailBox.width / 2);
    trail.scrollBy?.({ left: delta, behavior: 'smooth' });
  }, [current]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (singleStep || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'ArrowRight') go(current + 1);
    else if (event.key === 'ArrowLeft') go(current - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(total - 1);
    else return;
    event.preventDefault();
  };

  const stepValue = useMemo(() => ({ index: current, total }), [current, total]);

  if (typeof document === 'undefined') return null;

  const spreadStyle = {
    '--book-type-scale': String(BOOK_TYPE_SCALE[appearance.typeSize] ?? 1),
  } as CSSProperties;
  const words = explainer.title.split(' ');
  const View = step.View;

  return createPortal(
    <div
      className="sx-scrim"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        event.stopPropagation();
        onClose();
      }}
      data-testid="scribble-explainer-dialog"
    >
      <div className="sx-shell overview-book-shell">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="sx-dialog overview-book-spread"
          data-book-theme={appearance.theme}
          data-tone={step.tone}
          data-single-step={singleStep ? 'true' : undefined}
          style={spreadStyle}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={onKeyDown}
        >
          <span className="sx-dialog__tape sx-dialog__tape--left" aria-hidden="true" />
          <span className="sx-dialog__tape sx-dialog__tape--right" aria-hidden="true" />

          <header className="sx-dialog__head">
            <div className="sx-banner">
              <h2 className="sx-banner__title" id={titleId}>
                {words.map((word, i) => (
                  <span key={`${i}:${word}`} className={i % 2 ? 'sx-banner__b' : 'sx-banner__a'}>
                    {word}
                  </span>
                ))}
              </h2>
              <p className="sx-banner__kicker">{explainer.kicker}</p>
              {methods && methods.length > 1 && onMethod ? (
                <MethodPicker
                  methods={methods}
                  current={explainer.method}
                  pending={pendingMethod}
                  onPick={onMethod}
                />
              ) : null}
            </div>
            <button
              tabIndex={0}
              className="sx-dialog__close"
              onClick={onClose}
              type="button"
              aria-label="Close the doodle explainer"
            >
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                <path d="M6 5.5c4.2 4.3 8.4 8.7 12.8 13.2" style={CLOSE_STROKE} />
                <path d="M18.4 5.8C14 10.2 9.6 14.6 5.4 19" style={CLOSE_STROKE} />
              </svg>
            </button>
          </header>

          <div ref={bodyRef} className="sx-dialog__body ws-scroll">
            <ScribbleStepContext.Provider value={stepValue}>
              <div
                key={`${explainer.method ?? ''}:${step.id}`}
                className="sx-sheet"
                data-step={step.id}
              >
                <View />
              </div>
            </ScribbleStepContext.Provider>
          </div>

          {!singleStep ? (
            <>
              <footer className="sx-dialog__foot">
                <nav ref={trailRef} className="sx-trail" aria-label="Steps">
                  <ol>
                    {steps.map((entry, i) => {
                      const state = i === current ? 'current' : i <= reached ? 'seen' : 'ahead';
                      return (
                        <li
                          key={entry.id}
                          className="sx-trail__stop"
                          data-state={state}
                          data-tone={entry.tone}
                        >
                          {i > 0 ? <TrailLink done={i <= reached} /> : null}
                          <button
                            tabIndex={0}
                            type="button"
                            className="sx-trail__dot"
                            aria-current={i === current ? 'step' : undefined}
                            aria-label={`Step ${i + 1}: ${entry.label}`}
                            title={entry.label}
                            onClick={() => go(i)}
                          >
                            {i + 1}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </nav>
                <div className="sx-nav">
                  <button
                    tabIndex={0}
                    type="button"
                    className="sx-nav__btn sx-nav__back"
                    onClick={() => go(current - 1)}
                    disabled={current === 0}
                  >
                    ← Back
                  </button>
                  <p className="sx-nav__where" aria-hidden="true">
                    {step.label}
                  </p>
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn('sx-nav__btn sx-nav__next', last && 'sx-nav__next--again')}
                    onClick={() => (last ? go(0) : go(current + 1))}
                  >
                    {last ? 'Start over ↺' : 'Next →'}
                  </button>
                </div>
              </footer>

              <p className="sr-only" aria-live="polite">
                Step {current + 1} of {total}: {step.label}
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
