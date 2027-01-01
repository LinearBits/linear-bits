import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangleIcon } from 'lucide-react';
import { ErrorBoundary as BaseErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import {
  isFeedbackAvailable,
  openFeedbackDialog,
  subscribeFeedbackAvailability,
} from '@linearbits/shared/feedback/feedbackBus';
import { writeClipboardText } from '@linearbits/shared/browser/clipboard';
import { isStaleChunkError, reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { STORAGE_KEYS, STORAGE_NS } from '@/store/storageKeys';

interface Props {
  children: ReactNode;
  /** Optional custom fallback UI. */
  fallback?: ReactNode;
  /** When this changes, the boundary clears its error (e.g. on problem switch). */
  resetKey?: string | number;
  /** Prefix for the console.error, so logs point at the failing surface. */
  label?: string;
}

const PRESERVED_AUTH_KEYS = new Set<string>([
  STORAGE_KEYS.AUTH_SIGNED_IN_HINT,
  STORAGE_KEYS.AUTH_CHANGED_PING,
  STORAGE_KEYS.CONSENT,
  STORAGE_KEYS.ACQUISITION,
  STORAGE_KEYS.REFERRAL,
  STORAGE_KEYS.PENDING_OAUTH_METHOD,
]);

/** One-shot hand-offs a reload must still find: sign-in, checkout, invites and first-run steps. */
const PRESERVED_SESSION_KEYS = new Set<string>([
  STORAGE_KEYS.PENDING_GUEST_MIGRATE,
  STORAGE_KEYS.PENDING_OAUTH_METHOD,
  STORAGE_KEYS.PENDING_PREMIUM_ACTION,
  STORAGE_KEYS.PENDING_COMPANY_ORDER,
  STORAGE_KEYS.PENDING_PLAN_CHECKOUT,
  STORAGE_KEYS.PENDING_PLAN_PURCHASE,
  STORAGE_KEYS.PENDING_PUBLIC_PROBLEM_ACTIVATION,
  STORAGE_KEYS.PENDING_WALLET_WELCOME,
  STORAGE_KEYS.LEARN_ONBOARDING,
  STORAGE_KEYS.GUEST_IMPORT_IDEMPOTENCY,
  STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT,
  // The invite gate strips the token from the URL, so this copy is the only one.
  STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN,
  STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM,
  'linear-pad.catalog.checkout-return.v1',
  'linear-pad:stale-chunk-reload',
]);

/** Live-room seats and unsaved drafts. */
const PRESERVED_SESSION_PREFIXES: readonly string[] = [
  'lp:one-time-token:',
  STORAGE_KEYS.INTERVIEW_HOST_SESSION(''),
  STORAGE_KEYS.INTERVIEW_CANDIDATE_JOINED(''),
  'linear-pad:room-pid:',
  'linear_notes_draft_',
  'linear-pad:jobs:employer-job-draft:',
  'linear-pad:jobs:employer-settings-draft:',
];

/**
 * Safe reset option that purges corrupted local workspace/session storage
 * keys while strictly preserving auth credentials and user consent.
 *
 * Layout and preference keys only. Code drafts (`draft:*`) and scratch pads
 * (`multi-scratch*`) are the learner's own work — most scratch pads never sync
 * and a guest's drafts exist only here — so a crash card must never wipe them.
 */
function resetSafeWorkspaceState(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (!key || PRESERVED_SESSION_KEYS.has(key)) continue;
        if (PRESERVED_SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
        keysToRemove.push(key);
      }
      for (const k of keysToRemove) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage restrictions
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (PRESERVED_AUTH_KEYS.has(key)) continue;
        if (
          key.includes('auth') ||
          key.includes('token') ||
          key.includes('credential') ||
          key.includes('consent')
        ) {
          continue;
        }

        if (
          key.startsWith(`${STORAGE_NS}:layouts`) ||
          key.startsWith(`${STORAGE_NS}:canvas`) ||
          key.startsWith(`${STORAGE_NS}:app-tabs`) ||
          key.startsWith(`${STORAGE_NS}:defaults`) ||
          key.startsWith(`${STORAGE_NS}:last-item`) ||
          key.startsWith(`${STORAGE_NS}:editor-prefs`) ||
          key.startsWith(`${STORAGE_NS}:aside-widgets`) ||
          key.startsWith(`${STORAGE_NS}:mobile-session`) ||
          key.startsWith(`${STORAGE_NS}:learning-session`) ||
          key.startsWith(`${STORAGE_NS}:review-session`) ||
          key.startsWith('learning-studio-dock')
        ) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage restrictions
  }
}

function isStaleWhileOnline(error: Error): boolean {
  return (
    isStaleChunkError(error) && !(typeof navigator !== 'undefined' && navigator.onLine === false)
  );
}

interface ShellErrorFallbackProps {
  readonly error: Error;
  readonly label?: string | undefined;
  readonly customFallback?: ReactNode;
  readonly reloading: boolean;
  readonly staleExhausted: boolean;
  readonly onStaleExhausted: () => void;
  readonly onReset: () => void;
}

function ShellErrorFallback({
  error,
  label,
  customFallback,
  reloading,
  staleExhausted,
  onStaleExhausted,
  onReset,
}: ShellErrorFallbackProps) {
  // The feedback bus is the hook-free equivalent of a context read: a listener
  // exists only while the lazy FeedbackHost is mounted. Subscribing handles the
  // host registering after this fallback has already rendered.
  const [canReport, setCanReport] = useState(isFeedbackAvailable);
  const [copyDiagnostics, setCopyDiagnostics] = useState<'copied' | 'failed' | null>(null);
  const unmountedRef = useRef(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    unmountedRef.current = false;
    const unsubscribe = subscribeFeedbackAvailability(setCanReport);
    setCanReport(isFeedbackAvailable());
    return () => {
      unmountedRef.current = true;
      unsubscribe();
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    };
  }, []);

  if (reloading) {
    return (
      <div
        className="error-boundary page-status-scroll w-full p-6 text-center"
        role="status"
        aria-live="polite"
        aria-busy={reloading}
        aria-label="LinearBits is reloading"
      >
        <div className="error-boundary__card max-w-[42ch] rounded-[calc(var(--radius)*1.4)] border border-edge bg-[var(--surface-glass,var(--panel))] p-5 shadow-theme-xl ring-1 ring-edge/40 [-webkit-backdrop-filter:blur(12px)] backdrop-blur-md">
          <h2 className="error-boundary__title text-base font-semibold text-ink">
            Updating LinearBits…
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink2">
            A newer version is available. Reloading to restore the session.
          </p>
        </div>
      </div>
    );
  }

  if (customFallback !== undefined) return customFallback;

  if (staleExhausted) {
    return (
      <div
        className="error-boundary page-status-scroll w-full p-6 text-center"
        role="alert"
        aria-live="assertive"
      >
        <div className="error-boundary__card max-w-[42ch] rounded-[calc(var(--radius)*1.4)] border border-edge bg-[var(--surface-glass,var(--panel))] p-5 shadow-theme-xl ring-1 ring-edge/40 [-webkit-backdrop-filter:blur(12px)] backdrop-blur-md">
          <h2 className="error-boundary__title text-base font-semibold text-ink">
            A new version of LinearBits is live.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink2">Reload to continue.</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              tabIndex={0}
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-bg shadow-theme-sm transition hover:translate-y-[-1px] hover:shadow-theme-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleRetry = () => {
    // Lazy chunks and HMR can leave a dead module graph; clearing state alone
    // just rethrows the same fetch error on the next render.
    if (reloadOnceForStaleChunk(error)) return;
    if (isStaleWhileOnline(error)) {
      onStaleExhausted();
      return;
    }
    onReset();
  };

  const handleReload = () => {
    if (typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
    }
  };

  const handleResetState = () => {
    resetSafeWorkspaceState();
    if (typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
    } else {
      onReset();
    }
  };

  const handleReport = () => {
    openFeedbackDialog({
      kind: 'bug',
      message: `${error.message}\n\nA panel failed to render${label ? ` (${label})` : ''}.\n\nWhat I was doing:\n`,
      extra: {
        boundary: label ?? 'unknown',
        errorMessage: error.message,
        errorStack: error.stack?.split('\n').slice(0, 8).join('\n'),
      },
    });
  };

  const handleCopyDiagnostics = async () => {
    const sanitizedStack = error.stack
      ? error.stack
          .split('\n')
          .slice(0, 10)
          .map((line) =>
            typeof window !== 'undefined' ? line.replace(window.location.origin, '') : line,
          )
          .join('\n')
      : 'No stack trace available';
    const report = [
      `LinearBits Diagnostic Report`,
      `Boundary: ${label ?? 'general'}`,
      `Time: ${new Date().toISOString()}`,
      `URL: ${typeof window !== 'undefined' ? window.location.pathname : 'unknown'}`,
      `User Agent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
      `Error Name: ${error.name}`,
      `Error Message: ${error.message}`,
      `Stack Trace:`,
      sanitizedStack,
    ].join('\n');
    const outcome = await writeClipboardText(report).then(
      () => 'copied' as const,
      () => 'failed' as const,
    );
    if (unmountedRef.current) return;
    setCopyDiagnostics(outcome);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      copiedTimerRef.current = null;
      if (!unmountedRef.current) setCopyDiagnostics(null);
    }, 2000);
  };

  return (
    <div
      className="error-boundary page-status-scroll w-full p-6 text-center"
      role="alert"
      aria-live="assertive"
    >
      <div className="error-boundary__card max-w-[42ch] rounded-[calc(var(--radius)*1.4)] border border-edge bg-[var(--surface-glass,var(--panel))] p-5 shadow-theme-xl ring-1 ring-edge/40 [-webkit-backdrop-filter:blur(12px)] backdrop-blur-md">
        <div className="mx-auto mb-3 grid size-10 place-items-center rounded-2xl bg-badbg font-mono text-sm font-semibold text-bad">
          <AlertTriangleIcon size={18} aria-hidden="true" />
        </div>
        <h2 className="error-boundary__title text-base font-semibold text-ink">
          This view needs a refresh.
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink2">
          LinearBits kept the rest of the workspace alive, but this panel hit a render error.
        </p>
        {/* Collapsed by default: the raw throw message is for whoever reads
            the bug report, not for the learner staring at the panel. It stays
            one click away so a report can still quote it. */}
        <details className="error-boundary__details mt-3 text-start">
          <summary className="cursor-pointer text-xs text-ink3">Technical details</summary>
          <code className="error-boundary__message mt-2 block max-h-36 overflow-auto break-words rounded-xl border border-edge bg-bg/70 px-3 py-2 font-mono text-xs text-ink3">
            {error.message}
          </code>
        </details>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            tabIndex={0}
            type="button"
            title="Retry rendering this panel"
            onClick={handleRetry}
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-bg shadow-theme-sm transition hover:translate-y-[-1px] hover:shadow-theme-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Try again
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={handleReload}
            className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Reload Application
          </button>
          <button
            tabIndex={0}
            type="button"
            title="Clears saved layout and view settings, then reloads. Your code and notes stay."
            onClick={handleResetState}
            className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-bad/50 hover:bg-badbg/30 hover:text-bad active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bad/40"
          >
            Reset State
          </button>
          {/* Withheld when feedback is switched off: an operator turning
              the flag off must not leave a button that silently does
              nothing. "Try again" is the affordance that always works. */}
          {canReport ? (
            <button
              tabIndex={0}
              type="button"
              onClick={handleReport}
              className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              Report this
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            aria-live="polite"
            onClick={() => void handleCopyDiagnostics()}
            className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {copyDiagnostics === 'copied'
              ? 'Copied Diagnostics!'
              : copyDiagnostics === 'failed'
                ? 'Could not copy'
                : 'Copy Diagnostics'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Catches render/runtime errors in a subtree so one bad plugin View or panel
 * can't white-screen the whole app. Two mount points: around each plugin View
 * (keyed by problem id, so switching problems recovers) and around the whole
 * Shell as a backstop.
 */
export function ErrorBoundary({ children, fallback, resetKey, label }: Props) {
  const [reloading, setReloading] = useState(false);
  const [staleExhausted, setStaleExhausted] = useState(false);

  return (
    <BaseErrorBoundary
      resetKeys={resetKey !== undefined ? [resetKey] : undefined}
      onError={(error, info) => {
        console.error(`[ErrorBoundary${label ? ` ${label}` : ''}]`, error, info.componentStack);
        if (reloadOnceForStaleChunk(error)) {
          setReloading(true);
          return;
        }
        if (isStaleWhileOnline(error)) setStaleExhausted(true);
        // React swallows the throw here, so this is the only chance to report it:
        // without it a broken route is a fallback card and a console line nobody sees.
        reportCrash(error, {
          where: 'shell-boundary',
          tags: { label: label ?? 'unknown' },
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        });
      }}
      onReset={() => {
        setReloading(false);
        setStaleExhausted(false);
      }}
      fallback={({ error, reset }) => (
        <ShellErrorFallback
          error={error}
          label={label}
          customFallback={fallback}
          reloading={reloading}
          staleExhausted={staleExhausted}
          onStaleExhausted={() => setStaleExhausted(true)}
          onReset={reset}
        />
      )}
    >
      {children}
    </BaseErrorBoundary>
  );
}
