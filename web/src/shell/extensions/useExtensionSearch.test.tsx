// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as contributions from '@/lib/extensions/contributions';
import { useExtensionSearch } from './useExtensionSearch';

const navigateMock = vi.fn();

vi.mock('./ExtensionFrame', () => ({
  useExtensionHostServices: () => ({
    viewer: { signedIn: true, displayName: 'Ada', staff: false },
    navigate: navigateMock,
    notify: vi.fn(),
    isFlagEnabled: () => true,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  navigateMock.mockClear();
});

describe('useExtensionSearch', () => {
  it('isolates hung or throwing search providers and drops cross-pack result paths', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(contributions, 'getExtensionCommands').mockReturnValue([
      {
        owner: 'alpha',
        command: {
          id: 'ext-alpha-open',
          title: 'Open Alpha',
          run: vi.fn(),
        },
      },
    ]);
    vi.spyOn(contributions, 'getExtensionSearchProviders').mockReturnValue([
      {
        owner: 'hung-pack',
        provider: {
          id: 'ext-hung-pack-search',
          label: 'Hung Pack',
          search: () => new Promise(() => undefined),
        },
      },
      {
        owner: 'alpha',
        provider: {
          id: 'ext-alpha-search',
          label: 'Alpha',
          search: async () => [
            { id: 'valid', title: 'Alpha Note', path: 'alpha/notes/1' },
            { id: 'query', title: 'Alpha Query Note', path: 'alpha?item=two-sum' },
            { id: 'traversal', title: 'Traversal', path: 'alpha/../admin?x=1' },
            { id: 'tab-traversal', title: 'Tab Traversal', path: 'alpha/.\t./beta' },
            { id: 'forged', title: 'Forged Path', path: 'other-pack/secret' },
          ],
        },
      },
    ]);

    const { result, unmount } = renderHook(() => useExtensionSearch(true, 'alpha', 25));

    expect(result.current.extensionCommands).toHaveLength(1);
    await waitFor(() => {
      expect(result.current.extensionHits.map((hit) => hit.title)).toEqual([
        'Alpha Note',
        'Alpha Query Note',
      ]);
    });
    const queryHit = result.current.extensionHits.find((hit) => hit.title === 'Alpha Query Note');
    if (queryHit?.kind === 'action') queryHit.run?.();
    expect(navigateMock).toHaveBeenCalledWith('/ext/alpha?item=two-sum');
    expect(errSpy).toHaveBeenCalledWith('[module hung-pack]', expect.any(Error));
    // Unmount before afterEach restores the real providers so a late re-run
    // does not search the installed modules after the test finishes.
    unmount();
  });

  it('accepts declared basePath search hits for platform modules', async () => {
    vi.spyOn(contributions, 'getExtensionCommands').mockReturnValue([]);
    vi.spyOn(contributions, 'getExtensionModuleAccess').mockReturnValue(undefined);
    vi.spyOn(contributions, 'getPlatformModuleBasePath').mockImplementation((owner) =>
      owner === 'article-studio' ? '/learn/articles' : undefined,
    );
    vi.spyOn(contributions, 'getExtensionSearchProviders').mockReturnValue([
      {
        owner: 'article-studio',
        provider: {
          id: 'article-search',
          label: 'Articles',
          search: () => [
            { id: 'art-1', title: 'Sliding Window Guide', path: '/learn/articles/sliding-window' },
          ],
        },
      },
    ]);

    const { result, unmount } = renderHook(() => useExtensionSearch(true, 'sliding', 25));
    await waitFor(() => {
      expect(result.current.extensionHits.map((h) => h.title)).toEqual(['Sliding Window Guide']);
    });
    const hit = result.current.extensionHits[0];
    if (hit?.kind === 'action') hit.run?.();
    expect(navigateMock).toHaveBeenCalledWith('/learn/articles/sliding-window');
    unmount();
  });

  it('filters commands and search providers by ModuleAccess (admin, jobs, module-level)', async () => {
    vi.spyOn(contributions, 'getExtensionModuleAccess').mockImplementation((owner) =>
      owner === 'ops' ? 'admin' : undefined,
    );
    vi.spyOn(contributions, 'getExtensionCommands').mockReturnValue([
      {
        owner: 'ops',
        command: {
          id: 'ops-open',
          title: 'Open Ops',
          run: vi.fn(),
        },
      },
      {
        owner: 'career-jobs',
        command: {
          id: 'jobs-open',
          title: 'Open Jobs Command',
          access: 'jobs',
          run: vi.fn(),
        },
      },
      {
        owner: 'public-mod',
        command: {
          id: 'public-open',
          title: 'Open Public Command',
          run: vi.fn(),
        },
      },
    ]);
    vi.spyOn(contributions, 'getExtensionSearchProviders').mockReturnValue([
      {
        owner: 'ops',
        provider: {
          id: 'ops-search',
          label: 'Ops',
          search: () => [{ id: 'o1', title: 'Secret Ops Entry', path: '/ext/ops/1' }],
        },
      },
    ]);

    const { result, unmount } = renderHook(() => useExtensionSearch(true, 'ops', 25));
    expect(result.current.extensionCommands.map((cmd) => cmd.id)).toEqual(['ext-cmd:public-open']);
    await waitFor(() => {
      expect(result.current.extensionHits).toEqual([]);
    });
    unmount();
  });

  it('does not re-run search providers when only unstable service context references change', async () => {
    const searchFn = vi.fn(() => [{ id: 'a1', title: 'Alpha Match', path: 'alpha/1' }]);
    vi.spyOn(contributions, 'getExtensionCommands').mockReturnValue([]);
    vi.spyOn(contributions, 'getExtensionSearchProviders').mockReturnValue([
      {
        owner: 'alpha',
        provider: {
          id: 'alpha-search',
          label: 'Alpha',
          search: searchFn,
        },
      },
    ]);

    const { rerender, unmount } = renderHook(({ q }) => useExtensionSearch(true, q, 25), {
      initialProps: { q: 'alpha' },
    });
    await waitFor(() => expect(searchFn).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(resultExists(rerender)).toBeUndefined());
    await Promise.resolve();
    expect(searchFn).toHaveBeenCalledTimes(1);
    unmount();
  });
});

function resultExists(rerender: (props: { q: string }) => void) {
  rerender({ q: 'alpha' });
  return undefined;
}
