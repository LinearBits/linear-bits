import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils/cn';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { LIBRARY_HOVER_DELAY_MS } from '@/store/study/libraryPreview';

export function LibraryHoverCard({
  content,
  children,
  className,
  disabled = false,
}: {
  content: ReactNode;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const delayRef = useRef<number | null>(null);
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const hide = useCallback(() => {
    if (delayRef.current != null) window.clearTimeout(delayRef.current);
    delayRef.current = null;
    setOpen(false);
    setCoords(null);
  }, []);

  const place = useCallback(() => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.min(rect.right + 10, window.innerWidth - 276);
    const top = Math.min(Math.max(8, rect.top - 4), window.innerHeight - 180);
    setCoords({ top, left: Math.max(8, left) });
    setOpen(true);
  }, []);

  const reveal = useCallback(() => {
    if (disabled || open) return;
    if (delayRef.current != null) return;
    delayRef.current = window.setTimeout(place, readReducedMotion() ? 0 : LIBRARY_HOVER_DELAY_MS);
  }, [disabled, open, place]);

  useEffect(
    () => () => {
      if (delayRef.current != null) window.clearTimeout(delayRef.current);
      delayRef.current = null;
    },
    [],
  );
  useEffect(() => {
    if (disabled) hide();
  }, [disabled, hide]);

  // The card is portalled away from its trigger, so nothing ties the two
  // together for assistive tech unless the trigger names it while it shows.
  useEffect(() => {
    if (!open) return;
    const target = rootRef.current?.querySelector<HTMLElement>(
      'a[href], button, input, [tabindex]',
    );
    if (!target) return;
    const previous = target.getAttribute('aria-describedby');
    target.setAttribute('aria-describedby', previous ? `${previous} ${tooltipId}` : tooltipId);
    return () => {
      if (previous === null) target.removeAttribute('aria-describedby');
      else target.setAttribute('aria-describedby', previous);
    };
  }, [open, tooltipId]);

  return (
    <span
      ref={rootRef}
      className={cn('studio-library-hover', className)}
      onMouseEnter={reveal}
      onMouseOver={reveal}
      onMouseLeave={hide}
      onFocus={reveal}
      onBlur={hide}
    >
      {children}
      {open && coords && typeof document !== 'undefined'
        ? createPortal(
            <div
              id={tooltipId}
              role="tooltip"
              data-testid="library-hover-card"
              className="studio-library-hover__card"
              style={{ top: coords.top, left: coords.left }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
