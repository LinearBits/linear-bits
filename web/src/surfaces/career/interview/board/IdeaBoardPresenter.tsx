/**
 * Presentation mode's overlay on the board stage: a spotlight on the current
 * slide, a caption as each slide arrives, a laser pointer, a slide strip and
 * the presenter bar (previous / slide list / next / overview / presenter view
 * / laser / blank / full screen / end), all of which tuck away while the
 * pointer rests; a thin progress bar stays. Click any card to zoom into it;
 * Esc or a click on the empty board comes back.
 *
 * Keys: → ↓ Space PageDown next, ← ↑ PageUp previous, Home / End, a number
 * then Enter jumps, O the overview grid, P presenter view, K laser, B blank,
 * F full screen, Esc steps back (zoom, grid, list) and then ends. Keys typed
 * into a tool card on the slide stay with the card.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenAvailable,
  fullscreenElement,
} from '@linearbits/shared/browser/fullscreen';
import type { PresentationSlide } from './ideaBoardPresentation';
import { screenRect, type Viewport } from './ideaBoardCamera';
import type { Rect } from './ideaBoardGeometry';
import { IdeaBoardSlideThumb, type ThumbScene } from './IdeaBoardSlideThumb';
import { IdeaBoardPresenterConsole } from './IdeaBoardPresenterConsole';
import { LaserLayer, OverviewGrid, usePresenterIdle } from './IdeaBoardPresenterLayers';
import { IdeaBoardPresenterBar } from './IdeaBoardPresenterBar';
import './idea-board-present.css';

const JUMP_MS = 2600;
const CLICK_SLOP = 5;
const PRESENT_HINT_KEY = 'linear-pad:board-present-hinted';
/** The docked presenter view's width plus its margin (see .idea-console[data-docked]). */
const DOCKED_CONSOLE_PX = 404;

/** Full screen where the document allows it; resolves whether it took. */
function goFullscreen(): Promise<boolean> {
  if (!fullscreenAvailable()) return Promise.resolve(false);
  const request = enterFullscreen(document.documentElement);
  return request
    ? request.then(
        () => true,
        () => false,
      )
    : Promise.resolve(false);
}

function leaveFullscreen(): void {
  if (fullscreenElement()) void exitFullscreen()?.catch(() => {});
}

export interface IdeaBoardPresenterProps {
  slides: readonly PresentationSlide[];
  index: number;
  onIndex: (index: number) => void;
  onExit: () => void;
  viewport: Viewport;
  stageRef: React.RefObject<HTMLDivElement | null>;
  /** The board, for slide thumbnails (strip, grid, presenter view). */
  scene?: ThumbScene;
  /** The spotlight in world space; defaults to the slide (none on the overview). */
  spot?: Rect | null;
  /** The card zoomed into, and the switch for it (click a card during the show). */
  zoomed?: string | null;
  onZoom?: (cardId: string | null) => void;
  blank?: boolean;
  onBlank?: (blank: boolean) => void;
  startedAt?: number;
  /** A docked presenter view covers this many px on the right. */
  onSafeRight?: (px: number) => void;
}

/** Keys inside these belong to them (a tool card's votes, the slide list's arrows). */
const OWN_KEYS =
  'input, textarea, select, [contenteditable="true"], .idea-tool, .idea-interview, [role="dialog"], [role="menu"], [aria-modal="true"]';

/** A click on these is the card's own, not a zoom. */
const CARD_CONTROLS =
  'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"], .idea-tool, .idea-interview';

