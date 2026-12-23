/**
 * React-side seam over the consent bootstrap in index.html.
 *
 * The bootstrap is the authority, not this module: it runs before paint because
 * it establishes denied Consent Mode defaults before Google Tag Manager loads,
 * and it owns both the persisted decision and the `gtag('consent', …)` calls.
 * Everything here reads and writes through `window.__lpConsent` so there is
 * exactly one answer to "may we store measurement data for this visitor".
 *
 * Cached snapshots live on `AppRuntime` (never module scope), and cross-tab /
 * bootstrap notifications ride the `linear-pad:consent-storage` window event.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

export type ConsentDecision = {
  v: 1;
  /** Granted analytics storage — the only non-essential category we use. */
  analytics: boolean;
  ts: number;
};

type ConsentBridge = {
  get: () => ConsentDecision | null;
  set: (analytics: boolean) => ConsentDecision;
  clear: () => void;
};

const CONSENT_STORAGE_EVENT = 'linear-pad:consent-storage';

function bridge(): ConsentBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __lpConsent?: ConsentBridge }).__lpConsent ?? null;
}

interface ConsentStoreState {
  snapshot: ConsentDecision | null;
  detachWindow: (() => void) | null;
}

const CONSENT_STORE_TOKEN = createRuntimeToken<ConsentStoreState>('lib/consent/consentStore');

function consentState(runtime: AppRuntime): ConsentStoreState {
  return runtime.get(CONSENT_STORE_TOKEN, () => {
    const state: ConsentStoreState = {
      snapshot: bridge()?.get() ?? null,
      detachWindow: null,
    };
    if (typeof window !== 'undefined') {
      const onStorage = (event: Event) => {
        const currentBridge = bridge();
        if (currentBridge) {
          state.snapshot = currentBridge.get() ?? null;
          return;
        }
        if (event instanceof CustomEvent) {
          state.snapshot = (event.detail as ConsentDecision | null) ?? null;
          return;
        }
        state.snapshot = null;
      };
      window.addEventListener(CONSENT_STORAGE_EVENT, onStorage);
      state.detachWindow = () => window.removeEventListener(CONSENT_STORAGE_EVENT, onStorage);
    }
    return state;
  });
}

function emitConsentEvent(detail?: ConsentDecision | null): void {
  if (typeof window === 'undefined') return;
  if (detail !== undefined) {
    window.dispatchEvent(new CustomEvent(CONSENT_STORAGE_EVENT, { detail }));
    return;
  }
  window.dispatchEvent(new Event(CONSENT_STORAGE_EVENT));
}

export function getConsent(runtime: AppRuntime = currentAppRuntime()): ConsentDecision | null {
  if (runtime) return consentState(runtime).snapshot;
  return bridge()?.get() ?? null;
}

/** True once the visitor has answered, whichever way. */
export function hasDecided(runtime: AppRuntime = currentAppRuntime()): boolean {
  return getConsent(runtime) !== null;
}

/**
 * True only on an explicit grant — the gate every analytics call must pass.
 * With no bootstrap (a stripped index.html, or a test that has not installed
 * one) this reads as "not granted", so measurement fails closed.
 */
export function analyticsAllowed(runtime: AppRuntime = currentAppRuntime()): boolean {
  return getConsent(runtime)?.analytics === true;
}

export function setConsent(analytics: boolean, runtime: AppRuntime = currentAppRuntime()): void {
  const decision = bridge()?.set(analytics) ?? { v: 1, analytics, ts: 0 };
  if (runtime) consentState(runtime).snapshot = decision;
  emitConsentEvent(decision);
}

/** Clears the decision so the banner reappears ("Cookie settings" in the footer). */
export function reopenConsent(runtime: AppRuntime = currentAppRuntime()): void {
  bridge()?.clear();
  if (runtime) consentState(runtime).snapshot = null;
  emitConsentEvent(null);
  if (typeof document !== 'undefined' && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('.cookie-consent-shell button, [data-boot-consent] button')
        ?.focus();
    });
  }
}

export function subscribeConsent(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  if (typeof window === 'undefined') return () => {};
  // The store's own listener must run first, or `listener` reads the old decision.
  consentState(runtime);
  window.addEventListener(CONSENT_STORAGE_EVENT, listener);
  return () => {
    window.removeEventListener(CONSENT_STORAGE_EVENT, listener);
  };
}

/** Test-only: re-reads the bridge for the given runtime. */
export function resetConsentForTests(runtime: AppRuntime = currentAppRuntime()): void {
  consentState(runtime).snapshot = bridge()?.get() ?? null;
}
