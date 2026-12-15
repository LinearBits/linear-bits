import { safeLocalStorage, safeSessionStorage } from '@/lib/persistence/safeStorage';
import { normalizeReferralCode } from '@/lib/analytics/acquisitionCampaign';

/** Mirrored on STORAGE_KEYS.REFERRAL_OWN (literal here to keep the boot graph small). */
export const OWN_REFERRAL_STORAGE_KEY = 'linear-pad:referral-own';
/** sessionStorage; mirrored on STORAGE_KEYS.REFERRAL_VISITS_SENT. */
export const REFERRAL_VISITS_SENT_KEY = 'linear-pad:referral-visits';

/** Remember the signed-in member's own code, so their own clicks are never counted. */
export function rememberOwnReferralCode(code: string | null | undefined): void {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return;
  try {
    safeLocalStorage()?.setItem(OWN_REFERRAL_STORAGE_KEY, normalized);
  } catch {
    // Best-effort: the server dedupes per visitor per day either way.
  }
}

function ownReferralCode(): string | null {
  try {
    return normalizeReferralCode(safeLocalStorage()?.getItem(OWN_REFERRAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

function sentCodes(): string[] {
  try {
    const raw = safeSessionStorage()?.getItem(REFERRAL_VISITS_SENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

function markSent(code: string): boolean {
  const sent = sentCodes();
  if (sent.includes(code)) return false;
  try {
    const storage = safeSessionStorage();
    if (!storage) return false;
    storage.setItem(REFERRAL_VISITS_SENT_KEY, JSON.stringify([...sent, code].slice(-20)));
    return true;
  } catch {
    // Without a session slot the guard cannot hold, so the visit is not sent at all.
    return false;
  }
}

type Scheduler = (run: () => void) => void;

const idle: Scheduler = (run) => {
  const w = globalThis as typeof globalThis & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
};

/**
 * Reports a landing on a `?ref=CODE` share link: once per code per browser
 * session, after the page is idle, never awaited. Skipped for the member who
 * owns the code (when this browser knows it) and for anything not shaped
 * like a code. Returns whether a report was scheduled.
 */
export function scheduleReferralVisit(
  search: string = typeof window === 'undefined' ? '' : window.location.search,
  pathname: string = typeof window === 'undefined' ? '' : window.location.pathname,
  schedule: Scheduler = idle,
): boolean {
  let code: string | null = null;
  try {
    code = normalizeReferralCode(
      new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('ref'),
    );
  } catch {
    code = null;
  }
  if (!code || code === ownReferralCode() || !markSent(code)) return false;
  const visited = code;
  const path = pathname.slice(0, 200);
  schedule(() => {
    void import('@/platform/api/referralsApi')
      .then(({ postReferralVisit }) => postReferralVisit(visited, path))
      .catch(() => undefined);
  });
  return true;
}
