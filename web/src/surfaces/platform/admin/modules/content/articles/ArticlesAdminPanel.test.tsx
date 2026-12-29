/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { apiUrl } from '@linearbits/shared/api/request';
import {
  createStarterArticleDraft,
  setArticleStatus,
} from '@/surfaces/learning/article-studio/articleDrafts';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ArticlesAdminPanel } from './ArticlesAdminPanel';

const renderPanel = () =>
  render(
    <ToastProvider>
      <ArticlesAdminPanel />
    </ToastProvider>,
  );

vi.mock('@/components/shared/surfaceSlots', () => ({ OrbitDiscussion: () => null }));
const studioApi = vi.hoisted(() => ({
  saveStudioArticleToServer: vi.fn(async (article: unknown) => article),
  deleteStudioArticleFromServer: vi.fn(async (slug: string) => {
    const drafts = await import('@/surfaces/learning/article-studio/articleDrafts');
    drafts.deleteCustomArticle(slug);
  }),
  setStudioArticleArchived: vi.fn(async (slug: string, archived: boolean) => {
    const drafts = await import('@/surfaces/learning/article-studio/articleDrafts');
    drafts.setArticleArchived(slug, archived);
    return archived;
  }),
}));
vi.mock('@/surfaces/learning/article-studio/articleStudioApi', () => studioApi);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
  json({ articles: [] }),
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  window.localStorage.clear();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

