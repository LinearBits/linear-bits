/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';
import { getCompanyUrl, getGamesUrl, isErpAppEnabled, isGamesEnabled } from './appUrls';

const origin = location.origin;

describe('appUrls', () => {
  afterEach(() => publishExtensionFlagConfig({ featureFlags: {} }, true));

  it('points at the arcade on this origin while games are on', () => {
    expect(isGamesEnabled()).toBe(true);
    expect(isErpAppEnabled()).toBe(false);
    expect(getGamesUrl()).toBe(`${origin}/games`);
    expect(getGamesUrl('  ')).toBe(`${origin}/games`);
    expect(getGamesUrl('AB C')).toBe(`${origin}/games/room/AB%20C`);
  });

  it('falls back while games are off', () => {
    publishExtensionFlagConfig({ featureFlags: { games: false } }, true);
    expect(getGamesUrl('ABC')).toBeNull();
  });

  it('points at the company site whether or not the ERP is on', () => {
    expect(getCompanyUrl()).toBe(`${origin}/company`);
    expect(getCompanyUrl('/')).toBe(`${origin}/company`);
    expect(getCompanyUrl('contact')).toBe(`${origin}/company/contact`);
    publishExtensionFlagConfig({ featureFlags: { erp: true } }, true);
    expect(getCompanyUrl('/faq')).toBe(`${origin}/company/faq`);
  });

  it('honours an explicit flag from the caller', () => {
    expect(getGamesUrl(null, true)).toBe(`${origin}/games`);
    expect(getGamesUrl(null, false)).toBeNull();
  });
});
