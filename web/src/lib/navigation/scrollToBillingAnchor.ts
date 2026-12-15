/**
 * The profile surface is a lazy chunk, so a single deferred look-up raced its
 * load: when the chunk was slower than the delay the CTA silently did nothing.
 * Poll for the anchor instead, and give up rather than poll forever.
 */
const ANCHOR_POLL_INTERVAL_MS = 60;
const ANCHOR_POLL_TIMEOUT_MS = 5_000;

export function scrollToBillingAnchor(): void {
  // Happy-dom can tear the document down while a prior poll is still queued;
  // without this guard the timer throws ReferenceError and fails pre-push.
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const deadline = Date.now() + ANCHOR_POLL_TIMEOUT_MS;
  const look = (): void => {
    if (typeof document === 'undefined') return;
    if (Date.now() >= deadline) return;
    const billingTab = document.querySelector<HTMLButtonElement>(
      '[data-profile-section="billing"]',
    );
    const viewActive = billingTab?.dataset.profileViewActive;
    const billingActive = viewActive ?? billingTab?.getAttribute('aria-selected');
    if (billingTab && billingActive !== 'true') {
      billingTab.click();
      window.setTimeout(look, ANCHOR_POLL_INTERVAL_MS);
      return;
    }
    const anchor = document.getElementById('billing');
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (Date.now() >= deadline) return;
    window.setTimeout(look, ANCHOR_POLL_INTERVAL_MS);
  };
  window.setTimeout(look, ANCHOR_POLL_INTERVAL_MS);
}
