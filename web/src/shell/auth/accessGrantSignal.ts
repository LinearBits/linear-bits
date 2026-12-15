/**
 * "This account was just granted access" — for grants made by code that runs
 * outside React (the referral claim fires from the sign-up path). The plan
 * snapshot is fetched once per account, so without this the granted week stayed
 * invisible until a full reload. {@link AccessGrantRefresh} re-reads it.
 */
const listeners = new Set<() => void>();

export function announceAccessGranted(): void {
  for (const listener of listeners) listener();
}

export function subscribeAccessGranted(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
