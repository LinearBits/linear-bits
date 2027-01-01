import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  XIcon,
} from 'lucide-react';
import { cx } from '@linearbits/design/ui/cx';
import {
  ToastContext,
  useToast,
  type Toast,
  type ToastAction,
  type ToastApi,
  type ToastTone,
} from '@linearbits/shared/ui/toast';

export { useToast, type Toast, type ToastAction, type ToastApi, type ToastTone };

const TOAST_MS = 6000;
const TOAST_ERROR_MS = 12000;
const MAX_TOASTS = 3;
export const TOAST_STACK_OFFSET_VAR = '--toast-stack-offset';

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

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t !== undefined) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback<ToastApi['push']>(
    (message, tone = 'info', action) => {
      const id = nextId.current++;
      const timeout = tone === 'bad' || tone === 'error' ? TOAST_ERROR_MS : TOAST_MS;
      const entry: Toast = {
        id,
        message,
        tone,
        duration: timeout,
        ...(action ? { action } : {}),
      };
      setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), entry]);
      const t = setTimeout(() => dismiss(id), timeout);
      timers.current.set(id, t);
    },
    [dismiss],
  );

  useEffect(() => {
    return () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
    };
  }, []);

  const api = useMemo<ToastApi>(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="app-toast-stack pointer-events-none fixed bottom-4 end-4 z-[var(--z-toast,200)] flex flex-col items-end gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'bad' || toast.tone === 'error' ? 'alert' : 'status'}
            data-testid="toast-item"
            data-tone={toast.tone}
            className={cx(
              'pointer-events-auto flex max-w-[min(24rem,100%)] items-center gap-2 rounded-xl border border-edge bg-panel px-3 py-2 text-sm font-semibold text-ink shadow-theme-lg',
              (toast.tone === 'bad' || toast.tone === 'error') && 'border-bad/40 text-bad',
              (toast.tone === 'good' || toast.tone === 'success') && 'border-good/40 text-good',
              toast.tone === 'warn' && 'border-warn/40 text-warn',
            )}
          >
            <ToastIcon tone={toast.tone} />
            <span className="min-w-0 flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  dismiss(toast.id);
                }}
                className="rounded px-1.5 py-0.5 text-xs underline"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismiss(toast.id)}
              className="rounded p-0.5 text-ink3 hover:text-ink"
            >
              <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