describe('ArticlesAdminPanel', () => {
  it('lists static catalog articles, opens Block Editor to create a custom draft, and deletes it', async () => {
    renderPanel();
    expect(await screen.findByText(/18 articles · 0 custom drafts/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /New Article in Block Editor/i }));
    expect(screen.getByRole('heading', { name: 'Create New Article' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Admin Authored Memory Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    // A new article waits for review; this list shows it once it is published.
    setArticleStatus('admin-authored-memory-essay', 'published');
    fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));

    expect(screen.getByText(/19 articles · 1 custom drafts/)).toBeTruthy();
    expect(screen.getByText('Admin Authored Memory Essay')).toBeTruthy();
    // The save reaches the studio database; let its import settle before the
    // delete starts another (overlapping first imports can miss the mock).
    await waitFor(() =>
      expect(studioApi.saveStudioArticleToServer).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'admin-authored-memory-essay' }),
        { alreadySavedLocally: true },
      ),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /Delete custom draft admin-authored-memory-essay/i,
      }),
    );
    // Destructive and server-backed, so it waits for a confirmation.
    expect(studioApi.deleteStudioArticleFromServer).not.toHaveBeenCalled();
    expect(screen.getByText(/19 articles · 1 custom drafts/)).toBeTruthy();
    fireEvent.change(within(await screen.findByRole('dialog')).getByRole('textbox'), {
      target: { value: 'Admin Authored Memory Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    await waitFor(() =>
      expect(studioApi.deleteStudioArticleFromServer).toHaveBeenCalledWith(
        'admin-authored-memory-essay',
      ),
    );
    expect(await screen.findByText(/18 articles · 0 custom drafts/)).toBeTruthy();
  });

  it('keeps a custom draft listed when the server refuses its delete', async () => {
    renderPanel();
    await screen.findByText(/18 articles · 0 custom drafts/);
    fireEvent.click(screen.getByRole('button', { name: /New Article in Block Editor/i }));
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Refused Delete Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    setArticleStatus('refused-delete-essay', 'published');
    fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
    await waitFor(() => expect(studioApi.saveStudioArticleToServer).toHaveBeenCalled());

    studioApi.deleteStudioArticleFromServer.mockRejectedValueOnce(
      new Error('The article changed; reload before deleting.'),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Delete custom draft refused-delete-essay/i }),
    );
    // Readers can open it, so its title is typed first.
    fireEvent.click(await screen.findByRole('button', { name: 'Delete draft' }));
    expect(studioApi.deleteStudioArticleFromServer).not.toHaveBeenCalled();
    fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox'), {
      target: { value: 'Refused Delete Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'The article changed; reload before deleting.',
    );
    expect(screen.getByText(/19 articles · 1 custom drafts/)).toBeTruthy();
  });

  it('keeps the draft in the composer when the server refuses its delete', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    renderPanel();
    await screen.findByText(/18 articles · 0 custom drafts/);
    fireEvent.click(screen.getByRole('button', { name: /New Article in Block Editor/i }));
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Composer Delete Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    await waitFor(() => expect(studioApi.saveStudioArticleToServer).toHaveBeenCalled());

    studioApi.deleteStudioArticleFromServer.mockRejectedValueOnce(
      new Error('The article changed; reload before deleting.'),
    );
    fireEvent.click(await screen.findByRole('button', { name: /Delete Draft/i }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'The article changed; reload before deleting.',
    );
    setArticleStatus('composer-delete-essay', 'published');
    fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
    expect(screen.getByText(/19 articles · 1 custom drafts/)).toBeTruthy();
  });

  it('closes the composer once its delete lands, so a later Save cannot recreate the article', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    renderPanel();
    await screen.findByText(/18 articles · 0 custom drafts/);
    fireEvent.click(screen.getByRole('button', { name: /New Article in Block Editor/i }));
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Composer Deleted Essay' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    await waitFor(() => expect(studioApi.saveStudioArticleToServer).toHaveBeenCalled());

    fireEvent.click(await screen.findByRole('button', { name: /Delete Draft/i }));
    await waitFor(() =>
      expect(studioApi.deleteStudioArticleFromServer).toHaveBeenCalledWith(
        'composer-deleted-essay',
      ),
    );
    expect(await screen.findByText(/18 articles · 0 custom drafts/)).toBeTruthy();
    expect(screen.queryByLabelText('Article title')).toBeNull();
    expect(screen.getByText('Article deleted')).toBeTruthy();
  });

  it('reports an archive failure as a console toast, not a browser alert', async () => {
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    studioApi.setStudioArticleArchived.mockRejectedValueOnce(new Error('Archive refused.'));
    renderPanel();
    fireEvent.click(await screen.findByTestId('admin-archive-article-how-a-memory-is-made'));
    expect(await screen.findByText('Archive refused.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it('tints the source chips with theme tokens', async () => {
    renderPanel();
    const chip = (await screen.findAllByText('Catalog'))[0]!.closest('span')!;
    expect(chip.className).toContain('bg-panel2');
    expect(chip.className).not.toMatch(/slate|emerald/);
  });

  it('archives an article out of the catalog list and restores it from Archived', async () => {
    renderPanel();
    const slug = 'how-a-memory-is-made';
    fireEvent.click(await screen.findByTestId(`admin-archive-article-${slug}`));
    await waitFor(() => expect(screen.queryByTestId(`admin-archive-article-${slug}`)).toBeNull());
    expect(studioApi.setStudioArticleArchived).toHaveBeenCalledWith(slug, true);
    expect(screen.getByTestId('admin-articles-filter-archived').textContent).toContain('(1)');

    fireEvent.click(screen.getByTestId('admin-articles-filter-archived'));
    fireEvent.click(screen.getByTestId(`admin-archive-article-${slug}`));
    await waitFor(() =>
      expect(studioApi.setStudioArticleArchived).toHaveBeenCalledWith(slug, false),
    );
    await waitFor(() => expect(screen.queryByTestId(`admin-archive-article-${slug}`)).toBeNull());
    fireEvent.click(screen.getByTestId('admin-articles-filter-archived'));
    expect(screen.getByTestId(`admin-archive-article-${slug}`)).toBeTruthy();
  });

  // The panel read only this browser's copy: on a fresh browser server-only
  // articles were missing and archive flags were stale, so a toggle sent the
  // inverse of the server's state.
  it('lists the studio database catalog before offering any edit', async () => {
    const serverOnly = createStarterArticleDraft({
      slug: 'server-only-essay',
      title: 'Server Only Essay',
    });
    fetchMock.mockResolvedValueOnce(
      json({
        articles: [
          {
            slug: serverOnly.slug,
            status: 'published',
            title: serverOnly.title,
            article: serverOnly,
          },
          { slug: 'how-a-memory-is-made', status: 'published', isArchived: true },
        ],
      }),
    );
    renderPanel();
    expect(screen.getByText(/Loading the article database/).getAttribute('role')).toBe('status');
    expect(screen.queryByTestId('admin-archive-article-how-a-memory-is-made')).toBeNull();

    expect(await screen.findByText('Server Only Essay')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      apiUrl('/api/admin/youtube/articles'),
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(screen.queryByTestId('admin-archive-article-how-a-memory-is-made')).toBeNull();
    fireEvent.click(screen.getByTestId('admin-articles-filter-archived'));
    fireEvent.click(screen.getByTestId('admin-archive-article-how-a-memory-is-made'));
    await waitFor(() =>
      expect(studioApi.setStudioArticleArchived).toHaveBeenCalledWith(
        'how-a-memory-is-made',
        false,
      ),
    );
  });

  it('holds the catalog behind a retry when the database cannot be read', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'down' }, 503));
    renderPanel();
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Could not load the article database/,
    );
    expect(screen.queryByRole('button', { name: /New Article in Block Editor/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/18 articles · 0 custom drafts/)).toBeTruthy();
    const articleLoads = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/admin/youtube/articles'),
    );
    expect(articleLoads).toHaveLength(2);
  });

  it('shows a designed empty state with a Clear filters action when search matches nothing', async () => {
    renderPanel();
    await screen.findByText(/18 articles · 0 custom drafts/);

    const search = screen.getByLabelText('Search articles catalog');
    fireEvent.change(search, { target: { value: 'nonexistent-query-xyz' } });
    expect(await screen.findByText('No articles match these filters')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByText('No articles match these filters')).toBeNull();
    expect((search as HTMLInputElement).value).toBe('');
  });
});
