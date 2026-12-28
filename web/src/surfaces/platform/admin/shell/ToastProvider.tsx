import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, InfoIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import {
  ToastContext as SharedToastContext,
  type ToastAction,
  type ToastApi as SharedToastApi,
  type ToastTone as SharedToastTone,
} from '@linearbits/shared/ui/toast';
import { cn } from '@linearbits/shared/ui/cn';
import type { ToastVariant } from '@admin/lib/mutationResult';

export type { ToastVariant };
type Toast = {
  id: number;
  message: string;
  variant: ToastVariant;
  action: ToastAction | undefined;
};
type ToastApi = {
  toast: (message: string, variant?: ToastVariant, action?: ToastAction) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** Fire a transient notification. Must be used under ToastProvider. */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    if (import.meta.env.DEV) {
      throw new Error('useToast must be used within ToastProvider');
    }
    return { toast: () => undefined };
  }
  return ctx;
}

const ICONS = { good: CheckIcon, bad: TriangleAlertIcon, info: InfoIcon } as const;

/**
 * Failures stay until dismissed, so a burst of them (a bulk action failing row
 * by row) used to stack past the top of the viewport and bury the console. The
 * oldest beyond this many leave to make room.
 */
const MAX_TOASTS = 4;
const ACCENT: Record<ToastVariant, string> = {
  good: 'text-good',
  bad: 'text-bad',
  info: 'text-accent',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const timersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = 'info', action?: ToastAction) => {
      const id = ++idRef.current;
      setToasts((list) => {
        const next = [...list, { id, message, variant, action }];
        const overflow = next.slice(0, Math.max(0, next.length - MAX_TOASTS));
        for (const dropped of overflow) {
          const timer = timersRef.current.get(dropped.id);
          if (timer !== undefined) clearTimeout(timer);
          timersRef.current.delete(dropped.id);
        }
        return overflow.length ? next.slice(overflow.length) : next;
      });
      // Failures are the only place the server's own message surfaces, and it
      // is frequently a constraint or validation detail worth reading twice.
      // They stay until dismissed; successes still expire on their own.
      if (variant !== 'bad')
        timersRef.current.set(
          id,
          // An offer to undo needs longer to read and reach.
          setTimeout(() => dismiss(id), action ? 8000 : 4200),
        );
    },
    [dismiss],
  );

  const existingSharedToast = useContext(SharedToastContext);

  // 25+ files across the admin console consume useToast() — a fresh object here
  // re-renders every one of them on every ToastProvider render, not just when a
  // toast actually fires.
  const api = useMemo<ToastApi>(() => ({ toast }), [toast]);
  const sharedApi = useMemo<SharedToastApi>(
    () => ({
      push: (message: string, tone: SharedToastTone = 'info', action?: ToastAction) =>
        toast(
          message,
          tone === 'bad' || tone === 'error'
            ? 'bad'
            : tone === 'good' || tone === 'success'
              ? 'good'
              : 'info',
          action,
        ),
    }),
    [toast],
  );

  const tree = (
    <>
      {children}
      {typeof document !== 'undefined'
        ? createPortal(
            // The live region is the container, not the toast: a node that
            // arrives already carrying `role="status"` is announced
            // unreliably, and this is the only feedback channel every mutation
            // in the console has.
            <div
              role="status"
              aria-live="polite"
              aria-atomic="false"
              className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,23rem)] flex-col gap-2"
            >
              {toasts.map((t) => {
                const Icon = ICONS[t.variant];
                return (
                  <div
                    key={t.id}
                    className="admin-toast pointer-events-auto flex items-start gap-2 rounded-[var(--radius)] border border-border-overlay bg-overlay px-3 py-2.5 shadow-xl"
                  >
                    <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', ACCENT[t.variant])} />
                    <p className="min-w-0 flex-1 break-words text-xs text-ink">{t.message}</p>
                    {t.action ? (
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => {
                          dismiss(t.id);
                          t.action?.onClick();
                        }}
                        className="-my-1 min-h-6 shrink-0 rounded-md px-1.5 text-xs font-medium text-ink underline underline-offset-2 transition hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                      >
                        {t.action.label}
                      </button>
                    ) : null}
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => dismiss(t.id)}
                      aria-label="Dismiss"
                      className="-m-1 grid size-6 shrink-0 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );

  return (
    <ToastContext.Provider value={api}>
      {existingSharedToast ? (
        tree
      ) : (
        <SharedToastContext.Provider value={sharedApi}>{tree}</SharedToastContext.Provider>
      )}
    </ToastContext.Provider>
  );
}
