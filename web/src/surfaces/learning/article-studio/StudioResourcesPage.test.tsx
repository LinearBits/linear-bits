/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudioResourcesPage } from './StudioResourcesPage';

const PEXELS = {
  id: 'pexels',
  name: 'Pexels',
  url: 'https://www.pexels.com/',
  lane: 'images',
  summary: 'Photos and video clips.',
  license: 'Pexels License.',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Studio resource library', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('keeps a private link saved before the initial library response finishes', async () => {
    let finishList!: (response: Response) => void;
    const list = new Promise<Response>((resolve) => {
      finishList = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          return jsonResponse({ id: body.id, document: body.document, revision: 1 });
        }
        return list;
      }),
    );
    render(<StudioResourcesPage memberAccountId="member-create-during-load" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    fireEvent.change(screen.getByLabelText('Resource name'), {
      target: { value: 'Private reference' },
    });
    fireEvent.change(screen.getByLabelText('Resource link'), {
      target: { value: 'https://example.com/private' },
    });
    fireEvent.click(screen.getByTestId('yt-resources-save'));
    expect(await screen.findByRole('link', { name: 'Private reference' })).toBeTruthy();
    await act(async () => {
      finishList(jsonResponse([]));
      await list;
    });
    expect(screen.getByRole('link', { name: 'Private reference' })).toBeTruthy();
  });

  const sharedLibrary = () =>
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/admin/youtube/resources') && (init?.method ?? 'GET') === 'GET') {
        return jsonResponse({
          resources: [PEXELS],
          seededAt: '2026-11-01T00:00:00Z',
          persisted: 'database',
        });
      }
      return jsonResponse({ error: 'missing' }, 404);
    });

  it('asks before dropping a half-typed link, and only when something was typed', async () => {
    vi.stubGlobal('fetch', sharedLibrary());
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    const name = screen.getByLabelText('Resource name');
    expect(document.activeElement).toBe(name);
    fireEvent.change(name, { target: { value: 'Coverr' } });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).toHaveBeenCalledWith('Your changes to this link will be lost.');
    await act(async () => undefined);
    expect(screen.getByTestId('yt-resources-editor')).toBeTruthy();

    confirm.mockReturnValue(true);
    fireEvent.keyDown(screen.getByLabelText('Resource name'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('yt-resources-editor')).toBeNull());

    confirm.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByTestId('yt-resources-editor')).toBeNull();
  });

  it('points at the field a refused save is about', async () => {
    vi.stubGlobal('fetch', sharedLibrary());
    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();

    fireEvent.keyDown(document.body, { key: 'n' });
    const name = screen.getByLabelText('Resource name');
    const link = screen.getByLabelText('Resource link');
    expect(name.getAttribute('aria-required')).toBe('true');
    fireEvent.change(name, { target: { value: 'Coverr' } });
    fireEvent.change(link, { target: { value: 'http://coverr.co/' } });
    fireEvent.click(screen.getByTestId('yt-resources-save'));

    const error = screen.getByRole('alert');
    expect(error.textContent).toBe('Use an https link.');
    expect(link.getAttribute('aria-invalid')).toBe('true');
    expect(link.getAttribute('aria-describedby')).toBe(error.id);
    expect(name.getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('names the search that empties the shelves and keeps the view in the address', async () => {
    window.history.replaceState(null, '', '/?tab=resources&shelf=images');
    vi.stubGlobal('fetch', sharedLibrary());
    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    expect(screen.getByTestId('yt-resources-filter-images').getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search free resources' }), {
      target: { value: 'zzqx' },
    });
    expect(new URL(window.location.href).searchParams.get('search')).toBe('zzqx');
    expect(screen.getByText('No matches for “zzqx”')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show every link' }));
    const params = new URL(window.location.href).searchParams;
    expect(params.get('search')).toBeNull();
    expect(params.get('shelf')).toBeNull();
    expect(params.get('tab')).toBe('resources');
    expect(screen.getByRole('link', { name: 'Pexels' })).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search free resources' }),
    );
  });

  it('says the library is empty, not filtered, when every link is archived', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          resources: [{ ...PEXELS, archivedAt: '2026-11-02T00:00:00Z' }],
          seededAt: '2026-11-01T00:00:00Z',
          persisted: 'database',
        }),
      ),
    );
    render(<StudioResourcesPage />);
    expect(await screen.findByText('No links in the library yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show every link' })).toBeNull();
  });

  it('saves a new link into the studio database', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/admin/youtube/resources') && method === 'GET') {
        return jsonResponse({
          resources: [PEXELS],
          seededAt: '2026-11-01T00:00:00Z',
          persisted: 'database',
        });
      }
      if (url.endsWith('/api/admin/youtube/resources') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          name: string;
          url: string;
          lane: string;
          summary: string;
          license: string;
        };
        return jsonResponse({
          resource: {
            id: 'coverr-1',
            name: body.name,
            url: body.url,
            lane: body.lane,
            summary: body.summary,
            license: body.license,
          },
          persisted: 'database',
        });
      }
      return jsonResponse({ error: 'missing' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pexels' }).getAttribute('href')).toBe(
      'https://www.pexels.com/',
    );

    fireEvent.click(screen.getByTestId('yt-resources-add'));
    fireEvent.change(screen.getByLabelText('Resource name'), { target: { value: 'Coverr' } });
    fireEvent.change(screen.getByLabelText('Resource link'), {
      target: { value: 'https://coverr.co/' },
    });
    fireEvent.change(screen.getByLabelText('Resource category'), { target: { value: 'footage' } });
    fireEvent.change(screen.getByLabelText('What this resource gives you'), {
      target: { value: 'Short cinematic clips.' },
    });
    fireEvent.change(screen.getByLabelText('License note'), {
      target: { value: 'Free for commercial use.' },
    });
    fireEvent.click(screen.getByTestId('yt-resources-save'));

    expect(await screen.findByRole('link', { name: 'Coverr' })).toBeTruthy();
    expect(screen.getByText('Short cinematic clips.')).toBeTruthy();
    await waitFor(() => {
      const create = fetchMock.mock.calls.find((call) => call[1]?.method === 'POST');
      expect(create).toBeTruthy();
    });
  });

  it('keeps a link added while the library was still loading', async () => {
    let releaseLibrary!: () => void;
    const libraryReady = new Promise<void>((resolve) => {
      releaseLibrary = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.endsWith('/api/admin/youtube/resources') && method === 'GET') {
          await libraryReady;
          return jsonResponse({
            resources: [PEXELS],
            seededAt: '2026-11-01T00:00:00Z',
            persisted: 'database',
          });
        }
        if (url.endsWith('/api/admin/youtube/resources') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { name: string; url: string };
          return jsonResponse({
            resource: {
              id: 'coverr-1',
              name: body.name,
              url: body.url,
              lane: 'footage',
              summary: '',
              license: '',
            },
            persisted: 'database',
          });
        }
        return jsonResponse({ error: 'missing' }, 404);
      }),
    );

    render(<StudioResourcesPage />);
    fireEvent.click(screen.getByTestId('yt-resources-add'));
    fireEvent.change(screen.getByLabelText('Resource name'), { target: { value: 'Coverr' } });
    fireEvent.change(screen.getByLabelText('Resource link'), {
      target: { value: 'https://coverr.co/' },
    });
    fireEvent.click(screen.getByTestId('yt-resources-save'));
    expect(await screen.findByRole('link', { name: 'Coverr' })).toBeTruthy();

    releaseLibrary();
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    // The loaded library takes the defaults' place; the link added meanwhile stays.
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Unsplash' })).toBeNull());
    expect(screen.getByRole('link', { name: 'Coverr' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pexels' })).toBeTruthy();
  });

  it('archives a shared link out of the shelves and restores it from Archived', async () => {
    const puts: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.endsWith('/api/admin/youtube/resources') && method === 'GET') {
          return jsonResponse({
            resources: [
              PEXELS,
              {
                id: 'old-tool',
                name: 'Old tool',
                url: 'https://old.example.com/',
                lane: 'edit',
                summary: '',
                license: '',
                archivedAt: '2026-10-01T00:00:00Z',
              },
            ],
            seededAt: '2026-11-01T00:00:00Z',
            persisted: 'database',
          });
        }
        if (url.endsWith('/api/admin/youtube/resources/pexels') && method === 'PUT') {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          puts.push(body);
          return jsonResponse({
            resource: {
              ...PEXELS,
              ...(body.archived ? { archivedAt: '2026-11-02T00:00:00Z' } : {}),
            },
            persisted: 'database',
          });
        }
        return jsonResponse({ error: 'missing' }, 404);
      }),
    );

    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Old tool' })).toBeNull();
    expect(screen.getByTestId('yt-resources-filter-archived').textContent).toContain('1');

    fireEvent.click(screen.getByTestId('archive-resource-pexels'));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Pexels' })).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Free resources' })),
    );
    expect(puts[0]).toMatchObject({
      name: 'Pexels',
      url: 'https://www.pexels.com/',
      archived: true,
    });
    expect(screen.getByTestId('yt-resources-filter-archived').textContent).toContain('2');

    fireEvent.click(screen.getByTestId('yt-resources-filter-archived'));
    expect(screen.getByRole('link', { name: 'Old tool' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore Pexels' })).toBeTruthy();

    fireEvent.click(screen.getByTestId('archive-resource-pexels'));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]).toMatchObject({ archived: false });
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Pexels' })).toBeNull());
    fireEvent.click(screen.getByTestId('yt-resources-filter-archived'));
    expect(screen.getByRole('link', { name: 'Pexels' })).toBeTruthy();
  });

  it('keeps a link archived while a slower save of another link finishes', async () => {
    let releaseCreate!: () => void;
    const createHeld = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.endsWith('/api/admin/youtube/resources') && method === 'GET') {
          return jsonResponse({
            resources: [PEXELS],
            seededAt: '2026-11-01T00:00:00Z',
            persisted: 'database',
          });
        }
        if (url.endsWith('/api/admin/youtube/resources') && method === 'POST') {
          await createHeld;
          const body = JSON.parse(String(init?.body)) as { name: string; url: string };
          return jsonResponse({
            resource: {
              id: 'coverr-1',
              name: body.name,
              url: body.url,
              lane: 'footage',
              summary: '',
              license: '',
            },
            persisted: 'database',
          });
        }
        if (url.endsWith('/api/admin/youtube/resources/pexels') && method === 'PUT') {
          return jsonResponse({
            resource: { ...PEXELS, archivedAt: '2026-11-02T00:00:00Z' },
            persisted: 'database',
          });
        }
        return jsonResponse({ error: 'missing' }, 404);
      }),
    );

    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    fireEvent.click(screen.getByTestId('yt-resources-add'));
    fireEvent.change(screen.getByLabelText('Resource name'), { target: { value: 'Coverr' } });
    fireEvent.change(screen.getByLabelText('Resource link'), {
      target: { value: 'https://coverr.co/' },
    });
    fireEvent.click(screen.getByTestId('yt-resources-save'));
    fireEvent.click(screen.getByTestId('archive-resource-pexels'));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Pexels' })).toBeNull());

    releaseCreate();
    expect(await screen.findByRole('link', { name: 'Coverr' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pexels' })).toBeNull();
    expect(screen.getByTestId('yt-resources-filter-archived').textContent).toContain('1');
  });

  it('says so when archiving a link fails while no editor is open', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.endsWith('/api/admin/youtube/resources') && method === 'GET') {
          return jsonResponse({
            resources: [PEXELS],
            seededAt: '2026-11-01T00:00:00Z',
            persisted: 'database',
          });
        }
        return jsonResponse({ error: 'The archive is read-only right now.' }, 409);
      }),
    );

    render(<StudioResourcesPage />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();
    fireEvent.click(screen.getByTestId('archive-resource-pexels'));
    expect((await screen.findByTestId('yt-resources-error')).getAttribute('role')).toBe('alert');
    expect(screen.queryByTestId('yt-resources-editor')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pexels' })).toBeTruthy();
  });

  it('closes the editor when the private link it edits is removed', async () => {
    const mine = { ...PEXELS, id: 'mine-1', name: 'My clips', url: 'https://clips.example.com/' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.endsWith('/api/studio/youtube/documents/resource') && method === 'GET') {
          return jsonResponse([{ id: 'mine-1', document: mine, revision: 1 }]);
        }
        if (url.endsWith('/api/studio/youtube/documents/resource/mine-1') && method === 'DELETE') {
          return jsonResponse({});
        }
        return jsonResponse({ error: 'missing' }, 404);
      }),
    );

    render(<StudioResourcesPage memberAccountId="member-1" />);
    expect(await screen.findByText('Your links are saved privately')).toBeTruthy();
    const card = within(screen.getByTestId('yt-resource-mine-1'));
    fireEvent.click(card.getByRole('button', { name: 'Edit' }));
    expect(screen.getByTestId('yt-resources-editor')).toBeTruthy();
    fireEvent.click(card.getByRole('button', { name: 'Remove' }));
    fireEvent.click(card.getByRole('button', { name: 'Remove this link' }));
    await waitFor(() => expect(screen.queryByTestId('yt-resources-editor')).toBeNull());
    expect(screen.queryByRole('link', { name: 'My clips' })).toBeNull();
  });

  it('rejects non-http(s) resource and source URLs from wire responses (F037)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          resources: [
            {
              ...PEXELS,
              id: 'evil-main',
              name: 'Evil link',
              url: 'javascript:alert(1)',
            },
            {
              ...PEXELS,
              id: 'evil-source',
              name: 'Good main bad source',
              url: 'https://safe.example.com/',
              source: { url: 'javascript:alert(2)', forge: 'github' },
            },
          ],
          seededAt: '2026-11-01T00:00:00Z',
          persisted: 'database',
        }),
      ),
    );
    render(<StudioResourcesPage />);
    expect(await screen.findByRole('link', { name: 'Good main bad source' })).toBeTruthy();
    expect(screen.queryByText('Evil link')).toBeNull();
    expect(screen.queryByRole('link', { name: /GitHub for Good main bad source/i })).toBeNull();
  });

  it('resets private links and aborts stale fetches when memberAccountId changes (F039)', async () => {
    let signalA: AbortSignal | undefined;
    let resolveA!: (response: Response) => void;
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const acct = headers['X-LinearBits-Studio-Account'];
      if (acct === 'acct-a') {
        signalA = init?.signal ?? undefined;
        return new Promise<Response>((resolve) => {
          resolveA = resolve;
        });
      }
      return Promise.resolve(
        jsonResponse([
          {
            id: 'b-private',
            document: {
              ...PEXELS,
              id: 'b-private',
              name: 'Account B Secret',
              url: 'https://b.example.com/',
            },
            revision: 1,
          },
        ]),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender } = render(<StudioResourcesPage memberAccountId="acct-a" />);
    await waitFor(() => expect(signalA).toBeDefined());

    rerender(<StudioResourcesPage memberAccountId="acct-b" />);
    expect(signalA?.aborted).toBe(true);
    expect(await screen.findByRole('link', { name: 'Account B Secret' })).toBeTruthy();

    // Even if Account A resolves late, it must not leak onto Account B.
    await act(async () => {
      resolveA(
        jsonResponse([
          {
            id: 'a-private',
            document: {
              ...PEXELS,
              id: 'a-private',
              name: 'Account A Secret',
              url: 'https://a.example.com/',
            },
            revision: 1,
          },
        ]),
      );
    });
    expect(screen.queryByRole('link', { name: 'Account A Secret' })).toBeNull();
  });
});
