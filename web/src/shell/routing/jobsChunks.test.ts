import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./AppRouter', () => ({ AppRouter: () => null }));
vi.mock('@jobs/JobsApp', () => ({ JobsApp: 'app' }));
vi.mock('@jobs/shell/onboarding/JobsOverviewPage', () => ({ JobsOverviewPage: 'overview' }));

afterEach(() => vi.unstubAllGlobals());

describe('jobs cold boot', () => {
  it.each([
    ['/jobs/overview', 'overview'],
    ['/jobs/overview/', 'overview'],
    ['/jobs/search', 'app'],
    ['/jobs', 'app'],
  ])('fetches only what %s shows', async (pathname, chunk) => {
    vi.stubGlobal('window', { location: { pathname } });
    const { prefetchJobsRoute } = await import('./jobsChunks');
    const [, page] = (await prefetchJobsRoute()) as [unknown, { default: string }];
    expect(page.default).toBe(chunk);
  });
});