export function IdeaBoardPresenter({
  slides,
  index,
  onIndex,
  onExit,
  viewport,
  stageRef,
  scene,
  spot: spotProp,
  zoomed = null,
  onZoom,
  blank: blankProp,
  onBlank,
  startedAt = 0,
  onSafeRight,
}: IdeaBoardPresenterProps) {
  const slideButtonRef = useRef<HTMLButtonElement>(null);
  const stripRef = useRef<HTMLOListElement>(null);
  const [laser, setLaser] = useState(false);
  const [ownBlank, setOwnBlank] = useState(false);
  const blackout = blankProp ?? ownBlank;
  const onBlankRef = useRef(onBlank);
  onBlankRef.current = onBlank;
  const setBlackout = useCallback(
    (next: boolean | ((on: boolean) => boolean)) => {
      const value = typeof next === 'function' ? next(blackout) : next;
      setOwnBlank(value);
      onBlankRef.current?.(value);
    },
    [blackout],
  );
  const [listOpen, setListOpen] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [jump, setJump] = useState('');
  const [fullscreen, setFullscreen] = useState(() => !!fullscreenElement());
  const [canFullscreen] = useState(() => fullscreenAvailable());
  const [hoverBar, setHoverBar] = useState(false);
  const idle = usePresenterIdle(hoverBar || listOpen);
  const enteredFullscreen = useRef(false);
  const slide = slides[Math.min(index, slides.length - 1)];
  const last = slides.length - 1;

  const go = useCallback(
    (next: number) => {
      setBlackout(false);
      setJump('');
      onIndex(Math.max(0, Math.min(last, next)));
    },
    [onIndex, last, setBlackout],
  );

  const toggleFullscreen = useCallback(() => {
    if (fullscreenElement()) {
      // Leaving full screen by choice keeps the show running (in the full window).
      enteredFullscreen.current = false;
      leaveFullscreen();
    } else
      void goFullscreen().then((entered) => {
        if (entered) enteredFullscreen.current = true;
      });
  }, []);

  // Full screen on start (when the document allows it; the board fills the
  // window either way); the browser's own exit (Esc in full screen never
  // reaches the page) ends the show.
  useEffect(() => {
    if (!fullscreenElement())
      void goFullscreen().then((entered) => {
        if (entered) enteredFullscreen.current = true;
      });
    const onChange = () => {
      const on = !!fullscreenElement();
      setFullscreen(on);
      if (!on && enteredFullscreen.current) {
        enteredFullscreen.current = false;
        onExit();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
      if (enteredFullscreen.current) {
        enteredFullscreen.current = false;
        leaveFullscreen();
      }
    };
    // Once per show; onExit is read through the closure of the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus moves to the presenter and, after the show, back where it came from.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    slideButtonRef.current?.focus({ preventScroll: true });
    return () => {
      const target =
        before?.isConnected && before.offsetParent !== null
          ? before
          : document.querySelector<HTMLElement>('[aria-label="Present board"]');
      requestAnimationFrame(() => {
        if (!target) return;
        // A quiet return: the button's hover preview should not pop open for it.
        target.dataset.peekSuppress = '';
        target.focus({ preventScroll: true });
        window.setTimeout(() => delete target.dataset.peekSuppress, 0);
      });
    };
  }, []);

  // The strip keeps the current slide in sight.
  useEffect(() => {
    stripRef.current
      ?.querySelector<HTMLElement>('[aria-current="step"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [index]);

  // A typed slide number waits for Enter, and is forgotten after a pause.
  useEffect(() => {
    if (!jump) return;
    const timer = window.setTimeout(() => setJump(''), JUMP_MS);
    return () => window.clearTimeout(timer);
  }, [jump]);

  // The first show in a browser names the keys once.
  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(PRESENT_HINT_KEY)) return;
      localStorage.setItem(PRESENT_HINT_KEY, '1');
    } catch {
      return;
    }
    setHint(true);
    const timer = window.setTimeout(() => setHint(false), 4500);
    return () => window.clearTimeout(timer);
  }, []);

  // Click a card to zoom into it; a click on the empty board comes back.
  const onZoomRef = useRef(onZoom);
  onZoomRef.current = onZoom;
  const zoomedRef = useRef(zoomed);
  zoomedRef.current = zoomed;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !onZoomRef.current) return;
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onClick = (event: MouseEvent) => {
      const start = down;
      down = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP)
        return;
      const target = event.target as Element | null;
      if (!target || target.closest('.idea-present, .idea-audience')) return;
      const card = target.closest<HTMLElement>('[data-note-id]');
      if (card) {
        if (target.closest(CARD_CONTROLS) && target.closest(CARD_CONTROLS) !== card) return;
        const id = card.dataset.noteId ?? null;
        onZoomRef.current?.(id === zoomedRef.current ? null : id);
      } else if (zoomedRef.current) onZoomRef.current?.(null);
    };
    stage.addEventListener('pointerdown', onDown, true);
    stage.addEventListener('click', onClick);
    return () => {
      stage.removeEventListener('pointerdown', onDown, true);
      stage.removeEventListener('click', onClick);
    };
  }, [stageRef]);

  // The presenter owns the keyboard while the show runs (capture phase, ahead of the board).
  const onKey = useCallback(
    (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as Element | null;
      // Blanked: any key just brings the slide back (as in Keynote).
      if (blackout && !['Shift', 'Alt', 'Meta', 'Control', 'Tab'].includes(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setBlackout(false);
        return;
      }
      const inGrid = !!target?.closest?.('.idea-present__grid');
      if (target?.closest?.(OWN_KEYS) && !inGrid) {
        // Esc inside a tool card hands the keys back to the show; a second Esc ends it.
        // A dialog or menu (in a card or not) closes itself first.
        if (
          event.key === 'Escape' &&
          !target.closest('[role="dialog"], [role="menu"], [aria-modal="true"]') &&
          target.closest('.idea-tool, .idea-interview')
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          slideButtonRef.current?.focus({ preventScroll: true });
        }
        return;
      }
      if (target?.closest?.('.idea-present__list') && event.key !== 'Escape') return;
      if (inGrid && /^(Arrow|Enter$| $)/.test(event.key)) return;
      const onButton = !!target?.closest?.('button');
      let handled = true;
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          go(index + 1);
          break;
        case ' ':
          // A focused button keeps Space for itself.
          if (onButton) handled = false;
          else go(index + 1);
          break;
        case 'Enter':
          if (jump) go(Number(jump) - 1);
          else if (onButton) handled = false;
          else go(index + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          go(index - 1);
          break;
        case 'Backspace':
          if (jump) setJump((digits) => digits.slice(0, -1));
          else go(index - 1);
          break;
        case 'Home':
          go(0);
          break;
        case 'End':
          go(last);
          break;
        case 'Escape':
          if (jump) setJump('');
          else if (gridOpen) {
            setGridOpen(false);
            slideButtonRef.current?.focus({ preventScroll: true });
          } else if (listOpen) {
            setListOpen(false);
            slideButtonRef.current?.focus({ preventScroll: true });
          } else if (zoomedRef.current && onZoomRef.current) onZoomRef.current(null);
          else onExit();
          break;
        default: {
          const key = event.key.toLowerCase();
          if (/^[0-9]$/.test(event.key)) {
            setJump((digits) => (digits + event.key).replace(/^0+/, '').slice(0, 3));
          } else if (key === 'k') setLaser((on) => !on);
          else if (key === 'f') toggleFullscreen();
          else if (key === 'b' || event.key === '.') setBlackout((on) => !on);
          else if (key === 'o' || key === 'g') {
            setGridOpen((open) => !open);
            setListOpen(false);
          } else if (key === 'p') setConsoleOpen((open) => !open);
          else handled = false;
        }
      }
      if (handled) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    [go, index, last, listOpen, gridOpen, jump, blackout, onExit, toggleFullscreen, setBlackout],
  );
  useEffect(() => {
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onKey]);

  if (!slide) return null;
  const worldSpot =
    spotProp !== undefined ? spotProp : slide.kind === 'overview' ? null : slide.rect;
  const spotBox = worldSpot ? screenRect(worldSpot, viewport) : null;
  const spot = spotBox
    ? {
        left: spotBox.x - 14,
        top: spotBox.y - 14,
        width: spotBox.width + 28,
        height: spotBox.height + 28,
      }
    : null;

  return (
    <div
      className="idea-present"
      data-laser={laser || undefined}
      data-idle={idle || undefined}
      data-blackout={blackout || undefined}
      data-zoomed={zoomed ? '' : undefined}
      data-console={consoleOpen || undefined}
    >
      {spot ? <div className="idea-present__spot" style={spot} aria-hidden="true" /> : null}
      {laser ? <LaserLayer stageRef={stageRef} /> : null}
      {blackout ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-present__blackout"
          aria-label="Show the board again"
          onClick={() => setBlackout(false)}
        />
      ) : null}
      <div key={slide.id} className="idea-present__caption" aria-hidden="true" title={slide.title}>
        <span>{slide.eyebrow}</span>
        <strong>{slide.title}</strong>
      </div>
      {zoomed ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-present__unzoom nodrag"
          onClick={() => onZoom?.(null)}
          title="Back to the slide (Esc)"
        >
          Back to the slide <kbd>Esc</kbd>
        </button>
      ) : null}
      {jump ? (
        <div className="idea-present__jump" role="status">
          Go to slide <strong>{jump}</strong>
          <kbd>Enter</kbd>
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {`Slide ${index + 1} of ${slides.length}: ${slide.title}`}
      </p>
      <div className="idea-present__progress" aria-hidden="true">
        <span style={{ width: `${((index + 1) / slides.length) * 100}%` }} />
      </div>
      {gridOpen ? (
        <OverviewGrid
          slides={slides}
          index={index}
          scene={scene}
          onPick={(at) => {
            go(at);
            setGridOpen(false);
            slideButtonRef.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
      {scene && slides.length > 1 && !gridOpen ? (
        <ol
          ref={stripRef}
          className="idea-present__strip nodrag"
          aria-label="Slide strip"
          onPointerEnter={() => setHoverBar(true)}
          onPointerLeave={() => setHoverBar(false)}
        >
          {slides.map((entry, at) => (
            <li key={entry.id}>
              <button
                type="button"
                tabIndex={-1}
                aria-current={at === index ? 'step' : undefined}
                aria-label={`Go to slide ${at + 1}: ${entry.title}`}
                title={`${at + 1}. ${entry.title}`}
                onClick={() => go(at)}
              >
                <IdeaBoardSlideThumb slide={entry} scene={scene} />
                <span>{at + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <IdeaBoardPresenterBar
        slides={slides}
        index={index}
        last={last}
        slide={slide}
        hint={hint}
        listOpen={listOpen}
        setListOpen={setListOpen}
        gridOpen={gridOpen}
        consoleOpen={consoleOpen}
        laser={laser}
        blackout={blackout}
        fullscreen={fullscreen}
        canFullscreen={canFullscreen}
        slideButtonRef={slideButtonRef}
        onGo={go}
        onToggleGrid={() => {
          setGridOpen((open) => !open);
          setListOpen(false);
        }}
        onToggleConsole={() => setConsoleOpen((open) => !open)}
        onToggleLaser={() => setLaser((on) => !on)}
        onToggleBlackout={() => setBlackout((on) => !on)}
        onToggleFullscreen={toggleFullscreen}
        onExit={onExit}
        onHoverChange={setHoverBar}
      />
      {consoleOpen ? (
        <IdeaBoardPresenterConsole
          slides={slides}
          index={index}
          scene={scene}
          startedAt={startedAt}
          onGo={go}
          onClose={() => setConsoleOpen(false)}
          onKey={onKey}
          onDockedChange={(docked) => onSafeRight?.(docked ? DOCKED_CONSOLE_PX : 0)}
        />
      ) : null}
    </div>
  );
}
