import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangleIcon } from 'lucide-react';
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

interface State {
  error: Error | null;
  reloading: boolean;
  /** Automatic stale-chunk recovery gave up; only a manual reload is left. */
  staleExhausted: boolean;
  /** Whether a report raised from here would actually reach a dialog. */
  canReport: boolean;
  copyDiagnostics?: 'copied' | 'failed' | null;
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

/**
 * Catches render/runtime errors in a subtree so one bad plugin View or panel
 * can't white-screen the whole app. Two mount points: around each plugin View
 * (keyed by problem id, so switching problems recovers) and around the whole
 * Shell as a backstop.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = {
    error: null,
    reloading: false,
    staleExhausted: false,
    canReport: isFeedbackAvailable(),
  };

  private unsubscribeFeedback: (() => void) | null = null;
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(
    error: Error,
  ): Pick<State, 'error' | 'reloading' | 'staleExhausted'> {
    return { error, reloading: false, staleExhausted: false };
  }

  /**
   * A class component cannot call `useFeatureGate()`, and this one renders
   * exactly when the subtree below it has failed, so a context read is not
   * safe here. The feedback bus is the hook-free equivalent: a listener exists
   * only while the flag-gated FeedbackHost is mounted. Subscribing (rather than
   * reading once) is what makes it correct — the host is `lazy()`, so it can
   * register after this boundary has already rendered its fallback.
   */
  override componentDidMount() {
    this.unsubscribeFeedback = subscribeFeedbackAvailability((canReport) => {
      this.setState({ canReport });
    });
    const canReport = isFeedbackAvailable();
    if (canReport !== this.state.canReport) this.setState({ canReport });
  }

  private unmounted = false;

  override componentWillUnmount() {
    this.unmounted = true;
    this.unsubscribeFeedback?.();
    this.unsubscribeFeedback = null;
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = null;
  }

  override componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null, reloading: false, staleExhausted: false });
    }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `[ErrorBoundary${this.props.label ? ` ${this.props.label}` : ''}]`,
      error,
      info.componentStack,
    );
    if (reloadOnceForStaleChunk(error)) {
      this.setState({ reloading: true });
      return;
    }
    if (this.isStaleWhileOnline(error)) this.setState({ staleExhausted: true });
    // React swallows the throw here, so this is the only chance to report it:
    // without it a broken route is a fallback card and a console line nobody sees.
    reportCrash(error, {
      where: 'shell-boundary',
      tags: { label: this.props.label ?? 'unknown' },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  /**
   * Offline, a chunk failure is a network failure and "Try again" is right.
   * Online, it is a deploy the retry guard has stopped reloading for, so the
   * only useful affordance is a plain reload.
   */
  private isStaleWhileOnline(error: Error): boolean {
    return (
      isStaleChunkError(error) && !(typeof navigator !== 'undefined' && navigator.onLine === false)
    );
  }

  private handleRetry = () => {
    const { error } = this.state;
    if (!error) return;
    // Lazy chunks and HMR can leave a dead module graph; clearing state alone
    // just rethrows the same fetch error on the next render.
    if (reloadOnceForStaleChunk(error)) return;
    if (this.isStaleWhileOnline(error)) {
      this.setState({ staleExhausted: true });
      return;
    }
    this.setState({ error: null });
  };

  private handleReload = () => {
    if (typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
    }
  };

  private handleResetState = () => {
    resetSafeWorkspaceState();
    if (typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
    } else {
      this.setState({ error: null });
    }
  };

  /**
   * The moment someone sees a broken panel is the moment they are willing to
   * report it — and the only moment we can hand them the stack for free.
   * Only reachable while `state.canReport` says a launcher can receive it.
   */
  private handleReport = () => {
    const { error } = this.state;
    if (!error) return;
    openFeedbackDialog({
      kind: 'bug',
      message: `${error.message}\n\nA panel failed to render${this.props.label ? ` (${this.props.label})` : ''}.\n\nWhat I was doing:\n`,
      extra: {
        boundary: this.props.label ?? 'unknown',
        errorMessage: error.message,
        errorStack: error.stack?.split('\n').slice(0, 8).join('\n'),
      },
    });
  };

  private handleCopyDiagnostics = async () => {
    const { error } = this.state;
    if (!error) return;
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
      `Boundary: ${this.props.label ?? 'general'}`,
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
    if (this.unmounted) return;
    this.setState({ copyDiagnostics: outcome });
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => {
      this.copiedTimer = null;
      if (!this.unmounted) this.setState({ copyDiagnostics: null });
    }, 2000);
  };

  override render() {
    if (this.state.reloading) {
      return (
        <div
          className="error-boundary page-status-scroll w-full p-6 text-center"
          role="status"
          aria-live="polite"
          aria-busy={this.state.reloading}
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
    if (this.state.error) {
      if (this.props.fallback !== undefined) return this.props.fallback;
      if (this.state.staleExhausted) {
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
            <details className="error-boundary__details mt-3 text-left">
              <summary className="cursor-pointer text-xs text-ink3">Technical details</summary>
              <code className="error-boundary__message mt-2 block max-h-36 overflow-auto break-words rounded-xl border border-edge bg-bg/70 px-3 py-2 font-mono text-xs text-ink3">
                {this.state.error.message}
              </code>
            </details>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                tabIndex={0}
                type="button"
                title="Retry rendering this panel"
                onClick={this.handleRetry}
                className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-bg shadow-theme-sm transition hover:translate-y-[-1px] hover:shadow-theme-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Try again
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={this.handleReload}
                className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Reload Application
              </button>
              <button
                tabIndex={0}
                type="button"
                title="Clears saved layout and view settings, then reloads. Your code and notes stay."
                onClick={this.handleResetState}
                className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-bad/50 hover:bg-badbg/30 hover:text-bad active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bad/40"
              >
                Reset State
              </button>
              {/* Withheld when feedback is switched off: an operator turning
                  the flag off must not leave a button that silently does
                  nothing. "Try again" is the affordance that always works. */}
              {this.state.canReport ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={this.handleReport}
                  className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  Report this
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                aria-live="polite"
                onClick={() => void this.handleCopyDiagnostics()}
                className="rounded-full border border-edge bg-panel2/60 px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {this.state.copyDiagnostics === 'copied'
                  ? 'Copied Diagnostics!'
                  : this.state.copyDiagnostics === 'failed'
                    ? 'Could not copy'
                    : 'Copy Diagnostics'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
