/**
 * Auto-hiding top bars for the interview board. The app header, tab strip
 * and studio transport slide up out of the way and the board takes the whole
 * window; touching the top edge (or tabbing into them) brings them back and
 * reserves their height in the board. A menu open inside them keeps them out. One switch, remembered
 * per browser, turns it off; pointers that cannot hover never hide them.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PanelTopCloseIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import './board-chrome-autohide.css';

const STORAGE_KEY = 'linear-pad:board-chrome-autohide';
const CHANGE_EVENT = 'linear-pad:board-chrome-autohide-change';
const CHROME = ['.app-header', '.app-tab-strip', '.interview-studio-transport'] as const;
/** How far below the bars the pointer may wander before they slide away. */
const LEAVE_MARGIN = 28;
const HIDE_DELAY_MS = 380;
/** The one-time hint that says where the bars went. */
const COACHED_KEY = 'linear-pad:board-chrome-coached';
const COACH_MS = 5200;
const REVEAL_DWELL_MS = 140;

/** True once per browser: the first time the bars tuck away. */
function takeCoachMark(): boolean {
  try {
    if (localStorage.getItem(COACHED_KEY)) return false;
    localStorage.setItem(COACHED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function readSetting(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

/** Whether the board's top bars hide themselves (default on). */
export function useBoardChromeAutoHide(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readSetting, () => true);
  const set = (next: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      // A blocked store keeps the default for this page only.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  return [on, set];
}

function chromeElements(): HTMLElement[] {
  return CHROME.flatMap((selector) => {
    const element = document.querySelector<HTMLElement>(selector);
    return element ? [element] : [];
  });
}

/** Something inside the bars is open or focused, so they must stay. */
function chromeBusy(elements: readonly HTMLElement[]): boolean {
  const active = document.activeElement;
  return elements.some(
    (element) =>
      (active instanceof Node && element.contains(active) && active !== document.body) ||
      !!element.querySelector('[aria-expanded="true"], [data-peek-open]'),
  );
}

export function BoardChromeAutoHide({ enabled }: { enabled: boolean }) {
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const on = enabled && canHover;
  const hideTimer = useRef<number | null>(null);
  const [coach, setCoach] = useState(false);
  const dwellTimer = useRef<number | null>(null);
  // Its own timer, so a re-run of the setup effect (StrictMode) cannot strand it on screen.
  useEffect(() => {
    if (!coach) return;
    const timer = window.setTimeout(() => setCoach(false), COACH_MS);
    return () => window.clearTimeout(timer);
  }, [coach]);

  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>('.app-header');
    // The bars leave the page flow; whatever sat above them (a notice strip) stays.
    const anchor = header?.parentElement ?? null;
    let cachedBottom = 0;
    const measure = () => {
      const top = Math.max(0, anchor?.getBoundingClientRect().top ?? 0);
      const [appHeader, tabs, transport] = CHROME.map((selector) =>
        document.querySelector<HTMLElement>(selector),
      );
      const boardFrame = document.querySelector<HTMLElement>('.idea-board')?.parentElement;
      const chromeBottom =
        top +
        (appHeader?.offsetHeight ?? 0) +
        (tabs?.offsetHeight ?? 0) +
        (transport?.offsetHeight ?? 0);
      cachedBottom = chromeBottom;
      const clearance = Math.max(0, chromeBottom - (boardFrame?.getBoundingClientRect().top ?? 0));
      root.style.setProperty('--board-chrome-top', `${top}px`);
      root.style.setProperty('--board-chrome-header', `${appHeader?.offsetHeight ?? 0}px`);
      root.style.setProperty('--board-chrome-tabs', `${tabs?.offsetHeight ?? 0}px`);
      root.style.setProperty('--board-chrome-transport', `${transport?.offsetHeight ?? 0}px`);
      root.style.setProperty('--board-chrome-clearance', `${clearance}px`);
    };
    // Switched on from inside the bars (the toggle has focus): they stay until focus leaves.
    root.dataset.boardChrome = chromeBusy(chromeElements()) ? 'shown' : 'hidden';
    measure();
    // The hint shows (and is spent) only when the bars really tucked away.
    if (root.dataset.boardChrome === 'hidden' && takeCoachMark()) setCoach(true);
    const observer = new ResizeObserver(measure);
    for (const element of chromeElements()) observer.observe(element);
    if (anchor) observer.observe(anchor);
    const boardFrame = document.querySelector<HTMLElement>('.idea-board')?.parentElement;
    if (boardFrame) observer.observe(boardFrame);
    window.addEventListener('resize', measure, { passive: true });

    const clearTimer = () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    };
    const show = () => {
      clearTimer();
      root.dataset.boardChrome = 'shown';
    };
    const scheduleHide = () => {
      clearTimer();
      hideTimer.current = window.setTimeout(() => {
        hideTimer.current = null;
        if (chromeBusy(chromeElements())) return;
        root.dataset.boardChrome = 'hidden';
      }, HIDE_DELAY_MS);
    };
    const onMove = (event: PointerEvent) => {
      if (root.dataset.boardChrome !== 'shown') return;
      if (event.clientY > cachedBottom + LEAVE_MARGIN) {
        if (hideTimer.current === null) scheduleHide();
      } else {
        clearTimer();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (chromeElements().some((element) => element.contains(event.target as Node))) show();
    };
    const onFocusOut = () => {
      // After focus settles: leaving the bars for the board hides them.
      window.setTimeout(() => {
        if (root.dataset.boardChrome === 'shown' && !chromeBusy(chromeElements())) scheduleHide();
      }, 0);
    };
    // A reveal request from the hot zone at the top edge.
    const onReveal = () => show();
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('linear-pad:board-chrome-reveal', onReveal);
    return () => {
      clearTimer();
      if (dwellTimer.current !== null) window.clearTimeout(dwellTimer.current);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('linear-pad:board-chrome-reveal', onReveal);
      delete root.dataset.boardChrome;
      for (const name of ['top', 'header', 'tabs', 'transport', 'clearance'])
        root.style.removeProperty(`--board-chrome-${name}`);
    };
  }, [on]);

  if (!on) return null;
  return (
    <>
      <div
        className="board-chrome-reveal"
        aria-hidden="true"
        onPointerEnter={() => {
          // A short dwell, so a pointer passing over the top edge does not drop the bars.
          if (dwellTimer.current !== null) window.clearTimeout(dwellTimer.current);
          dwellTimer.current = window.setTimeout(() => {
            dwellTimer.current = null;
            setCoach(false);
            window.dispatchEvent(new Event('linear-pad:board-chrome-reveal'));
          }, REVEAL_DWELL_MS);
        }}
        onPointerLeave={() => {
          if (dwellTimer.current !== null) window.clearTimeout(dwellTimer.current);
          dwellTimer.current = null;
        }}
      >
        <span className="board-chrome-reveal__handle" />
      </div>
      {coach ? (
        <p className="board-chrome-coach" role="status">
          Top bars tucked away for more board — point at the handle at the top to bring them back.
        </p>
      ) : null}
    </>
  );
}

/** The transport's switch for auto-hiding top bars. */
export function BoardChromeToggle({ className }: { className?: string }) {
  const [on, setOn] = useBoardChromeAutoHide();
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
  if (!canHover) return null;
  return (
    <Tooltip
      label={
        on
          ? 'Top bars hide while you work — click to keep them open'
          : 'Hide the top bars while you work'
      }
    >
      <button
        tabIndex={0}
        type="button"
        aria-label="Auto-hide top bars"
        aria-pressed={on}
        onClick={() => setOn(!on)}
        className={className}
      >
        <PanelTopCloseIcon className="h-3.5 w-3.5" />
      </button>
    </Tooltip>
  );
}
