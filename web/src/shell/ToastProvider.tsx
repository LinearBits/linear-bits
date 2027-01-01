/**
 * App-wide toast stack: a React context provider mounted once in `App.tsx`,
 * beside AuthProvider / SiteConfigProvider / ReplayStoreProvider, plus the
 * `useToast` hook its consumers call.
 *
 * It sits at the shell root rather than in `design/components` because it is
 * not a primitive: it owns state, timers and a portal-less fixed overlay, and
 * its consumers are dominated by sync hooks and feature code, not by anything
 * drawing a control.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  XIcon,
} from 'lucide-react';
import { cx } from '@linearbits/design/ui/cx';
import { setAppToastPush } from '@/lib/hooks/toastBridge';
import {
  ToastContext,
  useToast,
  type Toast,
  type ToastAction,
  type ToastApi,
  type ToastTone,
} from '@linearbits/shared/ui/toast';

export { useToast, type Toast, type ToastAction, type ToastApi, type ToastTone };

/**
 * WCAG 2.2.1 asks for at least 20s, or a way to pause. Errors get the longer
 * life: 2.6s destroyed a failure message — and its Dismiss button — before a
 * slower reader had finished the sentence, and the auto-dismiss also raced the
 * pointer to the button. Hovering or focusing the stack pauses every timer, so
 * the control is always reachable.
 */
const TOAST_MS = 6000;
const TOAST_ERROR_MS = 12000;
const MAX_TOASTS = 3;
const DISMISS_SWIPE_THRESHOLD = 80;

/**
 * Distance from the viewport bottom the stack must clear, published on the root
 * by a card that shares its bottom-centre spot (the backend outage notice).
 * Unset, the stack sits at its usual 1rem.
 */
export const TOAST_STACK_OFFSET_VAR = '--toast-stack-offset';

// Shared so `push` keeps one identity outside a provider too — callers list it in
// effect deps, and a fresh no-op per call would re-run those effects every render.

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'good' || tone === 'success') {
    return <CheckCircle2Icon className="h-4 w-4 shrink-0 text-good" aria-hidden="true" />;
  }
  if (tone === 'bad' || tone === 'error') {
    return <AlertCircleIcon className="h-4 w-4 shrink-0 text-bad" aria-hidden="true" />;
  }
  if (tone === 'warn') {
    return <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />;
  }
  return <InfoIcon className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

