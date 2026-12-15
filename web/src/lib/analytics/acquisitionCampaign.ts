import { safeLocalStorage } from '@/lib/persistence/safeStorage';

/** First-touch campaign slot. Mirrored on STORAGE_KEYS.ACQUISITION. */
export const ACQUISITION_STORAGE_KEY = 'linear-pad:acquisition';

/**
 * Closed-set first-touch campaigns. Raw UTM strings never enter product
 * analytics or Stripe metadata — only these names do.
 *
 * Keep this list byte-identical to:
 * - the index.html first-touch bootstrap
 * - billing.normalizeAcquisitionCampaign in the pad API
 */
export const ACQUISITION_CAMPAIGNS = [
  'deadline_v1',
  'shorts_v1',
  'reddit_v1',
  'outbound_v1',
  'seo',
  'email_drip',
  'referral_v1',
] as const;

/** Referral-code slot, beside the campaign slot. Mirrored on STORAGE_KEYS.REFERRAL. */
export const REFERRAL_STORAGE_KEY = 'linear-pad:referral';

/** The shape a member's share code has; anything else is never stored. */
const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{8}$/;

/** Checkout promo-code slot (`?promo=CODE`). Mirrored on STORAGE_KEYS.PROMO. */
export const PROMO_STORAGE_KEY = 'linear-pad:promo';

/** Matches billing.promo_codes' check constraint, after upper-casing. */
const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/** A parked promo code is offered for seven days after the landing that carried it. */
export const PROMO_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type StoredPromo = { v: 1; code: string; ts: number };

export type AcquisitionCampaign = (typeof ACQUISITION_CAMPAIGNS)[number];

const CAMPAIGN_SET = new Set<string>(ACQUISITION_CAMPAIGNS);

// A Map, not an object: `utm_source` is visitor text and `constructor` is a key
// on every object, which an object lookup would hand back as a "campaign".
const SOURCE_FALLBACK: ReadonlyMap<string, AcquisitionCampaign> = new Map<
  string,
  AcquisitionCampaign
>([
  ['google', 'deadline_v1'],
  ['youtube', 'shorts_v1'],
  ['reddit', 'reddit_v1'],
  ['linkedin', 'outbound_v1'],
  ['twitter', 'outbound_v1'],
  ['x', 'outbound_v1'],
]);

/** Organic landings on the three first-50 SEO pages. Mirrored in index.html. */
const SEO_GUIDE_PATHS: Readonly<Record<string, AcquisitionCampaign>> = {
  '/why-you-forget': 'seo',
  '/spaced-repetition': 'seo',
  '/anki-vs-memory-room': 'seo',
};

function campaignFromPath(pathname: string): AcquisitionCampaign | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  return SEO_GUIDE_PATHS[path] ?? null;
}

type StoredAcquisition = { v: 1; campaign: AcquisitionCampaign; ts: number };

function isCampaign(value: string | null | undefined): value is AcquisitionCampaign {
  return typeof value === 'string' && CAMPAIGN_SET.has(value);
}

/** Map a URL or checkout field onto the allowlist. Unknown values are dropped. */
export function normalizeAcquisitionCampaign(
  campaign: string | null | undefined,
  source?: string | null,
): AcquisitionCampaign | null {
  const named = campaign?.trim().toLowerCase() ?? '';
  if (isCampaign(named)) return named;
  return SOURCE_FALLBACK.get(source?.trim().toLowerCase() ?? '') ?? null;
}

function storage(): Storage | null {
  return safeLocalStorage();
}

function readStored(): AcquisitionCampaign | null {
  try {
    const raw = storage()?.getItem(ACQUISITION_STORAGE_KEY) ?? null;
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredAcquisition>;
    if (value.v !== 1 || !isCampaign(value.campaign)) return null;
    return value.campaign;
  } catch {
    return null;
  }
}

function writeStored(campaign: AcquisitionCampaign): void {
  const value: StoredAcquisition = { v: 1, campaign, ts: Date.now() };
  try {
    storage()?.setItem(ACQUISITION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Quota or a storage policy: attribution is best-effort and runs at boot,
    // so a failed write must never throw into app start-up.
  }
}

/** Upper-cases a `ref` value and refuses anything that is not a code. */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  const code = raw?.trim().toUpperCase() ?? '';
  return REFERRAL_CODE_PATTERN.test(code) ? code : null;
}

