/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FEATURE_FLAG_IMPACT, advertisedUrlCount } from '@/lib/_generated/featureFlagImpact';
import { FlagDetailSheet } from './FlagDetailSheet';
import { buildFlagRows, type FlagRow } from './flagRows';
import { makeFlagSnapshot } from './__fixtures__/flagSnapshot';

function rowFor(key: string, development = true): FlagRow {
  const rows = buildFlagRows(makeFlagSnapshot().flags, new Map(), { development });
  const row = rows.find((candidate) => candidate.key === key);
  if (!row) throw new Error(`no row for ${key}`);
  return row;
}

afterEach(cleanup);

describe('FlagDetailSheet', () => {
  it('says the history could not be read instead of reporting zero changes', () => {
    render(
      <FlagDetailSheet
        row={rowFor('scenes')}
        history={[]}
        historyError="forbidden"
        onClose={() => undefined}
      />,
    );

    expect(screen.getByText(/Change history could not be loaded/)).toBeTruthy();
    // The false negative is the whole defect: "no changes in the 0 most recent"
    // sits directly above the copy saying only this history remembers why a flag
    // was set, and invites a reset that destroys the stored reason.
    expect(screen.queryByText(/most recent flag updates/)).toBeNull();
  });

  it('warns that enabling a flag does not advertise the URLs its route owns', () => {
    render(
      <FlagDetailSheet
        row={rowFor('tech')}
        history={[]}
        historyError=""
        onClose={() => undefined}
      />,
    );

    expect(screen.getByText('Impact when on')).toBeTruthy();
    expect(screen.getByText(/will not be advertised/)).toBeTruthy();
    // Once under "Impact when off" as a route, once here as the URL a launch
    // has to publish — the sheet must name the path, not just a count.
    expect(screen.getAllByText('/learn/tech').length).toBeGreaterThan(1);
  });

  it('reports the whole sitemap blast radius, generated families included', () => {
    render(
      <FlagDetailSheet
        row={rowFor('learn')}
        history={[]}
        historyError=""
        onClose={() => undefined}
      />,
    );

    // Hand-written hub rows plus every generated row beneath them. The sheet
    // used to print only the 5 hubs, which is what an operator read before
    // darkening the whole catalog. The total tracks the generated impact map, so
    // a new sitemap family does not turn this test into a hand-edited literal.
    const advertised = advertisedUrlCount(FEATURE_FLAG_IMPACT.learn);
    expect(advertised).toBeGreaterThan(5);
    expect(screen.getByText(String(advertised))).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`${advertised} of these are advertised in sitemap\\.xml`)),
    ).toBeTruthy();
    // Named, so the number is checkable rather than a bare claim. /learn/map's
    // course-board family — built from the full authoring catalog, not just
    // staticCatalog's free 24 (Learn infra flaw audit item 13).
    const mapFamily = FEATURE_FLAG_IMPACT.learn.seoFamilies.find(
      (family) => family.path === '/learn/map',
    );
    expect(mapFamily?.count).toBeGreaterThan(24);
    expect(screen.getByText(new RegExp(`${mapFamily!.count} more under`))).toBeTruthy();
  });

  it('sizes the launch gap by the encyclopedia hub a flag would publish', () => {
    render(
      <FlagDetailSheet
        row={rowFor('tech')}
        history={[]}
        historyError=""
        onClose={() => undefined}
      />,
    );

    // Tech Skills are runtime catalog entries — only the /learn/tech hub is gated.
    expect(screen.getByText(/1 URL this flag gates/)).toBeTruthy();
  });

  it('keeps the warning off a flag whose routes are already advertised', () => {
    render(
      <FlagDetailSheet
        row={rowFor('billing')}
        history={[]}
        historyError=""
        onClose={() => undefined}
      />,
    );

    expect(screen.queryByText('Impact when on')).toBeNull();
  });

  it('names the build that compiles a flag in, and drops impact counts it cannot have', () => {
    render(
      <FlagDetailSheet
        row={rowFor('experiments', false)}
        history={[]}
        historyError=""
        onClose={() => undefined}
      />,
    );

    expect(screen.getByText('Build availability')).toBeTruthy();
    // Twice: once as the resolution input, once as the reason the impact counts
    // are gone. Both are load-bearing — the line alone reads as trivia.
    expect(screen.getAllByText(/not compiled into this build/).length).toBe(2);
    // Impact when off is a lie for a flag this build cannot serve at all.
    expect(screen.queryByText('Impact when off')).toBeNull();
  });
});
