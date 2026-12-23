import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { BrainIcon } from 'lucide-react';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { cn } from '@/lib/utils/cn';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { readableScenes } from './sceneLock';
import { resolveSceneBookProblemId } from './sceneBookIndex';
import { loadSceneBookEntry } from './sceneRecallLoader';
import type { SceneBookEntry } from './sceneBookTypes';
import {
  PEEK_WIDTH,
  PeekBody,
  clearPeekTimers,
  layoutPeek,
  type PeekLayout,
  type PeekTimers,
} from './MemoryScenePeek';
import { RecallDialog } from './MemorySceneRecallDialog';
import './scene-book.css';
import './memory-scene-recall.css';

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