function ToastItem({
  toast,
  isHeld,
  onDismiss,
}: {
  toast: Toast;
  isHeld: boolean;
  onDismiss: (id: number) => void;
}) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Capturing a press that began on Dismiss or the action retargets its
    // pointerup to this row, so the button's click never fires.
    if (e.target instanceof Element && e.target.closest('button')) return;
    startXRef.current = e.clientX;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors in headless test environments
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const delta = e.clientX - startXRef.current;
    setDragX(delta);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (Math.abs(dragX) >= DISMISS_SWIPE_THRESHOLD) {
      onDismiss(toast.id);
    } else {
      setDragX(0);
    }
  };

  const onPointerCancel = () => {
    setDragging(false);
    setDragX(0);
  };

  const opacity = dragging ? Math.max(0.2, 1 - Math.abs(dragX) / 180) : 1;
  const transform = dragX ? `translateX(${dragX}px)` : undefined;

  const tone = toast.tone;
  const isGood = tone === 'good' || tone === 'success';
  const isBad = tone === 'bad' || tone === 'error';
  const isWarn = tone === 'warn';

  return (
    <div
      role={isBad ? 'alert' : 'status'}
      data-testid="toast-item"
      data-tone={toast.tone}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{
        transform,
        opacity,
        touchAction: 'pan-y',
        userSelect: dragging ? 'none' : undefined,
      }}
      className={cx(
        'pointer-events-auto relative flex max-w-[min(24rem,100%)] shrink-0 items-center gap-2 overflow-hidden rounded-xl border bg-panel px-3 py-2 text-sm font-semibold shadow-theme-lg transition-[transform,opacity] duration-150',
        !dragging && 'animate-[toastPopIn_0.2s_cubic-bezier(0.16,1,0.3,1)]',
        isGood &&
          'border-good/40 text-good shadow-[0_4px_16px_color-mix(in_srgb,var(--good)_18%,transparent)]',
        isBad &&
          'border-bad/40 text-bad shadow-[0_4px_16px_color-mix(in_srgb,var(--bad)_18%,transparent)]',
        isWarn &&
          'border-warn/40 text-warn shadow-[0_4px_16px_color-mix(in_srgb,var(--warn)_18%,transparent)]',
        !isGood && !isBad && !isWarn && 'border-edge text-ink',
      )}
    >
      <ToastIcon tone={toast.tone} />
      <span className="min-w-0 flex-1 wrap-anywhere">{toast.message}</span>
      {toast.action ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(toast.id);
          }}
          className="ms-1 shrink-0 rounded px-2 py-0.5 text-xs font-bold underline transition hover:bg-ink/10 active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-current opacity-65 transition hover:bg-panel/60 hover:opacity-100 active:scale-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current"
        aria-label="Dismiss notification"
      >
        <XIcon className="h-3 w-3" />
      </button>

      {/* Progress countdown bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-current/10">
        <div
          data-testid="toast-progress"
          className="h-full w-full origin-left bg-current/40"
          style={{
            animation: `toastCountdown ${toast.duration}ms linear forwards`,
            animationPlayState: isHeld ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isHeld, setIsHeld] = useState(false);
  const nextId = useRef(1);

  const timers = useRef(
    new Map<number, { remaining: number; startedAt: number; handle: number }>(),
  );

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer.handle);
    timers.current.delete(id);
    setToasts((cur) => cur.filter((t) => t.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    for (const timer of timers.current.values()) window.clearTimeout(timer.handle);
    timers.current.clear();
    setToasts([]);
  }, []);

  // Why the stack is held open. Hover and focus each used to pause and resume
  // on their own, so a second pause charged the elapsed time twice (the toast
  // fell to its 500ms floor) and a second resume armed duplicate timers.
  const holds = useRef(new Set<'pointer' | 'focus'>());

  const arm = useCallback(
    (id: number, remaining: number) => {
      const prior = timers.current.get(id);
      if (prior) window.clearTimeout(prior.handle);
      // A toast that arrives while the stack is held waits, unarmed, for the release.
      const handle = holds.current.size > 0 ? 0 : window.setTimeout(() => dismiss(id), remaining);
      timers.current.set(id, { remaining, startedAt: Date.now(), handle });
    },
    [dismiss],
  );

  const push = useCallback(
    (message: string, tone: ToastTone = 'info', action?: ToastAction) => {
      const id = nextId.current++;
      const duration = tone === 'bad' || tone === 'error' ? TOAST_ERROR_MS : TOAST_MS;
      const evictedIds: number[] = [];
      setToasts((cur) => {
        const nextToasts = [...cur, { id, message, tone, duration, ...(action ? { action } : {}) }];
        while (nextToasts.length > MAX_TOASTS) {
          const evicted = nextToasts.shift();
          if (evicted) evictedIds.push(evicted.id);
        }
        return nextToasts;
      });
      for (const evictedId of evictedIds) {
        const timer = timers.current.get(evictedId);
        if (timer) window.clearTimeout(timer.handle);
        timers.current.delete(evictedId);
      }
      arm(id, duration);
    },
    [arm],
  );

  /** Pause every countdown while a pointer or focus is inside the stack. */
  const hold = useCallback((reason: 'pointer' | 'focus') => {
    const wasHeld = holds.current.size > 0;
    holds.current.add(reason);
    if (!wasHeld) setIsHeld(true);
    if (wasHeld) return;
    const now = Date.now();
    for (const [id, timer] of timers.current) {
      window.clearTimeout(timer.handle);
      timers.current.set(id, {
        ...timer,
        handle: 0,
        startedAt: now,
        remaining: Math.max(500, timer.remaining - (now - timer.startedAt)),
      });
    }
  }, []);

  const release = useCallback(
    (reason: 'pointer' | 'focus') => {
      if (!holds.current.delete(reason) || holds.current.size > 0) return;
      setIsHeld(false);
      for (const [id, timer] of timers.current) arm(id, timer.remaining);
    },
    [arm],
  );

  // Removing the focused toast (its own Dismiss button) never delivers a blur
  // React can see, so the focus hold would outlive it and freeze every later toast.
  const stackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Removing the hovered toast may deliver no pointerleave either, and an
    // empty stack (pointer-events: none) cannot be hovered.
    if (toasts.length === 0 && holds.current.has('pointer')) release('pointer');
    if (!holds.current.has('focus')) return;
    if (!stackRef.current?.contains(document.activeElement)) release('focus');
  }, [toasts, release]);

  useEffect(() => {
    const stop = setAppToastPush(push);
    return () => {
      stop?.();
      setAppToastPush(null);
    };
  }, [push]);

  useEffect(() => {
    const handles = timers.current;
    return () => {
      for (const timer of handles.values()) window.clearTimeout(timer.handle);
      handles.clear();
    };
  }, []);

  // Stable value: without this, every toast push/dismiss re-renders every consumer.
  const api = useMemo<ToastApi>(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <style>{`
        @keyframes toastCountdown {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        @keyframes toastPopIn {
          from {
            opacity: 0;
            transform: translateY(10px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
      <div
        ref={stackRef}
        className="app-toast-stack ph-no-capture pointer-events-none fixed inset-x-0 flex flex-col items-center gap-2 px-4"
        data-analytics-sensitive="true"
        aria-live="polite"
        aria-relevant="additions"
        onPointerEnter={() => hold('pointer')}
        onPointerLeave={() => release('pointer')}
        onFocusCapture={() => hold('focus')}
        onBlurCapture={(event) => {
          // Focus moving between two Dismiss buttons stays inside the stack.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) release('focus');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && toasts.length > 0) {
            event.stopPropagation();
            const newest = toasts[toasts.length - 1];
            if (newest) dismiss(newest.id);
          }
        }}
      >
        {toasts.length >= 2 || (isHeld && toasts.length > 0) ? (
          <div className="pointer-events-auto flex items-center gap-2">
            {isHeld && toasts.length > 0 ? (
              <span
                data-testid="toast-paused-indicator"
                className="rounded-full border border-edge/70 bg-panel px-2 py-0.5 text-[length:var(--fs-2xs)] font-medium uppercase tracking-wider text-ink3 shadow-theme-xs"
              >
                Paused
              </span>
            ) : null}
            {toasts.length >= 2 ? (
              <button
                tabIndex={0}
                type="button"
                onClick={dismissAll}
                className="rounded-full border border-edge/80 bg-panel px-2.5 py-0.5 text-xs font-medium text-ink2 shadow-theme-xs transition hover:border-accent/40 hover:text-ink active:scale-95"
              >
                Clear all ({toasts.length})
              </button>
            ) : null}
          </div>
        ) : null}
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} isHeld={isHeld} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
