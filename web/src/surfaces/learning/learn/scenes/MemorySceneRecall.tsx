import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BrainIcon,
  CheckIcon,
  ImageIcon as ImageIcon,
  ImagesIcon,
  LockIcon,
  MousePointerClickIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { cn } from '@/lib/utils/cn';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useUnlockOffer } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
import { chooseSceneChoice, readSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { openingScene, readableScenes, sceneLocked } from './sceneLock';
import { lockedSampleLabel, useLockedSampleHold } from './useLockedSampleHold';
import { resolveSceneBookProblemId } from './sceneBookIndex';
import { loadSceneBookEntry } from './sceneRecallLoader';
import type { SceneBookEntry, SceneSample } from './sceneBookTypes';
import './scene-book.css';
import './memory-scene-recall.css';
import { countLabel } from '@/lib/utils/plural';

/**
 * The room dialog shell (~50 KiB raw plus its stylesheet) is only reachable once
 * a learner opens a scene. Every host that places this button — the Learn
 * library renders one per card — used to download it on mount for a dialog most
 * visits never open.
 */
const MemoryRoomDialogShell = lazy(() =>
  import('@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell').then((module) => ({
    default: module.MemoryRoomDialogShell,
  })),
);

/** Archetype renderer stays out of every host chunk until a scene is shown. */
const LazySceneArt = lazy(() =>
  import('./sceneArt').then((module) => ({ default: module.SceneArt })),
);

/** Shared Scene Book plate renderer — same classes/tokens, still code-split. */
const LazySceneArtwork = lazy(() =>
  import('./sceneArtwork').then((module) => ({ default: module.SceneArtwork })),
);

/**
 * The motif table is ~450 entries and this module rides in the browse and
 * problem chunks, so the tokens load with the scene rather than with the app.
 */
const LazyMotifChips = lazy(() =>
  import('./sceneMotifs').then((module) => ({
    default: ({ motifIds }: { motifIds: readonly (keyof typeof module.SCENE_MOTIFS)[] }) => (
      <>
        {motifIds.map((motifId) => {
          const token = (module.SCENE_MOTIFS[motifId] as { token: string } | undefined)?.token;
          return token ? <span key={motifId}>{token}</span> : null;
        })}
      </>
    ),
  })),
);

function RecallArtwork({ sample, className }: { sample: SceneSample; className?: string }) {
  if (sample.art.kind === 'drawn') {
    return (
      <span className={cn('msr-art msr-art--drawn', className)} aria-hidden="true">
        <Suspense fallback={null}>
          <LazySceneArt spec={sample.art.spec} title={sample.title} />
        </Suspense>
      </span>
    );
  }
  return (
    <span
      className={cn('msr-art', className)}
      aria-hidden="true"
      style={{ '--msr-image': `url(${sample.art.src})` } as CSSProperties}
    >
      <ContentMark />
    </span>
  );
}

/** The learner's chosen sample, falling back to their first readable scene. */
function selectedSample(entry: SceneBookEntry, saveDefault: boolean): SceneSample | undefined {
  return openingScene(entry, readSceneChoice(entry.problem.id, saveDefault));
}

type PeekTimers = { open?: number | undefined; close?: number | undefined };

function clearPeekTimers(timers: PeekTimers): void {
  if (timers.open) window.clearTimeout(timers.open);
  if (timers.close) window.clearTimeout(timers.close);
  timers.open = undefined;
  timers.close = undefined;
}

const PEEK_WIDTH = 272;
const PEEK_MARGIN = 8;
const PEEK_GAP = 10;

type PeekLayout = {
  left: number;
  top: number;
  placement: 'above' | 'below';
  arrowX: number;
};

function layoutPeek(anchor: DOMRect, height: number): PeekLayout {
  const left = Math.max(
    PEEK_MARGIN,
    Math.min(
      anchor.left + anchor.width / 2 - PEEK_WIDTH / 2,
      window.innerWidth - PEEK_WIDTH - PEEK_MARGIN,
    ),
  );
  const arrowX = Math.max(18, Math.min(anchor.left + anchor.width / 2 - left, PEEK_WIDTH - 18));
  const above = anchor.top - PEEK_GAP - height;
  if (above >= PEEK_MARGIN) return { left, top: above, placement: 'above', arrowX };
  return {
    left,
    top: Math.min(anchor.bottom + PEEK_GAP, window.innerHeight - height - PEEK_MARGIN),
    placement: 'below',
    arrowX,
  };
}

function PeekBody({
  entry,
  allowed,
}: {
  entry: SceneBookEntry | null | undefined;
  allowed: boolean;
}) {
  const { canSave } = usePersonalizationAccess();
  if (allowed && entry === undefined) return <div className="msr-peek__loading" />;
  if (!allowed || !entry) {
    return (
      <div className="msr-peek__locked">
        <span>This scene could not be loaded.</span>
      </div>
    );
  }
  const sample = selectedSample(entry, canSave);
  if (!sample) {
    return (
      <>
        <span className="msr-peek__copy">
          <span className="msr-peek__eyebrow">{entry.eyebrow}</span>
          <strong>{entry.problem.title}</strong>
          <em>{entry.problem.mnemonic}</em>
        </span>
        <span className="msr-peek__hint">
          <MousePointerClickIcon aria-hidden="true" />
          <span className="sr-only">Click the brain for problem notes</span>
        </span>
      </>
    );
  }
  // Painted plates peek through the generated thumbnail, not the full plate.
  const thumbArt = sample.art.kind !== 'drawn' && !sceneLocked(sample);
  return (
    <>
      <span className="msr-peek__plate">
        {thumbArt ? (
          <>
            <Suspense fallback={null}>
              <LazySceneArtwork
                sample={sample}
                className="scene-book__art--thumb msr-peek__thumb"
              />
            </Suspense>
            <ContentMark />
          </>
        ) : (
          <RecallArtwork sample={sample} />
        )}
      </span>
      <span className="msr-peek__copy">
        <span className="msr-peek__eyebrow">{entry.eyebrow}</span>
        <strong>{sample.title}</strong>
        <small>{sample.trigger}</small>
        <em>{entry.problem.mnemonic}</em>
      </span>
      <span className="msr-peek__hint">
        <MousePointerClickIcon aria-hidden="true" />
        <span className="sr-only">Click the brain for the full scene</span>
      </span>
    </>
  );
}

function RecallDialog({
  entry,
  problemId,
  problemTitle,
  allowed,
  onClose,
}: {
  entry: SceneBookEntry | null | undefined;
  problemId: string;
  problemTitle: string;
  allowed: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const { promptLockedAccess, reloadWallet } = useLockedAccessPrompt();
  const { canSave } = usePersonalizationAccess();
  // A scene belongs to its PROBLEM — one `problem_unlock` opens the problem and
  // every plate on it — so a reader whose allowance covers that is offered the
  // spend, not a subscription they do not need.
  const tokenTargetId = useProblemTokenAccess().targetIdFor(problemId);
  const offer = useUnlockOffer(
    tokenTargetId
      ? {
          action: TOKEN_ACTION_PROBLEM_UNLOCK,
          targetKind: TOKEN_TARGET_PROBLEM,
          targetId: tokenTargetId,
        }
      : null,
  );
  const { hold, resolveHold } = useLockedSampleHold(offer, reloadWallet);
  const [activeId, setActiveId] = useState<string | undefined>(() =>
    entry ? selectedSample(entry, canSave)?.id : undefined,
  );

  // Entry resolves after open (volume chunk). Seed from the learner's choice once.
  useEffect(() => {
    if (!entry || activeId) return;
    setActiveId(selectedSample(entry, canSave)?.id);
  }, [entry, activeId, canSave]);

  const sample = entry
    ? (entry.samples.find((candidate) => candidate.id === activeId) ??
      selectedSample(entry, canSave))
    : undefined;

  const selectSample = (candidate: SceneSample) => {
    if (!entry) return;
    if (sceneLocked(candidate)) {
      if (resolveHold()) return;
      promptLockedAccess({
        reason: offer.ask,
        feature: candidate.title,
        source: 'locked-scene-sample',
        ...(offer.ask === 'token' && offer.target ? { token: offer.target } : {}),
      });
      return;
    }
    setActiveId(candidate.id);
    chooseSceneChoice(entry.problem.id, candidate.id, canSave);
  };

  // A withheld spread keeps the neutral header so locked-plate titles do not
  // look like an open scene.
  const shown = allowed ? entry : undefined;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (shown?.accent) panel.dataset.sceneAccent = shown.accent;
    else delete panel.dataset.sceneAccent;
  }, [shown?.accent]);

  return (
    <MemoryRoomDialogShell
      open
      onClose={onClose}
      panelRef={panelRef}
      variant="dialog"
      mode="modal"
      labelledBy={titleId}
      closeLabel="Close memory scene"
      scrimTestId="memory-scene-dialog"
      className="msr-dialog"
      header={
        <div
          className="msr-dialog__header"
          style={{ padding: 0, border: 0, background: 'transparent' }}
        >
          <span className="msr-dialog__mark" aria-hidden="true">
            <BrainIcon />
          </span>
          <div className="msr-dialog__identity">
            <small>{shown?.eyebrow ?? 'Memory scene'}</small>
            <h2 id={titleId}>{shown?.problem.title ?? problemTitle}</h2>
          </div>
          {shown ? <span className="msr-dialog__method">{shown.method}</span> : null}
        </div>
      }
    >
      {!allowed ? (
        <div className="msr-dialog__gate">
          <p className="msr-peek__locked">This scene could not be loaded.</p>
        </div>
      ) : entry === undefined ? (
        <div className="msr-dialog__body msr-dialog__body--loading" aria-busy="true">
          <span />
          <span />
          <span />
        </div>
      ) : entry === null ? (
        <div className="msr-dialog__body">
          <p className="msr-dialog__story">This scene could not be loaded.</p>
        </div>
      ) : !sample ? (
        <div className="msr-dialog__body msr-dialog__body--notes">
          <div className="msr-dialog__copy">
            <p className="msr-dialog__mnemonic">
              <strong>{entry.problem.mnemonic}</strong>
              <span>
                {entry.problem.timeComplexity} time · {entry.problem.spaceComplexity} space
              </span>
            </p>
            <ol className="msr-dialog__steps">
              {entry.problem.steps.map((step, index) => (
                <li key={`${index}:${step}`}>{step}</li>
              ))}
            </ol>
            <p className="msr-dialog__trap">
              <strong className="msr-dialog__chrome-icon" title="Trap">
                <TriangleAlertIcon aria-hidden="true" />
                <span className="sr-only">Trap</span>
              </strong>{' '}
              {entry.problem.pitfall}
            </p>
          </div>
        </div>
      ) : (
        <div className="msr-dialog__body">
          {/*
          Same art-rail markup/classes as SceneLeaf. Book paper + accent
          tokens are provided by `.msr-dialog__art-context` so the plate
          matches the book without nesting a fake book shell.
        */}
          <aside
            className="msr-dialog__art-context scene-book__art-rail"
            data-scene-accent={entry.accent}
          >
            <figure className="scene-book__plate">
              <div className="scene-book__hero">
                <Suspense fallback={null}>
                  <LazySceneArtwork sample={sample} />
                </Suspense>
              </div>
              <figcaption className="scene-book__plate-caption" aria-live="polite">
                <span className="msr-dialog__chrome-icon" title="Selected scene">
                  <ImageIcon aria-hidden="true" />
                  <span className="sr-only">Selected scene</span>
                </span>
                <strong>{sample.title}</strong>
                <small>{sample.trigger}</small>
              </figcaption>
            </figure>

            <div className="scene-book__sample-picker">
              <div className="scene-book__sample-label">
                <span className="msr-dialog__chrome-icon" title="Choose your memory scene">
                  <ImagesIcon aria-hidden="true" />
                  <span className="sr-only">Choose your memory scene</span>
                </span>
                <small aria-label={countLabel(entry.samples.length, 'sample')}>
                  {entry.samples.length}
                </small>
              </div>
              <div className="scene-book__samples">
                {entry.samples.map((candidate) => {
                  const active = candidate.id === sample.id;
                  const locked = sceneLocked(candidate);
                  return (
                    <button
                      tabIndex={0}
                      key={candidate.id}
                      type="button"
                      className="scene-book__sample"
                      data-locked={locked ? '' : undefined}
                      aria-pressed={locked ? undefined : active}
                      aria-label={
                        locked
                          ? lockedSampleLabel(candidate.title, hold, offer)
                          : `Choose ${candidate.title} for ${entry.problem.title}`
                      }
                      onClick={() => selectSample(candidate)}
                    >
                      <Suspense fallback={null}>
                        <LazySceneArtwork sample={candidate} className="scene-book__art--thumb" />
                      </Suspense>
                      <span>{candidate.title}</span>
                      {locked ? (
                        <LockIcon aria-hidden="true" />
                      ) : active ? (
                        <CheckIcon aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <SaveToAccountHint source="scene-default" what="your default scene" />
            </div>
          </aside>

          <div className="msr-dialog__copy">
            <p className="msr-dialog__story">{sample.story}</p>

            <p className="msr-dialog__mnemonic">
              <strong>{entry.problem.mnemonic}</strong>
              <span>
                {entry.problem.timeComplexity} time · {entry.problem.spaceComplexity} space
              </span>
            </p>

            <ol className="msr-dialog__steps">
              {entry.problem.steps.map((step, index) => (
                <li key={`${index}:${step}`}>{step}</li>
              ))}
            </ol>

            <p className="msr-dialog__trap">
              <strong className="msr-dialog__chrome-icon" title="Trap">
                <TriangleAlertIcon aria-hidden="true" />
                <span className="sr-only">Trap</span>
              </strong>{' '}
              {entry.problem.pitfall}
            </p>

            <div className="msr-dialog__motifs" aria-label="Reusable scene code">
              <Suspense fallback={null}>
                <LazyMotifChips motifIds={entry.requiredMotifIds} />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </MemoryRoomDialogShell>
  );
}

/**
 * Brain button surfaced beside any problem the Scene Book covers. Hover or
 * focus peeks the learner's chosen memory scene in a popover; a click opens
 * the full scene — story, mnemonic, steps, trap — in a dialog. Renders
 * nothing when the book has no spread for the problem, so hosts can place it
 * unconditionally.
 */
export function MemorySceneRecallButton({
  problemId,
  problemTitle,
  variant = 'chip',
  className,
}: {
  problemId: string;
  problemTitle?: string;
  /** 'chip' sits inline in a toolbar; 'float' overlays a gallery card corner. */
  variant?: 'chip' | 'float';
  className?: string;
}) {
  /**
   * Keyed by the entry the scene belongs to. The hosts keep one instance
   * mounted across problem navigation (the pagers swap `problemId` in place),
   * so an unkeyed entry would show the previous problem's scene, and a slow
   * load could land on top of a newer one.
   */
  const [loaded, setLoaded] = useState<{ id: string; entry: SceneBookEntry | null } | null>(null);
  const [peek, setPeek] = useState(false);
  /** Hover intent registered, peek not shown yet — Escape must still cancel it. */
  const [peekArmed, setPeekArmed] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [peekLayout, setPeekLayout] = useState<PeekLayout | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<PeekTimers>({});
  const aliveRef = useRef(true);
  /** Set while the dialog hands focus back to the trigger, so it cannot re-peek. */
  const restoringFocusRef = useRef(false);
  const scenesEnabled = useFeatureFlag('scenes');

  useEffect(() => {
    aliveRef.current = true;
    // Captured inside the effect: reading `timersRef.current` in the cleanup
    // reads whatever the ref points at when the component unmounts, which is not
    // necessarily the object whose timers this effect is responsible for — the
    // pending open/close timeouts then outlive the component.
    const timers = timersRef.current;
    return () => {
      aliveRef.current = false;
      clearPeekTimers(timers);
    };
  }, []);

  /**
   * The single way the peek goes away: drops the shown panel AND the hover
   * intent behind it. Closing only the panel leaves a pending open timer to
   * pop it back up, and leaves the Escape listener bound with nothing to shut.
   */
  const dismissPeek = useRef(() => {
    clearPeekTimers(timersRef.current);
    setPeek(false);
    setPeekArmed(false);
  }).current;

  // A hover-opened peek is not focused, so the trigger never sees the key —
  // WCAG 1.4.13 still wants Escape to dismiss it. Armed-but-not-shown counts:
  // otherwise Escape during the hover delay is ignored and the peek pops up
  // right after the reader asked it not to.
  useEffect(() => {
    if (!peek && !peekArmed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      dismissPeek();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [peek, peekArmed, dismissPeek]);

  // The peek renders hidden first, then takes its measured height to the anchor.
  useLayoutEffect(() => {
    if (!peek) {
      setPeekLayout(null);
      return;
    }
    const place = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const height = peekRef.current?.getBoundingClientRect().height ?? 0;
      if (!anchor || !height) return;
      const next = layoutPeek(anchor, height);
      setPeekLayout((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.placement === next.placement &&
        prev.arrowX === next.arrowX
          ? prev
          : next,
      );
    };
    const frame = createAnimationFrameScheduler(place);
    frame.schedule();
    // Scrolling moves the anchor out from under the panel — drop the hover
    // intent too, or the pending timer re-opens it against a stale position.
    // A focus scroll that does not change the offset leaves the peek up.
    const scrollMoved = createScrollMovementGuard([buttonRef.current, peekRef.current]);
    const onScroll = (event: Event) => {
      if (scrollMoved(event)) dismissPeek();
    };
    window.addEventListener('resize', frame.schedule);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', onScroll, { capture: true });
      frame.cancel();
    };
    // `loaded` covers whether the peek is still a placeholder or a plate.
  }, [peek, loaded, dismissPeek]);

  const entryId = resolveSceneBookProblemId(problemId);
  // Only this problem's own load may fill the panels; a resolution for the
  // problem the learner has already paged away from is dropped.
  const entry = loaded && loaded.id === entryId ? loaded.entry : undefined;
  /**
   * Show the scene once any plate is readable. A still-loading spread stays
   * open (loading UI) so guests do not flash a Pro wall. A fully withheld
   * spread is a load failure, not an upsell — Scene Book is not a Pro feature.
   */
  const allowed = entry ? entry.samples.length === 0 || readableScenes(entry).length > 0 : true;

  /**
   * Both loaders (hover intent and the open-panel effect) resolve the same
   * cached entry; keeping the wrapper identity stops the second from
   * re-rendering the peek and re-arming its layout effect for nothing.
   */
  const applyLoaded = useRef((id: string, result: SceneBookEntry | null) => {
    setLoaded((prev) => (prev?.id === id && prev.entry === result ? prev : { id, entry: result }));
  }).current;

  // Load when a panel opens, so a cold hover does not have to fire twice.
  useEffect(() => {
    if (!entryId || !scenesEnabled || !(peek || dialogOpen)) return;
    let live = true;
    void loadSceneBookEntry(entryId).then(
      (result) => {
        if (live && aliveRef.current) applyLoaded(entryId, result);
      },
      () => {
        // A failed volume chunk must land as "no scene" — an untouched
        // `undefined` would shimmer forever.
        if (live && aliveRef.current) applyLoaded(entryId, null);
      },
    );
    return () => {
      live = false;
    };
  }, [entryId, scenesEnabled, peek, dialogOpen, applyLoaded]);

  if (!scenesEnabled || !entryId) return null;

  const ensureEntry = () => {
    void loadSceneBookEntry(entryId).then(
      (result) => {
        if (aliveRef.current) applyLoaded(entryId, result);
      },
      () => {
        if (aliveRef.current) applyLoaded(entryId, null);
      },
    );
  };

  const clearTimers = () => clearPeekTimers(timersRef.current);

  const scheduleOpen = () => {
    clearTimers();
    ensureEntry();
    // Armed before the delay elapses, so Escape can cancel the pending open.
    setPeekArmed(true);
    timersRef.current.open = window.setTimeout(() => setPeek(true), 150);
  };

  const scheduleClose = () => {
    clearTimers();
    timersRef.current.close = window.setTimeout(dismissPeek, 160);
  };

  const openDialog = () => {
    clearTimers();
    ensureEntry();
    setPeek(false);
    setPeekArmed(false);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    // The focus trap returns focus to this trigger on teardown, which would
    // otherwise fire onFocus and immediately re-open the peek over the page.
    restoringFocusRef.current = true;
    clearTimers();
    setPeekArmed(false);
    setDialogOpen(false);
  };

  const title = problemTitle ?? 'this problem';

  return (
    <>
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className={cn('msr-trigger', `msr-trigger--${variant}`, className)}
        aria-label={`Memory scene for ${title}`}
        aria-haspopup="dialog"
        aria-expanded={dialogOpen}
        data-open={peek || dialogOpen ? '' : undefined}
        data-scene-accent={entry?.accent}
        onClick={openDialog}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') scheduleOpen();
        }}
        onPointerLeave={scheduleClose}
        onFocus={(event) => {
          // Focus restored by the closing dialog, or moved here by a tap —
          // neither is a request to peek. Only a keyboard focus opens it.
          if (restoringFocusRef.current) {
            restoringFocusRef.current = false;
            return;
          }
          if (!event.currentTarget.matches(':focus-visible')) return;
          scheduleOpen();
        }}
        onBlur={scheduleClose}
      >
        <BrainIcon aria-hidden="true" />
      </button>

      {peek && !dialogOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={peekRef}
              className="msr-peek"
              aria-hidden="true"
              data-placement={peekLayout?.placement ?? 'above'}
              data-scene-accent={entry?.accent}
              style={
                {
                  left: peekLayout ? `${peekLayout.left}px` : '-9999px',
                  top: peekLayout ? `${peekLayout.top}px` : '0px',
                  width: `${PEEK_WIDTH}px`,
                  visibility: peekLayout ? 'visible' : 'hidden',
                  '--msr-arrow-x': `${peekLayout?.arrowX ?? PEEK_WIDTH / 2}px`,
                } as CSSProperties
              }
              onPointerEnter={clearTimers}
              onPointerLeave={scheduleClose}
            >
              <PeekBody entry={entry} allowed={allowed} />
            </div>,
            document.body,
          )
        : null}

      {dialogOpen && typeof document !== 'undefined' ? (
        /* Boundary sits ABOVE RecallDialog, not inside it: `panelRef` is handed
           to the lazy shell, and a boundary inside would let RecallDialog's
           effects commit against a null ref while the chunk is still in flight
           — the scene accent is applied once and would never be re-applied. */
        <Suspense fallback={null}>
          <RecallDialog
            entry={entry}
            problemId={problemId}
            problemTitle={title}
            allowed={allowed}
            onClose={closeDialog}
          />
        </Suspense>
      ) : null}
    </>
  );
}
