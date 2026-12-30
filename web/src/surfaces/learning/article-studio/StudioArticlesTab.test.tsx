/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetBackendStatus } from '@/lib/network/backendStatus';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  CUSTOM_ARTICLES_EVENT,
  applyServerArticlesHydration,
  createStarterArticleDraft,
  getArticleStagedNote,
  getArticleStatus,
  getCustomArticle,
  getPendingArticleUpload,
  isArticleSavedOnThisDevice,
  markArticleUploaded,
  saveCustomArticle,
  setArticleStatus,
} from '@/surfaces/learning/article-studio/articleDrafts';
import { articleFor } from '@/surfaces/learning/article-studio/catalog';
import {
  flushStudioArticleStagedNote,
  resendPendingArticleUploads,
  saveStudioArticleToServer,
  updateStudioArticleStagedNote,
  updateStudioArticleStatus,
} from './articleStudioApi';
import { AppConfirmDialogHost } from '@/shell/chrome/AppConfirmDialogHost';
import { StudioArticlesTab } from './StudioArticlesTab';

vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));

// The catalog, with one slug's body load held open on request.
const catalogLoad = vi.hoisted(() => ({ hold: null as string | null }));
vi.mock('@/surfaces/learning/article-studio/catalog', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/article-studio/catalog')>();
  return {
    ...actual,
    loadArticle: (slug: string) =>
      catalogLoad.hold === slug ? new Promise<never>(() => undefined) : actual.loadArticle(slug),
  };
});

