import { forwardRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { useSwipe } from './useSwipe';

interface SwipeFrameProps {
  onNext: () => void;
  onPrev: () => void;
  enabled: boolean;
  dir: 1 | -1;
  children: ReactNode;
}

/**
 * Owns the live swipe gesture (`useSwipe`'s dx/dragging state churns on every
 * pointermove). Isolating it here means a drag only re-renders this thin
 * wrapper — the active card passed in as `children` is a stable element from
 * the parent's last render and React skips re-rendering it mid-gesture.
 */
export const SwipeFrame = forwardRef<HTMLDivElement, SwipeFrameProps>(function SwipeFrame(
  { onNext, onPrev, enabled, dir, children },
  ref,
) {
  const swipe = useSwipe({ onNext, onPrev, enabled });

  return (
    <div
      {...swipe.bind}
      className="mobile-deck-viewport relative flex min-h-0 flex-1 flex-col"
      style={{ touchAction: 'pan-y' }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        className={cn(
          'flex min-h-0 flex-1 flex-col outline-none',
          !swipe.dragging && (dir === 1 ? 'mobile-card-enter-next' : 'mobile-card-enter-prev'),
        )}
        style={
          swipe.dragging
            ? {
                transform: `translateX(${swipe.dx}px)`,
                opacity: 1 - Math.min(Math.abs(swipe.dx) / 520, 0.3),
                userSelect: 'none',
                WebkitUserSelect: 'none',
              }
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
});
