import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircleIcon, CheckCircle2Icon, InfoIcon, XIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';

type ToastTone = 'info' | 'good' | 'bad';
interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  push: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const TOAST_MS = 2600;
const MAX_TOASTS = 3;

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'good') return <CheckCircle2Icon className="h-4 w-4" aria-hidden />;
  if (tone === 'bad') return <AlertCircleIcon className="h-4 w-4" aria-hidden />;
  return <InfoIcon className="h-4 w-4" aria-hidden />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useArcadeStrings();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const push = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = nextId.current++;
    setToasts((cur) => [...cur, { id, message, tone }].slice(-MAX_TOASTS));
    setTimeout(() => setToasts((cur) => cur.filter((item) => item.id !== id)), TOAST_MS);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((cur) => cur.filter((item) => item.id !== id));
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="app-toast-stack pointer-events-none fixed inset-x-0 flex flex-col items-center gap-2 px-4"
        aria-live="polite"
        aria-relevant="additions"
        data-print="hide"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex max-w-[min(24rem,100%)] shrink-0 items-center gap-2 rounded-xl border bg-panel px-3 py-2 text-sm font-semibold shadow-theme-lg',
              toast.tone === 'good' && 'border-good/40 text-good',
              toast.tone === 'bad' && 'border-bad/40 text-bad',
              toast.tone === 'info' && 'border-edge text-ink',
            )}
          >
            <ToastIcon tone={toast.tone} />
            <span className="min-w-0 flex-1 wrap-anywhere">{toast.message}</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => dismiss(toast.id)}
              className={cn(
                focusRing,
                'grid h-6 w-6 shrink-0 place-items-center rounded-full text-current opacity-65 transition hover:bg-panel/60 hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none',
              )}
              aria-label={t.toast.dismiss}
            >
              <XIcon aria-hidden="true" className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Returns a `push(message, tone?)` fn. Safe no-op if no provider is mounted. */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? { push: () => {} };
}
