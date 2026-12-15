import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Settings, Star, X } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import { DojoProgressBar } from './shared';
import { DojoSettings } from './DojoSettings';
import { MuteButton } from './DojoMuteButton';
import { containDojoModalKey } from './dojoModalKeyboard';

type ChromePanel = 'settings' | null;

function RestartButton({ onRestart }: { onRestart: () => void }) {
  const handleRestart = useCallback(() => {
    playDojoClick();
    onRestart();
  }, [onRestart]);

  return (
    <Tooltip label="Restart level">
      <button
        type="button"
        aria-label="Restart level"
        onClick={handleRestart}
        className="dojo-chrome-bar__btn dojo-chrome-bar__btn--restart"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </Tooltip>
  );
}

function ChromePopover({
  open,
  onClose,
  anchorRef,
  title,
  subtitle,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  title: string;
  subtitle?: string;
  children: ReactNode;
  labelledBy: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useFocusTrap(open && pos !== null, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '[data-dojo-popover-close]',
    restoreFocusRef: anchorRef,
  });

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = 280;
      const height = 360;
      let left = rect.right + 8;
      let top = rect.top + rect.height / 2 - height / 2;
      if (left + width > window.innerWidth - 8) {
        left = Math.max(8, rect.left - width - 8);
      }
      top = Math.max(8, Math.min(top, window.innerHeight - height - 8));
      setPos((current) =>
        current?.top === top && current?.left === left ? current : { top, left },
      );
    };
    const frame = createAnimationFrameScheduler(update);
    frame.schedule();
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, true);
      frame.cancel();
    };
  }, [open, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open, onClose, anchorRef]);

  if (!open || !pos || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      className="dojo-chrome-popover"
      style={{ top: pos.top, left: pos.left }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onKeyDown={(event) => containDojoModalKey(event)}
    >
      <header className="dojo-chrome-popover__head">
        <div className="min-w-0 flex-1">
          <p id={labelledBy} className="truncate text-base font-semibold text-ink">
            {title}
          </p>
          {subtitle ? (
            <p className="truncate text-[length:var(--fs-2xs)] text-ink3">{subtitle}</p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="dojo-chrome-popover__close grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-edge text-ink3 transition hover:bg-panel2 hover:text-ink"
          data-dojo-popover-close
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <div className="dojo-chrome-popover__body">{children}</div>
    </div>,
    document.body,
  );
}

/** Settings / Mute / Restart / progress — compact footer strip in the levels sidebar. */
export const DojoChromeBar = memo(function DojoChromeBar({
  completedCount,
  levelCount,
  totalStars,
  maxStars,
  onRestart,
}: {
  completedCount: number;
  levelCount: number;
  totalStars: number;
  maxStars: number;
  onRestart: () => void;
}) {
  const [panel, setPanel] = useState<ChromePanel>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const settingsTitleId = useId();
  const handleClosePanel = useCallback(() => setPanel(null), []);

  return (
    <>
      <div className="dojo-chrome-bar" aria-label="Dojo controls">
        <div className="dojo-chrome-bar__row">
          <Tooltip label="Settings">
            <button
              ref={settingsBtnRef}
              type="button"
              aria-label="Settings"
              aria-expanded={panel === 'settings'}
              onClick={() => setPanel((prev) => (prev === 'settings' ? null : 'settings'))}
              className={cn(
                'dojo-chrome-bar__btn',
                panel === 'settings' && 'dojo-chrome-bar__btn--active',
              )}
            >
              <Settings className="h-4 w-4" />
            </button>
          </Tooltip>
          <MuteButton />
          <RestartButton onRestart={onRestart} />
          <span className="dojo-chrome-bar__meta tabular-nums">
            {completedCount}/{levelCount}
          </span>
          <span className="dojo-chrome-bar__meta dojo-chrome-bar__stars tabular-nums">
            <Star className="h-3.5 w-3.5 fill-current text-warn" aria-hidden />
            {totalStars}/{maxStars}
          </span>
        </div>
        <DojoProgressBar value={completedCount} max={levelCount} />
      </div>

      <ChromePopover
        open={panel === 'settings'}
        onClose={handleClosePanel}
        anchorRef={settingsBtnRef}
        title="Settings"
        subtitle="Theme · accent · sound"
        labelledBy={settingsTitleId}
      >
        <DojoSettings />
      </ChromePopover>
    </>
  );
});
