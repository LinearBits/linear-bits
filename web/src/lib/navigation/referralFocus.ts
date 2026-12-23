/**
 * "Invite friends" lands on the referral card inside Profile → Account.
 *
 * The profile page owns its URL hash (it names the open section and rewrites
 * anything else away on mount), so the card cannot be a plain `#anchor`
 * target. Instead the menu entry raises this one-shot request before it
 * navigates, and the card consumes it once it has painted. A shared
 * `/profile#invite-friends` link is honoured the same way: the hash is read
 * when this module first loads, before the page rewrites it.
 *
 * Kept free of imports so the nav registry can reach it without pulling the
 * profile chunk into the chrome.
 */
export const REFERRAL_SECTION_ID = 'invite-friends';

const EVENT = 'linearbits:referral-focus';
const STORAGE_KEY = 'linearbits:referral-focus';

function readStoredFocus(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredFocus(value: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (value) sessionStorage.setItem(STORAGE_KEY, '1');
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable.
  }
}

/** Ask the referral card to scroll into view and take focus on its next paint. */
export function requestReferralFocus(): void {
  writeStoredFocus(true);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

/** True once per request; the card calls this when it is ready to be shown. */
export function consumeReferralFocus(): boolean {
  const was = referralFocusRequested();
  writeStoredFocus(false);
  return was;
}

/** Whether a request is waiting, without consuming it. */
export function referralFocusRequested(): boolean {
  return (
    readStoredFocus() ||
    (typeof window !== 'undefined' && window.location.hash === `#${REFERRAL_SECTION_ID}`)
  );
}

export function subscribeReferralFocus(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
