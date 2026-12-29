/**
 * The welcome dock: a small, non-modal card in the bottom-right corner of the
 * free room (a bottom sheet on phones). No dim and no focus trap — the problem
 * page stays fully usable while it is up — and the close button is always
 * there. Steps that talk about part of the page ring that part of the page.
 *
 * Presentational: the host owns the state, persistence and hand-offs.
 */
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { XIcon } from 'lucide-react';
import { dailyLoadLabel, WHEN_OPTIONS, whenOption, type WhenId } from '../onboardingState';
import type { TourAnchorId } from '@/surfaces/learning/learn/tour/tourAnchors';
import { inflate } from '@/surfaces/learning/learn/tour/tourPlacement';
import { useAnchorRect } from '@/surfaces/learning/learn/tour/useAnchorRect';
import {
  WELCOME_DOCK_COPY,
  WELCOME_DOCK_FINISH_MEMBER,
  WELCOME_DOCK_FINISH_NO_ACCOUNT,
  WELCOME_DOCK_RECALL,
  WELCOME_DOCK_SCENE,
} from './welcomeDockSteps';
import { WELCOME_DOCK_STEPS, type WelcomeDockStep } from './welcomeDockState';
import type { LandingRecall } from '../freeRoom';
import './welcome-dock.css';

/** The problem page has painted by the time a learner reaches a pointing step. */
const ANCHOR_BUDGET_MS = 4_000;
const RING_PAD = 6;

/** A soft pulsing ring around the element a step talks about. Nothing when it is not on screen. */
function WelcomeDockRing({ anchor }: { anchor: TourAnchorId }) {
  const tracking = useAnchorRect(anchor, 'bottom', true, ANCHOR_BUDGET_MS);
  if (tracking.anchor !== anchor || tracking.rect == null) return null;
  const rect = inflate(tracking.rect, RING_PAD);
  if (rect.width <= RING_PAD * 2 || rect.height <= RING_PAD * 2) return null;
  return (
    <div
      className="wdock-ring"
      data-anchor={anchor}
      aria-hidden="true"
      style={{
        transform: `translate(${Math.round(rect.x)}px, ${Math.round(rect.y)}px)`,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }}
    />
  );
}

function RecallCheck({
  choice,
  onAnswer,
}: {
  choice: number | null;
  onAnswer: (index: number) => void;
}) {
  const promptId = useId();
  const answered = choice !== null;
  const correct = choice === WELCOME_DOCK_RECALL.answer;
  return (
    <div className="wdock-recall">
      <p id={promptId} className="wdock__body wdock-recall__prompt">
        {WELCOME_DOCK_RECALL.prompt}
      </p>
      <div className="wdock-recall__options" role="group" aria-labelledby={promptId}>
        {WELCOME_DOCK_RECALL.options.map((option, index) => {
          const verdict = !answered
            ? undefined
            : index === WELCOME_DOCK_RECALL.answer
              ? 'right'
              : index === choice
                ? 'wrong'
                : undefined;
          return (
            <button
              tabIndex={answered ? -1 : 0}
              key={option}
              type="button"
              className="wdock-recall__option"
              data-verdict={verdict}
              aria-pressed={choice === index}
              disabled={answered}
              onClick={() => onAnswer(index)}
            >
              {option}
            </button>
          );
        })}
      </div>
      <p
        className="wdock-recall__feedback"
        role="status"
        data-verdict={answered ? (correct ? 'right' : 'wrong') : undefined}
      >
        {answered ? (correct ? WELCOME_DOCK_RECALL.right : WELCOME_DOCK_RECALL.wrong) : ''}
      </p>
    </div>
  );
}

/**
 * Interview-date chips. A radio group like `/start`'s: arrow keys move and
 * commit the choice, and only the chosen chip (or the first) is tabbable.
 */
function PaceChoices({ value, onChoose }: { value: WhenId | ''; onChoose: (id: WhenId) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = whenOption(value);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = WHEN_OPTIONS.length - 1;
    let target: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      target = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      target = index === 0 ? last : index - 1;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = last;
    if (target === null) return;
    event.preventDefault();
    const option = WHEN_OPTIONS[target];
    if (!option) return;
    onChoose(option.id);
    refs.current[target]?.focus();
  };
  return (
    <>
      <div className="wdock-pace" role="radiogroup" aria-label="When is your interview?">
        {WHEN_OPTIONS.map((option, index) => {
          const selected = option.id === value;
          return (
            <button
              key={option.id}
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (value === '' && index === 0) ? 0 : -1}
              className="wdock-pace__chip"
              onClick={() => onChoose(option.id)}
              onKeyDown={(event) => move(event, index)}
            >
              {option.title}
            </button>
          );
        })}
      </div>
      <p className="wdock__note" role="status">
        {chosen ? `Saved: ${dailyLoadLabel(chosen)}. ${chosen.detail}` : ''}
      </p>
    </>
  );
}

export interface WelcomeDockProps {
  step: WelcomeDockStep;
  recall: number | null;
  landingRecall: LandingRecall | undefined;
  pace: WhenId | '';
  /**
   * Who the finish step talks to: a signed-in `member`, a `guest` who can sign
   * in, or `none` while auth is settling or unreachable (no sign-in offered).
   */
  account: 'member' | 'guest' | 'none';
  onNext: () => void;
  onBack: () => void;
  /** The X, and Escape from inside the dock. */
  onClose: () => void;
  /** "I'll explore" on the opening step. */
  onExplore: () => void;
  onAnswer: (index: number) => void;
  onChoosePace: (id: WhenId) => void;
  onSignIn: () => void;
  onOpenMap: () => void;
}

