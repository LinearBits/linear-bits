import { describe, expect, it } from 'vitest';
import { appOrigin } from './env';

describe('appOrigin', () => {
  it('uses the page origin, so development links stay on development', () => {
    expect(
      appOrigin({ origin: 'https://learn-dev.linearbits.com' }, 'https://linearbits.com'),
    ).toBe('https://learn-dev.linearbits.com');
    expect(appOrigin({ origin: 'https://linearbits.com' }, undefined)).toBe(
      'https://linearbits.com',
    );
  });

  it("falls back to the build's public app URL, reduced to its origin, where there is no page", () => {
    expect(appOrigin(undefined, 'https://learn-dev.linearbits.com/learn/')).toBe(
      'https://learn-dev.linearbits.com',
    );
    expect(appOrigin({ origin: 'null' }, 'https://learn-dev.linearbits.com')).toBe(
      'https://learn-dev.linearbits.com',
    );
  });

  it('defaults to production only when nothing else is known', () => {
    expect(appOrigin(undefined, '')).toBe('https://linearbits.com');
    expect(appOrigin(undefined, 'javascript:alert(1)')).toBe('https://linearbits.com');
  });
});
