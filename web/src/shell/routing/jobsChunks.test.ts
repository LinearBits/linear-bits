import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./AppRouter', () => ({ AppRouter: () => null }));
const preloadJobsRoute = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@jobs/JobsApp', () => ({ JobsApp: 'app', preloadJobsRoute }));
vi.mock('@jobs/shell/onboarding/JobsOverviewPage', () => ({ JobsOverviewPage: 'overview' }));

afterEach(() => {
  vi.unstubAllGlobals();
  preloadJobsRoute.mockClear();
});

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
    if (chunk === 'app') expect(preloadJobsRoute).toHaveBeenLastCalledWith(pathname);
    else expect(preloadJobsRoute).not.toHaveBeenCalled();
  });
});
