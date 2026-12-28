import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { BrainCircuitIcon, ChevronDownIcon } from 'lucide-react';
import { FOCUSABLE_SELECTOR } from '@linearbits/shared/ui/focusable';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import type { AnchoredPopoverAlign } from '@linearbits/shared/ui/useAnchoredPopover';
import { cn } from '@/lib/utils/cn';
import { AiCoachPanel, type AiCoachPanelProps } from './AiCoachPanel';
import './ai-coach.css';

/** Tab stops in the panel, skipping content folded inside a closed `<details>`. */
function tabStops(panel: HTMLElement): HTMLElement[] {
  const candidates = panel.querySelectorAll<HTMLElement>(`${FOCUSABLE_SELECTOR}, summary`);
  return Array.from(candidates).filter((el) => {
    const fold = el.parentElement?.closest('details');
    if (!fold || fold.open) return true;
    return el.tagName === 'SUMMARY' && el.parentElement === fold;
  });
}

type AiCoachPopoverProps = Omit<AiCoachPanelProps, 'compact' | 'inlineAnswer'> & {
  /** Classes for the trigger button. */
  triggerClassName?: string;
  /** Which trigger edge the panel lines up with; it is kept on screen either way. */
  align?: AnchoredPopoverAlign;
  /** Extra tools shown under the coach inside the panel. */
  children?: ReactNode;
};

/**
 * "Ask AI Coach" as a trigger that opens the compact coach in a floating panel,
 * so the page keeps its layout. The coach mounts on first open and then stays
 * mounted while hidden, so closing never drops a request, hint or note.
 */
export function AiCoachPopover({
  triggerClassName,
  align = 'right',
  children,
  ...panelProps
}: AiCoachPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { anchorRef, panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align,
    placement: 'below',
    panelWidth: 360,
    gap: 8,
  });

  const focusedOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      focusedOpen.current = false;
      return;
    }
    if (!pos || focusedOpen.current) return;
    focusedOpen.current = true;
    panelRef.current?.focus({ preventScroll: true });
  }, [open, pos, panelRef]);

  // The trigger sits in scrolling pages; once it scrolls out of sight the
  // panel would hang on with nothing to point at.
  useEffect(() => {
    const trigger = anchorRef.current;
    if (!open || !trigger || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) setOpen(false);
    });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [open, anchorRef]);

  const dismissToTrigger = () => {
    setOpen(false);
    anchorRef.current?.focus();
  };

  const onPanelBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node)) return;
    if (event.currentTarget.contains(next) || anchorRef.current?.contains(next)) return;
    setOpen(false);
  };

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      dismissToTrigger();
      return;
    }
    if (event.key !== 'Tab') return;
    // The panel is portalled to the end of the page: Tab past either edge
    // returns to the trigger instead of wandering off through the document.
    const stops = tabStops(event.currentTarget);
    const first = stops[0];
    const last = stops.at(-1);
    const active = document.activeElement;
    const atStart = active === event.currentTarget || active === first;
    if ((event.shiftKey && atStart) || (!event.shiftKey && (active === last || !last))) {
      event.preventDefault();
      dismissToTrigger();
    }
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        className={cn('ai-coach-launcher', triggerClassName)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-open={open || undefined}
        onClick={() => {
          setMounted(true);
          setOpen((current) => !current);
        }}
      >
        <span className="ai-coach-launcher__mark" aria-hidden="true">
          <BrainCircuitIcon />
        </span>
        Ask AI Coach
        <ChevronDownIcon className="ai-coach-launcher__caret" aria-hidden="true" />
      </button>
      {mounted && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="AI Coach"
              tabIndex={-1}
              hidden={!open}
              data-pager-keys-off=""
              style={open ? panelStyle : undefined}
              className={cn(
                'ai-coach-launcher__panel nowheel border-border-default bg-studio',
                pos ? 'ai-coach-launcher__panel--placed' : 'ai-coach-launcher__panel--measuring',
              )}
              onBlur={onPanelBlur}
              onKeyDown={onPanelKeyDown}
            >
              <AiCoachPanel {...panelProps} compact inlineAnswer />
              {children ? <div className="ai-coach-launcher__extra">{children}</div> : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
