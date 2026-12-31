/**
 * Presenter view: the current and next slide, the speaker notes, and the
 * show's timers. It opens in its own window (drag it to your laptop screen
 * and share or project the board's), and docks inside the board when the
 * browser blocks pop-ups. The audience never sees it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import type { PresentationSlide } from './ideaBoardPresentation';
import { IdeaBoardSlideThumb, type ThumbScene } from './IdeaBoardSlideThumb';
import { shortcutFor } from './IdeaBoardInfoPopover';

const WINDOW_NAME = 'linear-pad-presenter-view';
const NOTES_SIZES = [14, 16, 19, 23, 28];

/** mm:ss, or h:mm:ss past an hour. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/**
 * A pop-up window to render into, carrying the page's styles and theme.
 * `null` while opening, `'blocked'` when the browser refused one.
 */
function usePopup(
  enabled: boolean,
  onClosed: () => void,
  onKey: (event: KeyboardEvent) => void,
): HTMLElement | null | 'blocked' {
  const [host, setHost] = useState<HTMLElement | null | 'blocked'>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    if (!enabled) return;
    let popup: Window | null = null;
    let body: HTMLElement | null = null;
    try {
      popup = window.open('', WINDOW_NAME, 'popup=yes,width=980,height=660');
      body = popup?.document?.body ?? null;
    } catch {
      popup = null;
      body = null;
    }
    if (!popup || !body) {
      setHost('blocked');
      return;
    }
    const doc = popup.document;
    doc.title = 'Presenter view';
    // Mirror the app's styles and theme, and keep up while the pop-up is open:
    // a lazy chunk adds its stylesheet, the theme changes.
    const STYLES = 'style, link[rel="stylesheet"]';
    doc.head.replaceChildren(
      ...[...document.head.querySelectorAll(STYLES)].map((node) => node.cloneNode(true)),
    );
    const copyTheme = () => {
      for (const attr of [...doc.documentElement.attributes])
        if (!document.documentElement.hasAttribute(attr.name))
          doc.documentElement.removeAttribute(attr.name);
      for (const attr of [...document.documentElement.attributes])
        doc.documentElement.setAttribute(attr.name, attr.value);
      delete doc.documentElement.dataset.boardPresenting;
    };
    copyTheme();
    const styleWatch = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element && node.matches(STYLES))
            doc.head.append(node.cloneNode(true));
    });
    styleWatch.observe(document.head, { childList: true });
    const themeWatch = new MutationObserver(copyTheme);
    themeWatch.observe(document.documentElement, { attributes: true });
    const root = doc.createElement('div');
    root.className = 'idea-console-root';
    doc.body.replaceChildren(root);
    doc.body.style.margin = '0';
    doc.body.style.background = 'var(--bg)';
    setHost(root);
    const closed = () => onClosedRef.current();
    const key = (event: KeyboardEvent) => onKeyRef.current(event);
    const closePopup = () => popup?.close();
    popup.addEventListener('pagehide', closed);
    popup.addEventListener('keydown', key, true);
    window.addEventListener('pagehide', closePopup);
    return () => {
      styleWatch.disconnect();
      themeWatch.disconnect();
      window.removeEventListener('pagehide', closePopup);
      popup?.removeEventListener('pagehide', closed);
      popup?.removeEventListener('keydown', key, true);
      popup?.close();
      setHost(null);
    };
  }, [enabled]);
  return host;
}

export interface PresenterConsoleProps {
  slides: readonly PresentationSlide[];
  index: number;
  scene?: ThumbScene | undefined;
  startedAt: number;
  onGo: (index: number) => void;
  onClose: () => void;
  /** The presenter's key handler, so the pop-up drives the show too. */
  onKey: (event: KeyboardEvent) => void;
  /** Dock inside the board instead of trying a pop-up. */
  docked?: boolean;
  /** Told whether the view docked inside the board (pop-ups blocked). */
  onDockedChange?: (docked: boolean) => void;
}

