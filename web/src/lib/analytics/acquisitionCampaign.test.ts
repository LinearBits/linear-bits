/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  ACQUISITION_CAMPAIGNS,
  ACQUISITION_STORAGE_KEY,
  PROMO_CODE_TTL_MS,
  PROMO_STORAGE_KEY,
  REFERRAL_STORAGE_KEY,
  captureFirstTouchCampaign,
  capturePromoCode,
  clearPendingPromoCode,
  clearPendingReferralCode,
  currentAcquisitionCampaign,
  normalizeAcquisitionCampaign,
  normalizePromoCode,
  normalizeReferralCode,
  pendingPromoCode,
  pendingReferralCode,
  resetAcquisitionCampaignForTests,
} from './acquisitionCampaign';

const indexHtml = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
/** The boot-shell first-touch script: the only inline script that names the storage key. */
const bootstrap = indexHtml.match(
  /<script>\s*(\(function \(\) \{\s*var KEY = 'linear-pad:acquisition';[\s\S]*?\}\)\(\);)\s*<\/script>/,
)?.[1];

// URL text is visitor-controlled; none of these may be mistaken for a table entry.
const PROTOTYPE_NAMES = [
  'constructor',
  '__proto__',
  'toString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
];

describe('acquisitionCampaign', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAcquisitionCampaignForTests();
  });

  afterEach(() => {
    resetAcquisitionCampaignForTests();
  });

  describe('promo codes', () => {
    it('normalizes to the billing code shape and refuses anything else', () => {
      expect(normalizePromoCode(' freemonth ')).toBe('FREEMONTH');
      expect(normalizePromoCode('MONTH-7KQ2XP')).toBe('MONTH-7KQ2XP');
      expect(normalizePromoCode('ab')).toBeNull();
      expect(normalizePromoCode('-LEADING')).toBeNull();
      expect(normalizePromoCode('HAS SPACE')).toBeNull();
      expect(normalizePromoCode('X'.repeat(33))).toBeNull();
      expect(normalizePromoCode('<script>')).toBeNull();
    });

    it('parks ?promo= on any page, last touch wins, and survives first-touch attribution', () => {
      expect(captureFirstTouchCampaign('?utm_campaign=deadline_v1&promo=freemonth', '/')).toBe(
        'deadline_v1',
      );
      expect(pendingPromoCode()).toBe('FREEMONTH');
      // The campaign slot is already set (early return) — the promo still updates.
      captureFirstTouchCampaign('?promo=summer-25', '/pricing');
      expect(pendingPromoCode()).toBe('SUMMER-25');
      expect(currentAcquisitionCampaign()).toBe('deadline_v1');
      expect(capturePromoCode('?promo=no')).toBeNull();
      expect(pendingPromoCode()).toBe('SUMMER-25');
    });

    it('expires a parked code after seven days', () => {
      const t0 = Date.parse('2026-10-01T00:00:00Z');
      vi.spyOn(Date, 'now').mockReturnValue(t0);
      capturePromoCode('?promo=FREEMONTH');
      expect(pendingPromoCode(t0 + PROMO_CODE_TTL_MS - 1)).toBe('FREEMONTH');
      expect(pendingPromoCode(t0 + PROMO_CODE_TTL_MS)).toBeNull();
      expect(window.localStorage.getItem(PROMO_STORAGE_KEY)).toBeNull();
      vi.restoreAllMocks();
    });

    it('clears only the code it is told to, or any code when unnamed', () => {
      capturePromoCode('?promo=FREEMONTH');
      clearPendingPromoCode('OTHER');
      expect(pendingPromoCode()).toBe('FREEMONTH');
      clearPendingPromoCode('FREEMONTH');
      expect(pendingPromoCode()).toBeNull();
      capturePromoCode('?promo=FREEMONTH');
      clearPendingPromoCode();
      expect(pendingPromoCode()).toBeNull();
    });

    it('ignores a corrupt slot and never throws when storage is blocked', () => {
      window.localStorage.setItem(PROMO_STORAGE_KEY, '{nope');
      expect(pendingPromoCode()).toBeNull();
      window.localStorage.setItem(
        PROMO_STORAGE_KEY,
        JSON.stringify({ v: 1, code: 'bad code', ts: Date.now() }),
      );
      expect(pendingPromoCode()).toBeNull();
      const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      expect(() => capturePromoCode('?promo=FREEMONTH')).not.toThrow();
      setItem.mockRestore();
    });
  });

  it('accepts only the closed campaign set', () => {
    expect(normalizeAcquisitionCampaign('deadline_v1')).toBe('deadline_v1');
    expect(normalizeAcquisitionCampaign(' DEADLINE_V1 ')).toBe('deadline_v1');
    expect(normalizeAcquisitionCampaign('rival-premium')).toBeNull();
    expect(normalizeAcquisitionCampaign('https://evil.example/x')).toBeNull();
  });

  it('maps a known source when the campaign name is missing', () => {
    expect(normalizeAcquisitionCampaign(null, 'google')).toBe('deadline_v1');
    expect(normalizeAcquisitionCampaign('', 'youtube')).toBe('shorts_v1');
    expect(normalizeAcquisitionCampaign(undefined, 'reddit')).toBe('reddit_v1');
    expect(normalizeAcquisitionCampaign(null, 'bing')).toBeNull();
  });

  it('does not mistake Object.prototype names for a known source', () => {
    for (const name of PROTOTYPE_NAMES) {
      expect(normalizeAcquisitionCampaign(null, name), name).toBeNull();
      expect(normalizeAcquisitionCampaign('', ` ${name.toUpperCase()} `), name).toBeNull();
      expect(captureFirstTouchCampaign(`?utm_source=${name}`), name).toBeNull();
      expect(currentAcquisitionCampaign(), name).toBeNull();
      expect(window.localStorage.getItem(ACQUISITION_STORAGE_KEY), name).toBeNull();
    }
  });

  it('stores first touch and refuses a later overwrite', () => {
    expect(captureFirstTouchCampaign('?utm_campaign=deadline_v1&utm_source=google')).toBe(
      'deadline_v1',
    );
    expect(captureFirstTouchCampaign('?utm_campaign=shorts_v1')).toBe('deadline_v1');
    expect(currentAcquisitionCampaign()).toBe('deadline_v1');
    expect(window.localStorage.getItem(ACQUISITION_STORAGE_KEY)).toContain('deadline_v1');
    expect(STORAGE_KEYS.ACQUISITION).toBe(ACQUISITION_STORAGE_KEY);
  });

  it('never throws when storage rejects the read or the write', () => {
    const throwing = (name: string) => () => {
      throw new DOMException('blocked', name);
    };
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: throwing('QuotaExceededError'),
    });
    try {
      expect(captureFirstTouchCampaign('?utm_campaign=deadline_v1')).toBe('deadline_v1');
      vi.stubGlobal('localStorage', { getItem: throwing('SecurityError') });
      expect(currentAcquisitionCampaign()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves organic visits unattributed', () => {
    expect(captureFirstTouchCampaign('')).toBeNull();
    expect(captureFirstTouchCampaign('?theme=mint')).toBeNull();
    expect(currentAcquisitionCampaign()).toBeNull();
  });

  it('attributes the three SEO guides when no UTM is present', () => {
    expect(captureFirstTouchCampaign('', '/why-you-forget')).toBe('seo');
    expect(captureFirstTouchCampaign('', '/spaced-repetition/')).toBe('seo');
    expect(currentAcquisitionCampaign()).toBe('seo');
  });

  it('parks a share link code and attributes the visit to the referral campaign', () => {
    expect(captureFirstTouchCampaign('?ref=abcd2345', '/start')).toBe('referral_v1');
    expect(pendingReferralCode()).toBe('ABCD2345');
    expect(STORAGE_KEYS.REFERRAL).toBe(REFERRAL_STORAGE_KEY);
    // The code slot is first-touch too.
    expect(captureFirstTouchCampaign('?ref=WXYZ6789', '/start')).toBe('referral_v1');
    expect(pendingReferralCode()).toBe('ABCD2345');
    clearPendingReferralCode();
    expect(pendingReferralCode()).toBeNull();
  });

  it('keeps an earlier ad attribution when a share link arrives later, but still parks the code', () => {
    expect(captureFirstTouchCampaign('?utm_campaign=deadline_v1')).toBe('deadline_v1');
    expect(captureFirstTouchCampaign('?ref=ABCD2345', '/start')).toBe('deadline_v1');
    expect(pendingReferralCode()).toBe('ABCD2345');
  });

  it('refuses anything that is not a code', () => {
    // The check is a pure regex, so Object.prototype names are not a concern
    // here — and `toString` is eight letters, which IS a legal code shape.
    for (const raw of ['', 'abc', 'ABCD-2345', 'ABCD23456', '<script>', 'constructor']) {
      expect(normalizeReferralCode(raw), raw).toBeNull();
      expect(captureFirstTouchCampaign(`?ref=${encodeURIComponent(raw)}`), raw).toBeNull();
      expect(pendingReferralCode(), raw).toBeNull();
    }
  });

  it('keeps the boot-shell allowlist and storage key in lockstep with index.html', () => {
    expect(indexHtml).toContain(`'${ACQUISITION_STORAGE_KEY}'`);
    for (const campaign of ACQUISITION_CAMPAIGNS) {
      expect(indexHtml).toContain(`'${campaign}'`);
    }
    for (const path of ['/why-you-forget', '/spaced-repetition', '/anki-vs-memory-room']) {
      expect(indexHtml).toContain(`'${path}'`);
    }
  });

  describe('boot-shell first-touch script', () => {
    function runBootstrap(url: string): string | null {
      expect(bootstrap).toBeTruthy();
      window.localStorage.clear();
      window.history.replaceState({}, '', url);
      window.eval(bootstrap!);
      const raw = window.localStorage.getItem(ACQUISITION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as { campaign: string }).campaign : null;
    }

    afterEach(() => {
      window.history.replaceState({}, '', '/');
    });

    it('parks a share link code and attributes the visit to the referral campaign', () => {
      expect(runBootstrap('/start?ref=abcd2345#room')).toBe('referral_v1');
      expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBe('ABCD2345');
      expect(runBootstrap('/start?ref=not-a-code')).toBeNull();
      expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBeNull();
      // An ad's attribution wins over the referral campaign; the code is still parked.
      expect(runBootstrap('/start?utm_campaign=deadline_v1&ref=ABCD2345')).toBe('deadline_v1');
      expect(window.localStorage.getItem(REFERRAL_STORAGE_KEY)).toBe('ABCD2345');
    });

    it('stores the closed campaign names it is given', () => {
      expect(runBootstrap('/?utm_campaign=Shorts_V1')).toBe('shorts_v1');
      expect(runBootstrap('/?utm_source=google')).toBe('deadline_v1');
      expect(runBootstrap('/spaced-repetition/')).toBe('seo');
      expect(runBootstrap('/?utm_campaign=rival-premium')).toBeNull();
    });

    // The script promises "only the closed campaign names are stored — never a raw
    // UTM string", but an allowlist object answers `constructor` and `__proto__`.
    it('never stores an Object.prototype name as a campaign', () => {
      for (const name of PROTOTYPE_NAMES) {
        expect(runBootstrap(`/?utm_campaign=${name}`), `campaign ${name}`).toBeNull();
        expect(runBootstrap(`/?utm_source=${name}`), `source ${name}`).toBeNull();
        expect(runBootstrap(`/${name}`), `path /${name}`).toBeNull();
      }
    });
  });
});
