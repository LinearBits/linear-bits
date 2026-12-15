import { afterEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({ platformFetchResult: vi.fn() }));
vi.mock('@/platform/api/platformClient', () => client);

import { acceptTerms, currentTermsVersion, needsTermsAcceptance } from './termsAcceptance';

const member = { is_anonymous: false, terms_version: '2026-08-05' };
const stamped = { legalTerms: { version: '2026-08-05', reviewedAt: '2026-10-15' } };

describe('needsTermsAcceptance', () => {
  afterEach(() => client.platformFetchResult.mockReset());

  it('is false for guests and for sites with no counsel stamp', () => {
    expect(needsTermsAcceptance({ is_anonymous: true }, stamped)).toBe(false);
    expect(needsTermsAcceptance(null, stamped)).toBe(false);
    expect(needsTermsAcceptance({ is_anonymous: false }, {})).toBe(false);
    expect(needsTermsAcceptance({ is_anonymous: false }, { legalTerms: { version: ' ' } })).toBe(
      false,
    );
  });

  it('re-prompts only when the accepted version is behind the current one', () => {
    expect(needsTermsAcceptance(member, stamped)).toBe(false);
    expect(needsTermsAcceptance({ is_anonymous: false }, stamped)).toBe(true);
    expect(needsTermsAcceptance(member, { legalTerms: { version: '2027-01-01' } })).toBe(true);
    expect(currentTermsVersion(stamped)).toBe('2026-08-05');
    expect(currentTermsVersion(null)).toBe('');
  });

  it('posts the acceptance with its surface', async () => {
    client.platformFetchResult.mockResolvedValue({ ok: true, data: { version: '2026-08-05' } });
    await acceptTerms('onboarding');
    expect(client.platformFetchResult).toHaveBeenCalledWith(
      '/api/profile/terms-acceptance',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ surface: 'onboarding', accept: true }),
      }),
    );
  });
});