function ConsoleBody({
  slides,
  index,
  scene,
  startedAt,
  onGo,
  onClose,
  docked,
}: Omit<PresenterConsoleProps, 'onKey' | 'onDockedChange'> & { docked: boolean }) {
  const now = useNow();
  const [slideAt, setSlideAt] = useState(() => Date.now());
  const [origin, setOrigin] = useState(startedAt || Date.now());
  const [size, setSize] = useState(1);
  useEffect(() => setSlideAt(Date.now()), [index]);
  useEffect(() => {
    if (startedAt) setOrigin(startedAt);
  }, [startedAt]);
  const slide = slides[index];
  const next = slides[index + 1];
  const thumb = (entry: PresentationSlide) =>
    scene ? (
      <IdeaBoardSlideThumb slide={entry} scene={scene} className="idea-console__thumb" />
    ) : null;
  if (!slide) return null;
  return (
    <div
      className="idea-console"
      data-docked={docked || undefined}
      role="region"
      aria-label="Presenter view"
    >
      <header className="idea-console__head">
        <span className="idea-console__clock" title="Time in the show">
          {formatClock(now - origin)}
        </span>
        <span className="idea-console__lap" title="Time on this slide">
          this slide {formatClock(now - slideAt)}
        </span>
        <button
          tabIndex={0}
          type="button"
          className="idea-console__icon"
          onClick={() => {
            setOrigin(Date.now());
            setSlideAt(Date.now());
          }}
          aria-label="Restart the timer"
          title="Restart the timer"
        >
          <RotateCcwIcon size={14} />
        </button>
        <span className="idea-console__time" aria-label="Clock">
          {new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </span>
        <button
          tabIndex={0}
          type="button"
          className="idea-console__icon"
          onClick={onClose}
          aria-label="Close presenter view"
          title={`Close presenter view (${shortcutFor('Presenter view')})`}
        >
          <XIcon size={15} />
        </button>
      </header>
      <div className="idea-console__slides">
        <figure className="idea-console__now">
          {thumb(slide)}
          <figcaption>
            <span>
              {index + 1} / {slides.length} · {slide.eyebrow}
            </span>
            <strong>{slide.title}</strong>
          </figcaption>
        </figure>
        <figure className="idea-console__next">
          {next ? thumb(next) : <div className="idea-console__end">End of show</div>}
          <figcaption>
            <span>Next</span>
            <strong>{next ? next.title : '—'}</strong>
          </figcaption>
        </figure>
      </div>
      <section className="idea-console__notes" aria-label="Speaker notes" data-screen-private>
        <div className="idea-console__notes-head">
          <span>Notes</span>
          <button
            tabIndex={0}
            type="button"
            className="idea-console__icon"
            onClick={() => setSize((s) => Math.max(0, s - 1))}
            aria-label="Smaller notes"
          >
            <MinusIcon size={13} />
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-console__icon"
            onClick={() => setSize((s) => Math.min(NOTES_SIZES.length - 1, s + 1))}
            aria-label="Larger notes"
          >
            <PlusIcon size={13} />
          </button>
        </div>
        <p style={{ fontSize: NOTES_SIZES[size] }} data-empty={!slide.notes || undefined}>
          {slide.notes || 'No notes for this slide. Add them in Slides → Notes and framing.'}
        </p>
      </section>
      <footer className="idea-console__foot">
        <button tabIndex={0} type="button" onClick={() => onGo(index - 1)} disabled={index === 0}>
          <ChevronLeftIcon size={16} /> Previous
        </button>
        <button
          tabIndex={0}
          type="button"
          data-primary=""
          onClick={() => onGo(index + 1)}
          disabled={index === slides.length - 1}
        >
          Next <ChevronRightIcon size={16} />
        </button>
      </footer>
    </div>
  );
}

export function IdeaBoardPresenterConsole(props: PresenterConsoleProps) {
  const { docked = false, onClose, onKey, onDockedChange } = props;
  const host = usePopup(!docked, onClose, onKey);
  const inBoard = docked || host === 'blocked';
  const onDockedRef = useRef(onDockedChange);
  onDockedRef.current = onDockedChange;
  useEffect(() => {
    onDockedRef.current?.(inBoard);
    return () => onDockedRef.current?.(false);
  }, [inBoard]);
  if (inBoard) return <ConsoleBody {...props} docked />;
  if (!host) return null;
  return createPortal(<ConsoleBody {...props} docked={false} />, host) as ReactNode;
}
