import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONSENT_BANNER_BODY, CONSENT_POLICY_LINK_LABEL } from './consentCopy';

const indexHtml = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
const normalized = indexHtml.replace(/\s+/g, ' ');

describe('consent copy', () => {
  it('asks the same question before and after hydration', () => {
    // The pre-hydration banner is the one an ad click sees first, and its
    // buttons write the same decision. Promising less there than the React
    // banner promises would make one of the two answers uninformed.
    expect(normalized).toContain(CONSENT_BANNER_BODY);
    expect(normalized).toContain(`>${CONSENT_POLICY_LINK_LABEL}</a`);
  });

  it('names ad measurement, because accepting grants it', () => {
    // Kept honest against the bootstrap: one Accept updates all three.
    expect(normalized).toContain("ad_storage: analytics ? 'granted' : 'denied'");
    expect(normalized).toContain("ad_user_data: analytics ? 'granted' : 'denied'");
    expect(CONSENT_BANNER_BODY).toContain('analytics');
    expect(CONSENT_BANNER_BODY).toContain('ad measurement');
  });

  it('loads GTM only after denied defaults and ads data redaction are queued', () => {
    const defaultIndex = normalized.indexOf("gtag('consent', 'default'");
    const redactionIndex = normalized.indexOf("gtag('set', 'ads_data_redaction', true)");
    const loadIndex = normalized.indexOf(
      'if (decision) apply(!!decision.analytics); if (mayLoadGtm()) loadGtm();',
    );

    expect(defaultIndex).toBeGreaterThan(-1);
    expect(redactionIndex).toBeGreaterThan(defaultIndex);
    expect(loadIndex).toBeGreaterThan(redactionIndex);
    expect(normalized).not.toContain('if (analytics) loadGtm()');
  });

  it('keeps ad personalization denied in every consent state', () => {
    expect(CONSENT_BANNER_BODY).not.toContain('personali');
    expect(normalized).not.toContain('ad_personalization: analytics');
    expect(normalized.match(/ad_personalization: 'denied'/g)).toHaveLength(3);
  });
});
