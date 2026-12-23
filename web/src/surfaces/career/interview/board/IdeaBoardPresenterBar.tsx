import { useEffect, useRef, type RefObject } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeOffIcon,
  LayoutGridIcon,
  MaximizeIcon,
  MinimizeIcon,
  MonitorPlayIcon,
  MousePointer2Icon,
  XIcon,
} from 'lucide-react';
import type { PresentationSlide } from './ideaBoardPresentation';
import { shortcutFor } from './IdeaBoardInfoPopover';

export interface IdeaBoardPresenterBarProps {
  slides: readonly PresentationSlide[];
  index: number;
  last: number;
  slide: PresentationSlide;
  hint: boolean;
  listOpen: boolean;
  setListOpen: (next: boolean | ((open: boolean) => boolean)) => void;
  gridOpen: boolean;
  consoleOpen: boolean;
  laser: boolean;
  blackout: boolean;
  fullscreen: boolean;
  canFullscreen: boolean;
  slideButtonRef: RefObject<HTMLButtonElement | null>;
  onGo: (next: number) => void;
  onToggleGrid: () => void;
  onToggleConsole: () => void;
  onToggleLaser: () => void;
  onToggleBlackout: () => void;
  onToggleFullscreen: () => void;
  onExit: () => void;
  onHoverChange: (hover: boolean) => void;
}

export function IdeaBoardPresenterBar({
  slides,
  index,
  last,
  slide,
  hint,
  listOpen,
  setListOpen,
  gridOpen,
  consoleOpen,
  laser,
  blackout,
  fullscreen,
  canFullscreen,
  slideButtonRef,
  onGo,
  onToggleGrid,
  onToggleConsole,
  onToggleLaser,
  onToggleBlackout,
  onToggleFullscreen,
  onExit,
  onHoverChange,
}: IdeaBoardPresenterBarProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const whereRef = useRef<HTMLSpanElement>(null);

  // The slide list opens on the current slide and closes when you press or tab away.
  useEffect(() => {
    if (!listOpen) return;
    listRef.current
      ?.querySelector<HTMLButtonElement>('[aria-current="step"]')
      ?.focus({ preventScroll: true });
    const away = (event: Event) => {
      const node = event.target;
      if (node instanceof Node && !whereRef.current?.contains(node)) setListOpen(false);
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('focusin', away);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('focusin', away);
    };
  }, [listOpen, setListOpen]);

  // Arrow keys move through the slide list; Enter or Space picks.
  const onListKey = (event: React.KeyboardEvent<HTMLOListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const nextIdx =
      at < 0
        ? event.key === 'ArrowDown'
          ? 0
          : items.length - 1
        : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[nextIdx]?.focus();
  };

  return (
    <div
      className="idea-present__bar nodrag"
      role="group"
      aria-label="Presentation controls"
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onGo(index - 1)}
        disabled={index === 0}
        aria-label="Previous slide"
        title="Previous (←)"
      >
        <ChevronLeftIcon size={18} />
      </button>
      {hint ? (
        <span className="idea-present__hint" aria-hidden="true">
          <kbd>→</kbd> next · <kbd>{shortcutFor('All slides')}</kbd> all slides ·{' '}
          <kbd>{shortcutFor('Presenter view')}</kbd> presenter view · <kbd>Esc</kbd> end
        </span>
      ) : null}
      <span ref={whereRef} className="idea-present__where">
        <button
          tabIndex={0}
          ref={slideButtonRef}
          type="button"
          className="idea-present__slide-btn"
          aria-expanded={listOpen}
          aria-label={`Slide ${index + 1} of ${slides.length}: ${slide.title}. All slides`}
          onClick={() => setListOpen((open) => !open)}
        >
          <span className="idea-present__count" aria-hidden="true">
            {index + 1}
            <small>/{slides.length}</small>
          </span>
          <span className="idea-present__title" aria-hidden="true">
            {slide.title}
          </span>
        </button>
        {listOpen ? (
          <ol
            ref={listRef}
            className="idea-present__list"
            aria-label="Slides"
            onKeyDown={onListKey}
          >
            {slides.map((entry, at) => (
              <li key={entry.id}>
                <button
                  tabIndex={0}
                  type="button"
                  aria-current={at === index ? 'step' : undefined}
                  onClick={() => {
                    onGo(at);
                    setListOpen(false);
                    slideButtonRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <span className="idea-present__list-num" aria-hidden="true">
                    {at + 1}
                  </span>
                  <span className="idea-present__list-text">
                    <strong>{entry.title}</strong>
                    <small>{entry.eyebrow}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </span>
      <button
        tabIndex={index === last ? -1 : 0}
        type="button"
        onClick={() => onGo(index + 1)}
        disabled={index === last}
        aria-label="Next slide"
        title="Next (→ or Space)"
      >
        <ChevronRightIcon size={18} />
      </button>
      <span className="idea-present__divider" aria-hidden="true" />
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleGrid}
        aria-pressed={gridOpen}
        aria-label="All slides grid"
        title={`All slides (${shortcutFor('All slides')})`}
      >
        <LayoutGridIcon size={16} />
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleConsole}
        aria-pressed={consoleOpen}
        aria-label="Presenter view"
        title={`Presenter view: notes, next slide, timer (${shortcutFor('Presenter view')})`}
      >
        <MonitorPlayIcon size={16} />
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleLaser}
        aria-pressed={laser}
        aria-label="Laser pointer"
        title={`Laser pointer (${shortcutFor('Laser pointer')})`}
      >
        <MousePointer2Icon size={16} />
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleBlackout}
        aria-pressed={blackout}
        aria-label="Blank screen"
        title={`Blank the screen (${shortcutFor('Blank screen')})`}
      >
        <EyeOffIcon size={16} />
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={onToggleFullscreen}
        aria-pressed={fullscreen}
        aria-disabled={!canFullscreen || undefined}
        aria-label="Full screen"
        title={
          canFullscreen
            ? `Full screen (${shortcutFor('Full screen')})`
            : 'Full screen isn’t allowed here — the board fills the window instead'
        }
      >
        {fullscreen ? <MinimizeIcon size={16} /> : <MaximizeIcon size={16} />}
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-present__end"
        onClick={onExit}
        aria-label="End presentation"
        title="End (Esc)"
      >
        <XIcon size={16} /> <span className="idea-present__end-label">End</span>
      </button>
    </div>
  );
}
