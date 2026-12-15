/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const postReferralVisit = vi.fn();

vi.mock('@/platform/api/referralsApi', () => ({
  postReferralVisit: (...args: unknown[]) => postReferralVisit(...args),
}));

import {
  OWN_REFERRAL_STORAGE_KEY,
  REFERRAL_VISITS_SENT_KEY,
  rememberOwnReferralCode,
  scheduleReferralVisit,
} from './referralVisit';

/** Runs the scheduled send at once and lets the dynamic import settle. */
async function flush(): Promise<void> {
  await vi.waitFor(() => expect(postReferralVisit).toHaveBeenCalled());
}

const now = (run: () => void) => run();

describe('scheduleReferralVisit', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    postReferralVisit.mockReset().mockResolvedValue({ ok: true, status: 204, data: null });
  });

  afterEach(() => vi.restoreAllMocks());

  it('reports a share-link landing once per code per session', async () => {
    expect(scheduleReferralVisit('?ref=abcd2345', '/start', now)).toBe(true);
    await flush();
    expect(postReferralVisit).toHaveBeenCalledWith('ABCD2345', '/start');

    expect(scheduleReferralVisit('?ref=ABCD2345', '/pricing', now)).toBe(false);
    expect(scheduleReferralVisit('?ref=WXYZ6789', '/start', now)).toBe(true);
    expect(JSON.parse(window.sessionStorage.getItem(REFERRAL_VISITS_SENT_KEY)!)).toEqual([
      'ABCD2345',
      'WXYZ6789',
    ]);
  });

  it('never blocks: the send waits for the scheduler', () => {
    const queued: (() => void)[] = [];
    expect(scheduleReferralVisit('?ref=ABCD2345', '/start', (run) => queued.push(run))).toBe(true);
    expect(postReferralVisit).not.toHaveBeenCalled();
    expect(queued).toHaveLength(1);
  });

  it('skips the member who owns the code', () => {
    rememberOwnReferralCode('abcd2345');
    expect(window.localStorage.getItem(OWN_REFERRAL_STORAGE_KEY)).toBe('ABCD2345');
    expect(scheduleReferralVisit('?ref=ABCD2345', '/start', now)).toBe(false);
    expect(postReferralVisit).not.toHaveBeenCalled();
  });

  it('ignores a landing without a well-formed code', () => {
    expect(scheduleReferralVisit('', '/start', now)).toBe(false);
    expect(scheduleReferralVisit('?ref=not-a-code', '/start', now)).toBe(false);
    expect(postReferralVisit).not.toHaveBeenCalled();
  });

  it('sends nothing when the session guard cannot be written', () => {
    vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(scheduleReferralVisit('?ref=ABCD2345', '/start', now)).toBe(false);
    expect(postReferralVisit).not.toHaveBeenCalled();
  });
});
