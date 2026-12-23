/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { getCompanyUrl, getGamesUrl, isErpAppEnabled, isGamesEnabled } from './appUrls';

const origin = location.origin;

describe('appUrls', () => {
  let runtime = createTestRuntime();
  afterEach(() => {
    publishExtensionFlagConfig({ featureFlags: {} }, true, runtime);
    runtime = createTestRuntime();
  });

  it('points at the arcade on this origin while games are on', () => {
    expect(isGamesEnabled(runtime)).toBe(true);
    expect(isErpAppEnabled(runtime)).toBe(false);
    expect(getGamesUrl()).toBe(`${origin}/games`);
    expect(getGamesUrl('  ')).toBe(`${origin}/games`);
    expect(getGamesUrl('AB C')).toBe(`${origin}/games/room/AB%20C`);
  });

  it('falls back while games are off', () => {
    publishExtensionFlagConfig({ featureFlags: { games: false } }, true, runtime);
    expect(getGamesUrl('ABC', isGamesEnabled(runtime))).toBeNull();
  });

  it('points at the company site whether or not the ERP is on', () => {
    expect(getCompanyUrl()).toBe(`${origin}/company`);
    expect(getCompanyUrl('/')).toBe(`${origin}/company`);
    expect(getCompanyUrl('contact')).toBe(`${origin}/company/contact`);
    publishExtensionFlagConfig({ featureFlags: { erp: true } }, true, runtime);
    expect(isErpAppEnabled(runtime)).toBe(true);
    expect(getCompanyUrl('/faq')).toBe(`${origin}/company/faq`);
  });

  it('honours an explicit flag from the caller', () => {
    expect(getGamesUrl(null, true)).toBe(`${origin}/games`);
    expect(getGamesUrl(null, false)).toBeNull();
  });
});