describe('Studio articles tab', () => {
  afterEach(() => {
    resetBackendStatus(currentAppRuntime(), true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    catalogLoad.hold = null;
  });

  it('opens a new article on n, but not while a field has the keyboard', async () => {
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    expect(screen.getByTestId('new-studio-article-btn').getAttribute('aria-keyshortcuts')).toBe(
      'n',
    );
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search studio articles' }), {
      key: 'n',
    });
    expect(screen.queryByTestId('yt-articles-composer')).toBeNull();

    fireEvent.keyDown(document.body, { key: 'n' });
    expect(await screen.findByTestId('yt-articles-composer')).toBeTruthy();
  });

  it('sorts catalog cards and supports keyboard browsing from the search field', () => {
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const sort = screen.getByRole('combobox', { name: 'Sort studio articles' });
    fireEvent.change(sort, { target: { value: 'title' } });
    const cards = screen.getAllByRole('button', { name: /^Open article:/ });
    const titles = cards.map((card) => card.getAttribute('aria-label') ?? '');
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
    const search = screen.getByRole('searchbox', { name: 'Search studio articles' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(cards[0]);
    fireEvent.keyDown(cards[0]!, { key: 'End' });
    expect(document.activeElement).toBe(cards.at(-1));
  });

  it('keeps the status filter, search and selected article in the address', () => {
    window.history.replaceState(null, '', '/?status=review&q=memory');
    const view = render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    expect(screen.getByTestId('articles-filter-review').getAttribute('aria-pressed')).toBe('true');
    const search = screen.getByRole('searchbox', { name: 'Search studio articles' });
    expect((search as HTMLInputElement).value).toBe('memory');

    fireEvent.click(screen.getByTestId('articles-filter-all'));
    fireEvent.change(search, { target: { value: '' } });
    let params = new URL(window.location.href).searchParams;
    expect(params.get('status')).toBeNull();
    expect(params.get('q')).toBeNull();

    fireEvent.click(screen.getByTestId('articles-filter-published'));
    expect(new URL(window.location.href).searchParams.get('status')).toBe('published');
    fireEvent.click(screen.getByTestId('articles-filter-all'));
    const open = screen.getAllByRole('button', { name: /^Open article:/ });
    const target = open[open.length - 1]!;
    const slug = target.getAttribute('data-testid')!.replace('article-open-', '');
    fireEvent.click(target);
    params = new URL(window.location.href).searchParams;
    expect(params.get('article')).toBe(slug);
    view.unmount();
  });

  it('sends a Current story note still waiting on its debounce when the tab unmounts', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ slug: 'why-you-remember-the-road', status: 'published' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const view = render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    fireEvent.change(await screen.findByTestId('article-staged-note-input'), {
      target: { value: 'Re-record stop 3' },
    });
    const patches = () =>
      fetchSpy.mock.calls.filter(
        ([url, init]) => String(url).endsWith('/status') && init?.method === 'PATCH',
      );
    expect(patches()).toHaveLength(0);

    view.unmount();

    // Sent at unmount, not 400 ms later when the debounce would have fired.
    expect(patches()).toHaveLength(1);
    const body = JSON.parse(String(patches()[0]?.[1]?.body)) as { stagedNote?: string };
    expect(body.stagedNote).toBe('Re-record stop 3');
  });

  it('keeps a flushed note on this device when the server refuses it', async () => {
    const slug = 'why-you-remember-the-road';
    vi.spyOn(window, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'down' }), { status: 503 }),
    );
    void updateStudioArticleStagedNote(slug, 'Check stop 2');
    await expect(flushStudioArticleStagedNote(slug)).resolves.toBeUndefined();
    expect(getArticleStagedNote(slug)).toBe('Check stop 2');
  });

  it('keeps a note typed while an earlier note save was in flight', async () => {
    vi.useFakeTimers();
    try {
      const slug = 'why-you-remember-the-road';
      const sent: string[] = [];
      let releaseFirst!: () => void;
      const firstHeld = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { stagedNote?: string };
        sent.push(body.stagedNote ?? '');
        if (sent.length === 1) await firstHeld;
        return new Response(
          JSON.stringify({ slug, status: 'published', stagedNote: body.stagedNote }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      void updateStudioArticleStagedNote(slug, 'Check stop');
      await vi.advanceTimersByTimeAsync(400);
      expect(sent).toEqual(['Check stop']);
      void updateStudioArticleStagedNote(slug, 'Check stop 3');
      releaseFirst();
      await vi.advanceTimersByTimeAsync(0);
      expect(getArticleStagedNote(slug)).toBe('Check stop 3');

      await vi.advanceTimersByTimeAsync(400);
      expect(sent).toEqual(['Check stop', 'Check stop 3']);
      expect(getArticleStagedNote(slug)).toBe('Check stop 3');
    } finally {
      vi.useRealTimers();
    }
  });

  it('archives an article out of the working list without touching its status', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { isArchived?: boolean };
      return new Response(
        JSON.stringify({
          slug: 'two-sum-complement-lens',
          status: 'published',
          isStaged: false,
          isArchived: Boolean(body.isArchived),
          ...(body.isArchived ? { archivedAt: '2026-11-02T00:00:00Z' } : {}),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const list = screen.getByTestId('yt-articles-list-scroll');
    expect(within(list).getByTestId('article-card-two-sum-complement-lens')).toBeTruthy();
    expect(screen.queryByTestId('articles-filter-archived')).toBeNull();

    fireEvent.click(screen.getByTestId('card-archive-article-two-sum-complement-lens'));
    await waitFor(() =>
      expect(within(list).queryByTestId('article-card-two-sum-complement-lens')).toBeNull(),
    );
    const patch = fetchSpy.mock.calls.find(([url]) =>
      String(url).endsWith('/two-sum-complement-lens/status'),
    );
    // No status rides along: the server keeps whatever publish state it has.
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ isArchived: true });

    fireEvent.click(screen.getByTestId('articles-filter-archived'));
    expect(screen.getByTestId('articles-filter-archived').textContent).toContain('(1)');
    const card = within(list).getByTestId('article-card-two-sum-complement-lens');
    expect(within(card).getByText('published')).toBeTruthy();
    expect(card.className).not.toContain('is-staged');

    fireEvent.click(screen.getByRole('button', { name: /^Restore / }));
    await waitFor(() =>
      expect(within(list).queryByTestId('article-card-two-sum-complement-lens')).toBeNull(),
    );
    fireEvent.click(screen.getByTestId('articles-filter-archived'));
    expect(within(list).getByTestId('article-card-two-sum-complement-lens')).toBeTruthy();
  });

  it('hands focus to the card that takes the place of one archived from the list', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            slug: 'two-sum-complement-lens',
            status: 'published',
            isStaged: false,
            isArchived: true,
            archivedAt: '2026-11-02T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const list = screen.getByTestId('yt-articles-list-scroll');
    const opens = () => [...list.querySelectorAll<HTMLElement>('.yt-card-select')];
    const at = opens().indexOf(screen.getByTestId('article-open-two-sum-complement-lens'));
    const archive = screen.getByTestId('card-archive-article-two-sum-complement-lens');
    archive.focus();
    fireEvent.click(archive);
    await waitFor(() =>
      expect(within(list).queryByTestId('article-card-two-sum-complement-lens')).toBeNull(),
    );
    expect(document.activeElement).toBe(opens()[Math.min(at, opens().length - 1)]);
  });

  it.each([
    { status: 500, contentType: 'application/json', body: '{"error":"boom"}' },
    { status: 200, contentType: 'text/html', body: '<!doctype html><title>Learn</title>' },
  ])(
    'restores the working list after an invalid archive response ($status)',
    async ({ status, contentType, body }) => {
      vi.spyOn(window, 'fetch').mockResolvedValue(
        new Response(body, { status, headers: { 'Content-Type': contentType } }),
      );
      const alert = vi.fn();
      vi.stubGlobal('alert', alert);
      render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
      const list = screen.getByTestId('yt-articles-list-scroll');

      fireEvent.click(screen.getByTestId('card-archive-article-two-sum-complement-lens'));
      await waitFor(() => expect(alert).toHaveBeenCalledOnce());
      expect(String(alert.mock.calls[0]?.[0])).toMatch(/Could not archive/);
      await waitFor(() =>
        expect(within(list).getByTestId('article-card-two-sum-complement-lens')).toBeTruthy(),
      );
      expect(screen.queryByTestId('articles-filter-archived')).toBeNull();
    },
  );

  it('takes the archive from the server', () => {
    applyServerArticlesHydration([
      {
        slug: 'why-you-remember-the-road',
        status: 'published',
        isArchived: true,
        archivedAt: '2026-11-01T00:00:00Z',
      },
    ]);
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const list = screen.getByTestId('yt-articles-list-scroll');
    expect(within(list).queryByTestId('article-card-why-you-remember-the-road')).toBeNull();
    expect(screen.getByTestId('articles-filter-archived').textContent).toContain('(1)');
    expect(screen.getByTestId('article-archived-badge')).toBeTruthy();
  });

  it('asks before deleting an article and keeps it when the server refuses', async () => {
    saveCustomArticle(
      createStarterArticleDraft({ slug: 'studio-custom-article', title: 'Studio custom article' }),
    );
    markArticleUploaded('studio-custom-article');
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockImplementation(
        async () => new Response(JSON.stringify({ error: 'delete refused' }), { status: 403 }),
      );
    render(
      <>
        <AppConfirmDialogHost />
        <StudioArticlesTab initialSelectedSlug="studio-custom-article" />
      </>,
    );

    fireEvent.click(screen.getByTestId('delete-studio-article-btn'));
    const typed = await within(await screen.findByRole('alertdialog')).findByRole('textbox');
    fireEvent.submit(typed.closest('form')!);
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    fireEvent.change(typed, { target: { value: 'Studio custom article' } });
    fireEvent.submit(typed.closest('form')!);
    expect(await screen.findByText('delete refused')).toBeTruthy();
    expect(getCustomArticle('studio-custom-article')).toBeTruthy();
  });

  // While the next article's body loaded (or after its load failed), the AI
  // actions still sent the previously selected article's Markdown.
  it('sends the selected article to the AI copilot, never the one selected before it', async () => {
    const first = 'why-you-remember-the-road';
    const second = 'two-sum-complement-lens';
    const firstTitle = articleFor(first)!.title;
    const onOpenAICopilot = vi.fn();
    const sentMarkdown = () => String(onOpenAICopilot.mock.lastCall?.[1]?.markdown ?? '');
    const { rerender } = render(
      <StudioArticlesTab initialSelectedSlug={first} onOpenAICopilot={onOpenAICopilot} />,
    );
    await waitFor(() => {
      fireEvent.click(screen.getByTestId('article-openai-copilot-btn'));
      expect(sentMarkdown()).toContain(firstTitle);
    });

    catalogLoad.hold = second;
    rerender(<StudioArticlesTab initialSelectedSlug={second} onOpenAICopilot={onOpenAICopilot} />);
    fireEvent.click(screen.getByTestId('article-openai-copilot-btn'));
    expect(onOpenAICopilot.mock.lastCall?.[1]?.slug).toBe(second);
    expect(sentMarkdown()).not.toContain(firstTitle);
    fireEvent.click(screen.getByTestId('article-to-script-btn'));
    expect(sentMarkdown()).not.toContain(firstTitle);
  });

  it('asks before publishing an article from the status control', async () => {
    const slug = 'why-you-remember-the-road';
    setArticleStatus(slug, 'review');
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ slug, status: 'published' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<StudioArticlesTab initialSelectedSlug={slug} />);
    const publish = within(screen.getByRole('group', { name: 'Set article status' })).getByRole(
      'button',
      { name: 'Published' },
    );

    fireEvent.click(publish);
    expect(confirm).toHaveBeenCalledOnce();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getArticleStatus(slug)).toBe('review');

    confirm.mockReturnValue(true);
    fireEvent.click(publish);
    await waitFor(() => expect(getArticleStatus(slug)).toBe('published'));
    expect(fetchSpy.mock.calls.some(([url]) => String(url).endsWith('/status'))).toBe(true);
  });

  it('copies an AI draft without opening an empty composer', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(
      <StudioArticlesTab
        initialSelectedSlug="why-you-remember-the-road"
        pendingAIDraft={{
          title: 'AI draft',
          subtitle: '',
          markdown: '# AI draft body',
          summary: '',
          invariant: '',
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('copy-ai-draft-markdown-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('copy-ai-draft-markdown-btn').textContent).toBe('Markdown copied'),
    );
    expect(writeText).toHaveBeenCalledWith('# AI draft body');
    expect(screen.queryByTestId('yt-articles-composer')).toBeNull();
  });

  it('does not claim an offline save was kept here when storage refused it', async () => {
    const setItem = window.localStorage.setItem.bind(window.localStorage);
    const refuse = vi.spyOn(window.localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'article-studio:custom-articles:v1') {
        throw new DOMException('quota', 'QuotaExceededError');
      }
      setItem(key, value);
    });
    vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const draft = createStarterArticleDraft({ slug: 'full-disk', title: 'Full disk' });

    await expect(saveStudioArticleToServer(draft)).rejects.toThrow(/^Not saved/);
    expect(isArticleSavedOnThisDevice('full-disk')).toBe(false);

    refuse.mockRestore();
    await expect(saveStudioArticleToServer(draft)).rejects.toThrow(/^Saved on this device only/);
    expect(isArticleSavedOnThisDevice('full-disk')).toBe(true);
    expect(getCustomArticle('full-disk')?.title).toBe('Full disk');
  });

  it('saves an AI draft once when its button is clicked twice', async () => {
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockImplementation(() => new Promise<Response>(() => undefined));
    render(
      <StudioArticlesTab
        initialSelectedSlug="why-you-remember-the-road"
        pendingAIDraft={{
          title: 'AI double click',
          subtitle: '',
          markdown: '# AI double click',
          summary: '',
          invariant: '',
        }}
      />,
    );
    const save = screen.getByTestId('save-ai-draft-to-catalog-btn');
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const creates = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PUT');
    expect(creates).toHaveLength(1);
    expect(getCustomArticle('ai-double-click')).not.toBeNull();
    expect(getCustomArticle('ai-double-click-2')).toBeNull();
  });

  it('rebuilds the article list once a Current story note pauses, not on every keystroke', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const input = (await screen.findByTestId('article-staged-note-input')) as HTMLInputElement;
    let changes = 0;
    const count = () => (changes += 1);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, count);
    try {
      for (const value of ['R', 'Re', 'Re-record']) fireEvent.change(input, { target: { value } });
      expect(input.value).toBe('Re-record');
      expect(changes).toBe(0);
      await waitFor(() => expect(changes).toBe(1));
      expect(getArticleStagedNote('why-you-remember-the-road')).toBe('Re-record');
    } finally {
      window.removeEventListener(CUSTOM_ARTICLES_EVENT, count);
    }
  });

  it('sends a save that reached only this browser when the studio opens', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'offline-save', title: 'Offline save' }), {
      create: true,
    });
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ slug: 'offline-save', status: 'review' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    render(<StudioArticlesTab initialSelectedSlug="offline-save" />);
    await waitFor(() => expect(getPendingArticleUpload('offline-save')).toBeNull());
    const put = fetchSpy.mock.calls.find(
      ([url, init]) =>
        init?.method === 'PUT' &&
        new URL(String(url), window.location.href).pathname ===
          '/api/admin/youtube/articles/offline-save',
    );
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
      create: true,
      title: 'Offline save',
    });
  });

  it('uploads a local-only save before publishing it, so the server never publishes the old body', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'local-edit', title: 'Newer body' }));
    setArticleStatus('local-edit', 'review');
    let serverReachable = false;
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      if (!serverReachable) throw new TypeError('offline');
      const method = init?.method ?? 'GET';
      const body =
        method === 'GET'
          ? { articles: [{ slug: 'local-edit', updatedAt: '2026-11-01T00:00:00Z' }] }
          : { slug: 'local-edit', status: method === 'PATCH' ? 'published' : 'review' };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    render(<StudioArticlesTab initialSelectedSlug="local-edit" />);
    // The studio-open resend finds the server unreachable; the save stays pending.
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(getPendingArticleUpload('local-edit')).not.toBeNull();

    serverReachable = true;
    const before = fetchSpy.mock.calls.length;
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Set article status' })).getByRole('button', {
        name: 'Published',
      }),
    );
    await waitFor(() => expect(getPendingArticleUpload('local-edit')).toBeNull());
    await waitFor(() => expect(getArticleStatus('local-edit')).toBe('published'));
    const sent = fetchSpy.mock.calls.slice(before).map(([url, init]) => {
      const path = new URL(String(url), window.location.href).pathname;
      return `${init?.method ?? 'GET'} ${path}`;
    });
    const put = sent.indexOf('PUT /api/admin/youtube/articles/local-edit');
    const patch = sent.indexOf('PATCH /api/admin/youtube/articles/local-edit/status');
    expect(put).toBeGreaterThanOrEqual(0);
    expect(patch).toBeGreaterThan(put);
  });

  it('keeps a save made while the studio-open resend is in flight, and sends it after', async () => {
    let serverAt = '2026-11-01T00:00:00.000Z';
    const puts: Array<{ expectedUpdatedAt?: string; article?: { title?: string } }> = [];
    let releaseFirst: () => void = () => undefined;
    // The server answers PUTs in arrival order; the first is held until released.
    let serverQueue = new Promise<void>((resolve) => (releaseFirst = resolve));
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      if (init?.method !== 'PUT') return json({ articles: [] });
      const body = JSON.parse(String(init.body)) as (typeof puts)[number];
      puts.push(body);
      const turn = serverQueue;
      let done: () => void = () => undefined;
      serverQueue = new Promise<void>((resolve) => (done = resolve));
      await turn;
      try {
        if (body.expectedUpdatedAt !== serverAt) return json({ error: 'stale' }, 409);
        serverAt = `2026-11-0${puts.indexOf(body) + 2}T00:00:00.000Z`;
        return json({
          slug: 'race-save',
          status: 'review',
          updatedAt: serverAt,
          article: body.article,
        });
      } finally {
        done();
      }
    });
    const draft = createStarterArticleDraft({ slug: 'race-save', title: 'Server body' });
    applyServerArticlesHydration([
      { slug: 'race-save', status: 'review', updatedAt: serverAt, article: draft },
    ]);
    saveCustomArticle({ ...draft, title: 'First body' });

    const resend = resendPendingArticleUploads();
    await waitFor(() => expect(puts).toHaveLength(1));
    // The writer saves again while the resend's upload is still out.
    const second = saveCustomArticle({ ...draft, title: 'Second body' });
    const secondUpload = saveStudioArticleToServer(second, { alreadySavedLocally: true });
    releaseFirst();
    await resend;
    // The server took the older body; it must not replace the newer save here.
    expect(getCustomArticle('race-save')?.title).toBe('Second body');

    await secondUpload;
    expect(puts.map((put) => [put.article?.title, put.expectedUpdatedAt])).toEqual([
      ['First body', '2026-11-01T00:00:00.000Z'],
      ['Second body', '2026-11-02T00:00:00.000Z'],
    ]);
    expect(getPendingArticleUpload('race-save')).toBeNull();
    expect(getCustomArticle('race-save')?.title).toBe('Second body');
  });

  it('publishes a never-sent new article through its create, so a failing PATCH cannot show it unpublished', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'fresh-publish', title: 'Fresh' }), {
      create: true,
    });
    expect(getArticleStatus('fresh-publish')).toBe('review');
    const sent: string[] = [];
    let created: Record<string, unknown> = {};
    vi.spyOn(window, 'fetch').mockImplementation(async (url, init) => {
      const method = init?.method ?? 'GET';
      sent.push(`${method} ${new URL(String(url), window.location.href).pathname}`);
      if (method === 'PUT') {
        created = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            slug: 'fresh-publish',
            status: created.status,
            updatedAt: '2026-11-02T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ error: 'down' }), { status: 503 });
    });

    await expect(updateStudioArticleStatus('fresh-publish', 'published')).resolves.toBe(
      'published',
    );
    // The create made it live; a status PATCH that failed after it rolled the list back to Review.
    expect(created).toMatchObject({ create: true, status: 'published' });
    expect(sent).toEqual(['PUT /api/admin/youtube/articles/fresh-publish']);
    expect(getArticleStatus('fresh-publish')).toBe('published');
    expect(getPendingArticleUpload('fresh-publish')).toBeNull();
  });

  it('leaves a new article exactly as typed after its first save', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    const guards: Array<(() => Promise<boolean>) | null> = [];
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(
      <StudioArticlesTab
        initialSelectedSlug="why-you-remember-the-road"
        onLeaveGuardChange={(guard) => guards.push(guard)}
      />,
    );
    fireEvent.click(screen.getByTestId('new-studio-article-btn'));
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Typed tags article' },
    });
    fireEvent.change(screen.getByLabelText('Article tags'), { target: { value: 'graphs,bfs' } });
    fireEvent.change(screen.getByLabelText('Article dek'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    await screen.findByText(/Saved "Typed tags article"/);
    expect((screen.getByLabelText('Article tags') as HTMLInputElement).value).toBe('graphs,bfs');
    expect((screen.getByLabelText('Article dek') as HTMLTextAreaElement).value).toBe('');
    expect(new URL(window.location.href).searchParams.get('article')).toBe('typed-tags-article');
    await expect(guards.filter(Boolean).at(-1)!()).resolves.toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("hands the open composer's unsaved-changes guard to the host", async () => {
    const guards: Array<(() => Promise<boolean>) | null> = [];
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(
      <StudioArticlesTab
        initialSelectedSlug="why-you-remember-the-road"
        onLeaveGuardChange={(guard) => guards.push(guard)}
      />,
    );
    fireEvent.click(screen.getByTestId('new-studio-article-btn'));
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Unsaved host switch' },
    });
    const guard = guards.filter(Boolean).at(-1)!;
    await expect(guard()).resolves.toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
  });

  it('shows a compact article list that hides subtitles and remembers the choice', () => {
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const list = screen.getByTestId('yt-articles-list-scroll');
    const subtitles = () => list.querySelectorAll('.yt-article-card-sub').length;
    expect(subtitles()).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('switch', { name: 'Compact list' }));
    expect(list.getAttribute('data-compact')).toBe('true');
    expect(subtitles()).toBe(0);
    expect(window.localStorage.getItem('article-studio:studio-compact-list')).toBe('1');
  });

  it('offers a way back when a search leaves the article list empty', () => {
    render(<StudioArticlesTab initialSelectedSlug="why-you-remember-the-road" />);
    const search = screen.getByRole('searchbox', { name: 'Search studio articles' });
    fireEvent.change(search, { target: { value: 'zzzz no such article zzzz' } });
    expect(screen.getByText('No articles match this view.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show every article' }));
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(search);
    expect(screen.queryByText('No articles match this view.')).toBeNull();
  });
});