export function WelcomeDock({
  step,
  recall,
  landingRecall,
  pace,
  account,
  onNext,
  onBack,
  onClose,
  onExplore,
  onAnswer,
  onChoosePace,
  onSignIn,
  onOpenMap,
}: WelcomeDockProps) {
  const titleId = useId();
  const bodyId = useId();
  const stepRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const index = WELCOME_DOCK_STEPS.indexOf(step);
  const total = WELCOME_DOCK_STEPS.length;
  const copy = WELCOME_DOCK_COPY[step];
  const finishCopy =
    step !== 'finish' || account === 'guest'
      ? copy
      : account === 'member'
        ? WELCOME_DOCK_FINISH_MEMBER
        : WELCOME_DOCK_FINISH_NO_ACCOUNT;

  // Into the dock when it opens, so a screen reader hears it and Escape works.
  // A step change keeps focus on the button that made it; only when that
  // button is gone (the last step has no Next) does focus land on the title.
  const opened = useRef(false);
  useEffect(() => {
    if (stepRef.current) stepRef.current.scrollTop = 0;
    const title = titleRef.current;
    if (!title) return;
    const active = document.activeElement;
    if (!opened.current || active == null || active === document.body) {
      title.focus({ preventScroll: true });
    }
    opened.current = true;
  }, [step]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onClose();
  };

  return (
    <>
      {copy.anchor ? <WelcomeDockRing key={copy.anchor} anchor={copy.anchor} /> : null}
      <section
        className="wdock"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-step={step}
        // ← / → inside the dock are its own, not the problem pager's.
        data-pager-keys-off=""
        onKeyDown={onKeyDown}
      >
        <p className="wdock__sr" aria-live="polite">
          Step {index + 1} of {total}: {finishCopy.title}
        </p>
        <button
          tabIndex={0}
          type="button"
          className="wdock__close"
          onClick={onClose}
          aria-label="Close the tour"
        >
          <XIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>

        <p className="wdock__kicker">
          {copy.kicker}
          <span className="wdock__count">
            {index + 1} / {total}
          </span>
        </p>
        <ol className="wdock__dots" aria-hidden="true">
          {WELCOME_DOCK_STEPS.map((id, at) => (
            <li
              key={id}
              className={`wdock__dot${at === index ? ' wdock__dot--on' : at < index ? ' wdock__dot--done' : ''}`}
            />
          ))}
        </ol>
        <div
          className="wdock__step"
          ref={stepRef}
          role="region"
          aria-labelledby={titleId}
          tabIndex={0}
        >
          <h2 id={titleId} ref={titleRef} className="wdock__title" tabIndex={-1}>
            {finishCopy.title}
          </h2>
          <div id={bodyId}>
            {step === 'remember' ? (
              <img
                className="wdock__scene"
                src={WELCOME_DOCK_SCENE.src}
                alt={WELCOME_DOCK_SCENE.alt}
                width={WELCOME_DOCK_SCENE.width}
                height={WELCOME_DOCK_SCENE.height}
                loading="lazy"
                decoding="async"
              />
            ) : null}
            {step === 'recall' && landingRecall && (
              <p className="wdock__body">
                {landingRecall === 'correct'
                  ? 'You got the lookup order right.'
                  : 'Check the matching number before storing the current one.'}{' '}
                Now picture the cabinet again.
              </p>
            )}
            {finishCopy.body.map((line) => (
              <p key={line} className="wdock__body">
                {line}
              </p>
            ))}
          </div>

          {step === 'recall' ? <RecallCheck choice={recall} onAnswer={onAnswer} /> : null}
          {step === 'pace' ? <PaceChoices value={pace} onChoose={onChoosePace} /> : null}
          {step === 'finish' ? (
            <div className="wdock__actions">
              <button tabIndex={0} type="button" className="wdock__btn" onClick={onOpenMap}>
                Open learning map
              </button>
              {account === 'guest' && (
                <button
                  tabIndex={0}
                  type="button"
                  className="wdock__btn wdock__btn--ghost"
                  onClick={onSignIn}
                >
                  Sign in free
                </button>
              )}
            </div>
          ) : null}
        </div>
        <div className="wdock__foot">
          {step === 'welcome' ? (
            <>
              <button
                tabIndex={0}
                type="button"
                className="wdock__btn wdock__btn--ghost"
                onClick={onExplore}
              >
                I’ll explore
              </button>
              <button tabIndex={0} type="button" className="wdock__btn" onClick={onNext}>
                Show me around
              </button>
            </>
          ) : (
            <>
              <button
                tabIndex={0}
                type="button"
                className="wdock__btn wdock__btn--ghost"
                onClick={onBack}
              >
                Back
              </button>
              {step === 'finish' ? null : (
                <button
                  tabIndex={0}
                  type="button"
                  className={
                    step === 'recall' && (recall !== null || landingRecall)
                      ? 'wdock__btn wdock__btn--ghost'
                      : 'wdock__btn'
                  }
                  onClick={onNext}
                >
                  {step === 'recall' && (recall !== null || landingRecall)
                    ? 'Set study pace'
                    : step === 'pace' && pace === ''
                      ? 'Skip'
                      : 'Next'}
                </button>
              )}
              {step === 'recall' && (recall !== null || landingRecall) && (
                <button tabIndex={0} type="button" className="wdock__btn" onClick={onOpenMap}>
                  Open learning map
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
