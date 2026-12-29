/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('main.tsx first-paint CSS', () => {
  const source = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');

  it('holds the app for its layout CSS and page chunks only up to a limit', () => {
    expect(source).toMatch(
      /routeReady = Promise\.race\(\[\s*Promise\.allSettled\(\[routeChunks, utilityStyles, chromeStyles\]\),\s*new Promise\(\(resolve\) => window\.setTimeout\(resolve, ROUTE_HOLD_MS\)\)/,
    );
    expect(source).toMatch(/const ROUTE_HOLD_MS = 4_000;/);
  });

  it('does not block the route skeleton on app-utilities.css', () => {
    expect(source).toMatch(/if \(!started\) root\.render\(<RouteFallback \/>\)/);
    expect(source).toMatch(/const utilityStyles = import\('@\/styles\/app-utilities\.css'\)/);
    expect(source).toMatch(/void utilityStyles\.catch\(handleUtilityStyleError\)/);
    expect(source).not.toMatch(/Promise\.all\(\[\s*chromeStyles,\s*utilityStyles/);
  });

  it('never waits on dashboard-critical CSS', () => {
    expect(source).toMatch(/renderApplication\(\);/);
    expect(source).toMatch(/void chromeStyles\.catch\(handleUtilityStyleError\)/);
    expect(source).toMatch(/void dashboardCriticalStyles\.catch\(handleUtilityStyleError\)/);
    expect(source).not.toMatch(/firstPaintStyles\.then\(renderApplication/);
  });
});

describe('main.tsx boot error boundary', () => {
  const source = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');

  it('collapses the raw error message behind "Technical details"', () => {
    // Mirrors shell/ErrorBoundary: the throw message is for a bug report, not
    // for the learner, so it must not render as visible body copy.
    const boundary = source.slice(source.indexOf('function BootErrorBoundary'));
    expect(boundary).toMatch(/<details className="boot-card__detail">/);
    expect(boundary).toMatch(/<summary>Technical details<\/summary>/);
    expect(boundary).toMatch(/<code>\{message\}<\/code>/);
    expect(boundary).not.toMatch(/<p className="boot-card__detail"/);
  });
});
