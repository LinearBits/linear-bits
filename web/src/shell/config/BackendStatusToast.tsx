import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2Icon, CloudOffIcon, RefreshCwIcon, WifiOffIcon, XIcon } from 'lucide-react';
import { probeBackend } from '@/lib/network/backendStatus';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { TOAST_STACK_OFFSET_VAR } from '@/shell/ToastProvider';
import { useMaintenanceMode } from '@/platform/config/useSiteConfigFeatures';

const RECOVERED_VISIBLE_MS = 4_000;

/** The shop till says itself that it is offline and what it keeps, in the cashier's terms. */
const tillSaysItself = () => /^\/erp\/pos\/(?:terminal|pair)\/?$/.test(window.location.pathname);

/**
 * A backend outage used to be invisible: lists rendered empty, sign-in "did
 * nothing", and a learner had no way to tell a broken server from a broken app.
 * This card says so calmly — no status codes or paths, just that we know and
 * their work is safe — and clears itself: the status store keeps probing
 * /healthz while the backend is down, then a short "back" note confirms it.
 */
export function BackendStatusToast() {
  const runtime = useAppRuntime();
  const status = useBackendStatus();
  const { enabled: maintenance } = useMaintenanceMode();
  const [dismissed, setDismissed] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const wasDown = useRef(false);

  useEffect(() => {
    if (status.health !== 'ok') {
      wasDown.current = true;
      setRecovered(false);
      return;
    }
    setDismissed(false);
    if (!wasDown.current) return;
    wasDown.current = false;
    setRecovered(true);
    const timer = setTimeout(() => setRecovered(false), RECOVERED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [status.health]);

  // Announced downtime already has its own banner saying the same thing.
  if (maintenance || tillSaysItself()) return null;

  if (status.health === 'ok') {
    if (!recovered) return null;
    return (
      <ToastFrame tone="good" health="ok">
        <CheckCircle2Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-good" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">We're back</p>
          <p className="mt-0.5 text-sm text-ink2">Everything is running normally again.</p>
        </div>
      </ToastFrame>
    );
  }

  if (dismissed) return null;

  const offline = status.health === 'offline';
  const title = offline ? "You're offline" : 'Something went wrong on our side';
  const body = offline
    ? "Your work is saved on this device and will sync once you're back online."
    : "We're already working on it. Your work is safe on this device, and we'll reconnect automatically.";

  return (
    <ToastFrame tone="warn" health={status.health}>
      {offline ? (
        <WifiOffIcon aria-hidden className="h-4 w-4 shrink-0 text-warn" />
      ) : (
        <CloudOffIcon aria-hidden className="h-4 w-4 shrink-0 text-warn" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[length:var(--fs-xs,12px)] font-semibold leading-snug text-ink">
          {title}
        </p>
        <p className="hidden text-[length:var(--fs-xs,12px)] leading-snug text-ink2 sm:block">
          {body}
        </p>
      </div>
      <button
        tabIndex={status.checking ? -1 : 0}
        type="button"
        onClick={() => void probeBackend(runtime)}
        disabled={status.checking}
        className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md border border-edge2 bg-panel2 px-2.5 text-[length:var(--fs-xs,12px)] font-medium text-ink transition hover:bg-panelup disabled:opacity-60 pointer-coarse:min-h-11"
      >
        <RefreshCwIcon aria-hidden className={`h-3 w-3${status.checking ? ' animate-spin' : ''}`} />
        {status.checking ? 'Checking…' : 'Try again'}
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss connection notice"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink3 transition hover:bg-panelup hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11"
      >
        <XIcon aria-hidden className="h-3.5 w-3.5" />
      </button>
    </ToastFrame>
  );
}

/** Gap kept between this card and the app toast stack that it lifts above itself. */
const TOAST_STACK_GAP_PX = 8;

/**
 * Reserve space above the connection notice for notifications and their actions.
 *
 * Measures the card's fixed frame, not the card: the card enters with a
 * translateY slide, a rect read mid-slide sits that far too low, and a
 * transform ending never fires the ResizeObserver to correct it.
 */
function useLiftToastStack(frame: RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node || typeof window === 'undefined') return;
    const root = document.documentElement;
    const publish = () => {
      const top = node.getBoundingClientRect().top;
      const offset = Math.max(0, Math.ceil(window.innerHeight - top) + TOAST_STACK_GAP_PX);
      root.style.setProperty(TOAST_STACK_OFFSET_VAR, `${offset}px`);
    };
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(node);
    window.addEventListener('resize', publish);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', publish);
      root.style.removeProperty(TOAST_STACK_OFFSET_VAR);
    };
  }, [frame]);
}

function ToastFrame({
  tone,
  health,
  children,
}: {
  tone: 'warn' | 'good';
  health: string;
  children: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  useLiftToastStack(frameRef);
  if (typeof document === 'undefined') return null;
  // Portalled: the status rail is its own z-[60] stacking context, which would
  // otherwise bury the notice under tours and dialogs. Centred, so it never
  // sits on the corner launchers (Feedback, chat dock).
  return createPortal(
    <div
      ref={frameRef}
      className="connection-notice-frame pointer-events-none fixed inset-x-0 flex justify-center px-4"
    >
      <div
        role="status"
        aria-live="polite"
        data-backend-health={health}
        className={`pointer-events-auto flex w-full max-w-lg items-center gap-2.5 rounded-lg border bg-panel px-3 py-2 shadow-theme-md motion-safe:animate-[backend-toast-in_220ms_cubic-bezier(0.22,1,0.36,1)] ${tone === 'good' ? 'border-good/40' : 'border-warn/40'}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
