import { describe, expect, it } from 'vitest';
import {
  APP_PAGES,
  LEGACY_TOP_LEVEL_PATHS,
  MOVED_PATH_PREFIXES,
  NESTED_PAGE_FAMILIES,
  movedPathname,
  pagePath,
} from './appRoute';
import { buildSpaRoutes } from './spaRoutes';

describe('buildSpaRoutes', () => {
  const routes = buildSpaRoutes();

  it('accounts for every page as either shipped or development-only', () => {
    expect([...routes.pages, ...routes.developmentOnly].sort()).toEqual(
      APP_PAGES.map(pagePath).sort(),
    );
  });

  it('keeps a page behind a development-only flag out of every production list', () => {
    // Pinned: a flag whose build availability changes moves a page across this
    // line, and the production server starts or stops answering it 200.
    expect(routes.developmentOnly).toEqual(['/experiments', '/learn/animation-hub']);
    for (const path of routes.developmentOnly) {
      expect(routes.pages).not.toContain(path);
      expect(routes.nestedFamilies).not.toContain(path);
    }
  });

  it('lists the nested families that ship, and only pages', () => {
    const shipped = [...NESTED_PAGE_FAMILIES]
      .map(pagePath)
      .filter((path) => !routes.developmentOnly.includes(path));
    expect(routes.nestedFamilies).toEqual(shipped.sort());
    for (const path of routes.nestedFamilies) expect(routes.pages).toContain(path);
  });

  it('lists the aliases the client redirects', () => {
    expect(routes.legacy).toEqual([...LEGACY_TOP_LEVEL_PATHS].sort());
    expect(routes.moved).toEqual(
      Object.keys(MOVED_PATH_PREFIXES)
        .map((from) => `/${from}`)
        .sort(),
    );
    // The atlas moved out from under the development-only Experiments page onto
    // a page that ships, so it stays reachable.
    expect(routes.moved).toContain('/experiments/mind-map-atlas');
    for (const path of routes.moved) {
      expect(movedPathname(path)).not.toBeNull();
      expect(movedPathname(`${path}/any-runtime-id`)).not.toBeNull();
    }
  });
});
