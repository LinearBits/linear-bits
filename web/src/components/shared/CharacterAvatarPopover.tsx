import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { cn } from '@/lib/utils/cn';
import './character-avatar-popover.css';

const REVEAL_MS = 280;

/** Opening one character card closes any other, so two bios never stack. */
const OPEN_POPOVERS_TOKEN = createRuntimeToken<Set<() => void>>('CharacterAvatarPopovers');

function closeOtherPopovers(openPopovers: Set<() => void>, current: () => void) {
  for (const close of openPopovers) {
    if (close !== current) close();
  }
}

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Hover and keyboard-focus card for a cast face: name, role, and the
 * character's own description. The card is portalled so room frames and
 * overflow clipping cannot bury it.
 */
export function CharacterAvatarPopover({
  name,
  subtitle,
  description,
  children,
  className,
  onMouseEnter,
  onMouseLeave,
  onFocusCapture,
  onBlurCapture,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & {
  readonly name: string;
  readonly subtitle?: string | undefined;
  readonly description: string;
  readonly children: ReactNode;
}) {
  const text = description.trim();
  const runtime = useAppRuntime();
  const openPopovers = runtime.get(OPEN_POPOVERS_TOKEN, () => new Set<() => void>());
  const rootRef = useRef<HTMLSpanElement>(null);
  const delayRef = useRef<number | null>(null);
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties | null>(null);

  const clearDelay = useCallback(() => {
    if (delayRef.current == null) return;
    window.clearTimeout(delayRef.current);
    delayRef.current = null;
  }, []);

  const dismiss = useCallback(() => {
    setOpen(false);
    setStyle(null);
  }, []);

  const hide = useCallback(() => {
    clearDelay();
    dismiss();
  }, [clearDelay, dismiss]);

  const measure = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(264, Math.max(160, window.innerWidth - 16));
    const left = Math.max(
      8,
      Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8),
    );
    const placeBelow = rect.top < 148;
    const next: CSSProperties = {
      left,
      width,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      transform: placeBelow ? undefined : 'translateY(-100%)',
    };
    setStyle((prev) =>
      prev !== null &&
      prev.left === next.left &&
      prev.width === next.width &&
      prev.top === next.top &&
      prev.transform === next.transform
        ? prev
        : next,
    );
  }, []);

  const reveal = useCallback(() => {
    if (!text) return;
    clearDelay();
    delayRef.current = window.setTimeout(
      () => {
        closeOtherPopovers(openPopovers, dismiss);
        measure();
        setOpen(true);
      },
      reducedMotion() ? 0 : REVEAL_MS,
    );
  }, [clearDelay, dismiss, measure, openPopovers, text]);

  useEffect(() => {
    openPopovers.add(dismiss);
    return () => {
      openPopovers.delete(dismiss);
      clearDelay();
    };
  }, [clearDelay, dismiss, openPopovers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hide, open]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    const frame = createAnimationFrameScheduler(measure);
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      frame.cancel();
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, true);
    };
  }, [measure, open]);

  if (!text) {
    return (
      <span className={className} {...rest}>
        {children}
      </span>
    );
  }

  const showFromFocus = (event: FocusEvent<HTMLSpanElement>) => {
    onFocusCapture?.(event);
    const target = event.target;
    if (target instanceof HTMLElement && target.matches(':focus-visible')) reveal();
  };

  return (
    <span
      {...rest}
      ref={rootRef}
      className={cn('char-avatar-popover', className)}
      aria-describedby={
        open
          ? [rest['aria-describedby'], tooltipId].filter(Boolean).join(' ')
          : rest['aria-describedby']
      }
      onMouseEnter={(event: MouseEvent<HTMLSpanElement>) => {
        onMouseEnter?.(event);
        reveal();
      }}
      onMouseLeave={(event: MouseEvent<HTMLSpanElement>) => {
        onMouseLeave?.(event);
        hide();
      }}
      onFocusCapture={showFromFocus}
      onBlurCapture={(event: FocusEvent<HTMLSpanElement>) => {
        onBlurCapture?.(event);
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
      }}
    >
      {children}
      {open && style
        ? createPortal(
            <div id={tooltipId} role="tooltip" className="char-avatar-popover__card" style={style}>
              <p className="char-avatar-popover__name">{name}</p>
              {subtitle ? <p className="char-avatar-popover__subtitle">{subtitle}</p> : null}
              <p className="char-avatar-popover__body">{text}</p>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