function readReferralCode(): string | null {
  try {
    return normalizeReferralCode(storage()?.getItem(REFERRAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * The referral code a share link landed with, waiting for an account to
 * claim it. Null once claimed, or when the visit carried none.
 */
export function pendingReferralCode(): string | null {
  return readReferralCode();
}

/** Forget the held code — after a claim, or a refusal that will not change. */
export function clearPendingReferralCode(): void {
  try {
    storage()?.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Storage policy; the next claim attempt simply repeats and is refused again.
  }
}

/** Upper-cases a promo code and refuses anything billing would call malformed. */
export function normalizePromoCode(raw: string | null | undefined): string | null {
  const code = raw?.trim().toUpperCase() ?? '';
  return PROMO_CODE_PATTERN.test(code) ? code : null;
}

/**
 * The promo code a `?promo=CODE` link (or an applied code) parked, while it is
 * younger than {@link PROMO_CODE_TTL_MS}. An expired or unreadable slot is
 * dropped on read.
 */
export function pendingPromoCode(now: number = Date.now()): string | null {
  try {
    const raw = storage()?.getItem(PROMO_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredPromo>;
    const code = value.v === 1 ? normalizePromoCode(value.code) : null;
    if (code && typeof value.ts === 'number' && now - value.ts < PROMO_CODE_TTL_MS) return code;
    storage()?.removeItem(PROMO_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

/**
 * Parks a promo code for this visit and the next seven days. Unlike the
 * campaign slot this is last-touch: the newest link a visitor followed is the
 * offer they expect at checkout.
 */
export function parkPromoCode(raw: string, now: number = Date.now()): string | null {
  const code = normalizePromoCode(raw);
  if (!code) return null;
  const value: StoredPromo = { v: 1, code, ts: now };
  try {
    storage()?.setItem(PROMO_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Best-effort: the field still holds the code for this page view.
  }
  return code;
}

/** Forget the parked code — after a purchase, or when billing refuses it. */
export function clearPendingPromoCode(code?: string): void {
  try {
    if (code && pendingPromoCode() !== code) return;
    storage()?.removeItem(PROMO_STORAGE_KEY);
  } catch {
    // Storage policy; the server refuses a stale code again at checkout.
  }
}

/** Parks `?promo=CODE` from a landing URL. Safe to call on every boot. */
export function capturePromoCode(
  search: string = typeof window === 'undefined' ? '' : window.location.search,
): string | null {
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const raw = params.get('promo');
    return raw ? parkPromoCode(raw) : null;
  } catch {
    return null;
  }
}

/**
 * First-touch only: a later click must not overwrite the ad that landed
 * the visitor. Safe to call on every boot and on every in-app navigation.
 *
 * A `ref=CODE` share link is a campaign of its own (`referral_v1`) and also
 * parks the code for the claim after sign-up. The code slot is first-touch
 * too, and independent of the campaign slot: a visitor who arrived from an ad
 * last month and from a friend's link today keeps the ad's attribution and
 * still gets the friend's week.
 */
export function captureFirstTouchCampaign(
  search: string = typeof window === 'undefined' ? '' : window.location.search,
  pathname: string = typeof window === 'undefined' ? '' : window.location.pathname,
): AcquisitionCampaign | null {
  let params: URLSearchParams | null = null;
  try {
    params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  } catch {
    params = null;
  }
  // Before the first-touch early return below: a promo link is honoured on
  // every visit, not only the one that first attributed the visitor.
  capturePromoCode(search);
  const referral = params ? normalizeReferralCode(params.get('ref')) : null;
  if (referral && !readReferralCode()) {
    try {
      storage()?.setItem(REFERRAL_STORAGE_KEY, referral);
    } catch {
      // Best-effort, like the campaign slot.
    }
  }
  const existing = readStored();
  if (existing) return existing;
  if (!params) return null;
  const campaign =
    normalizeAcquisitionCampaign(params.get('utm_campaign'), params.get('utm_source')) ??
    (referral ? 'referral_v1' : null) ??
    campaignFromPath(pathname);
  if (!campaign) return null;
  writeStored(campaign);
  return campaign;
}

/** The remembered first-touch campaign, or null when the visit was unattributed. */
export function currentAcquisitionCampaign(): AcquisitionCampaign | null {
  return readStored();
}

/** Test-only: wipe the first-touch slots. */
export function resetAcquisitionCampaignForTests(): void {
  storage()?.removeItem(ACQUISITION_STORAGE_KEY);
  storage()?.removeItem(REFERRAL_STORAGE_KEY);
  storage()?.removeItem(PROMO_STORAGE_KEY);
}
