/**
 * "This account was just granted access" — for grants made by code that runs
 * outside React (the referral claim fires from the sign-up path). The plan
 * snapshot is fetched once per account, so without this the granted week stayed
 * invisible until a full reload. {@link AccessGrantRefresh} re-reads it.
 */
const ACCESS_GRANTED_EVENT = 'linear-pad:access-granted';

export function announceAccessGranted(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ACCESS_GRANTED_EVENT));
}

export function subscribeAccessGranted(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = () => listener();
  window.addEventListener(ACCESS_GRANTED_EVENT, handler);
  return () => window.removeEventListener(ACCESS_GRANTED_EVENT, handler);
}
