/**
 * React-side seam over the consent bootstrap in index.html.
 *
 * The bootstrap is the authority, not this module: it runs before paint because
 * it establishes denied Consent Mode defaults before Google Tag Manager loads,
 * and it owns both the persisted decision and the `gtag('consent', …)` calls.
 * Everything here reads and writes through `window.__lpConsent` so there is
 * exactly one answer to "may we store measurement data for this visitor" — a
 * second copy of that state would eventually disagree with the one that actually
 * gates storage and typed product events.
 *
 * Routing every read through the bridge also keeps this module free of any
 * storage-key import, so the analytics seam in lib/ can depend on it without
 * reaching up into store/.
 */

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

function bridge(): ConsentBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __lpConsent?: ConsentBridge }).__lpConsent ?? null;
}

const listeners = new Set<() => void>();

/**
 * useSyncExternalStore compares snapshots by identity, so the decision has to
 * be cached rather than re-read through the bridge on every call — a fresh
 * object each time would re-render forever.
 */
let snapshot: ConsentDecision | null = bridge()?.get() ?? null;

function emit(): void {
  for (const listener of listeners) listener();
}

function syncStoredConsent(): void {
  snapshot = bridge()?.get() ?? null;
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('linear-pad:consent-storage', syncStoredConsent);
}

export function getConsent(): ConsentDecision | null {
  return snapshot;
}

/** True once the visitor has answered, whichever way. */
export function hasDecided(): boolean {
  return snapshot !== null;
}

/**
 * True only on an explicit grant — the gate every analytics call must pass.
 * With no bootstrap (a stripped index.html, or a test that has not installed
 * one) this reads as "not granted", so measurement fails closed.
 */
export function analyticsAllowed(): boolean {
  return snapshot?.analytics === true;
}

export function setConsent(analytics: boolean): void {
  snapshot = bridge()?.set(analytics) ?? { v: 1, analytics, ts: 0 };
  emit();
}

/** Clears the decision so the banner reappears ("Cookie settings" in the footer). */
export function reopenConsent(): void {
  bridge()?.clear();
  snapshot = null;
  emit();
  if (typeof document !== 'undefined' && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('.cookie-consent-shell button, [data-boot-consent] button')
        ?.focus();
    });
  }
}

export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test-only: re-reads the bridge and drops subscriptions between cases. */
export function resetConsentForTests(): void {
  snapshot = bridge()?.get() ?? null;
  listeners.clear();
}
