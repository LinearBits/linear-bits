/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthContext, type AuthApi } from '@/platform/session/authContext';
import { pushAppUrl } from '@/hooks/appRoute';
import { AppConfirmDialogHost } from '@/shell/chrome/AppConfirmDialogHost';
import { ArticleStudio } from './ArticleStudio';
import { readFileSync } from 'node:fs';
import { ALL_ARTICLES, ARTICLE_SERIES, LATEST_ARTICLE, filterArticles } from './catalog';
import {
  createStarterArticleDraft,
  getCustomArticle,
  markArticleUploaded,
  saveCustomArticle,
  setArticleStatus,
} from './articleDrafts';

vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));

const TOPIC = 'Practice & method';

afterEach(cleanup);
beforeEach(() => {
  window.history.replaceState(null, '', '/learn/articles');
  window.localStorage.clear();
});

const cards = () => document.querySelectorAll('.article-studio__card');

function renderAs(profile: Record<string, unknown> | null, impersonating = false) {
  const auth = { profile, impersonating } as unknown as AuthApi;
  return render(
    <AuthContext.Provider value={auth}>
      <ArticleStudio />
    </AuthContext.Provider>,
  );
}

describe('Article authoring belongs to the admin studio', () => {
  it('keeps visitors and learners on the reader even with a compose link', () => {
    window.history.replaceState(null, '', '/learn/articles?compose=1');
    renderAs({ id: 'u1', email: 'learner@example.com' });
    expect(screen.queryByLabelText('Composer mode')).toBeNull();
    expect(screen.queryByRole('link', { name: /YouTube Studio/ })).toBeNull();
    expect(cards().length).toBeGreaterThan(0);
  });

  it('gives admins a link into the studio Articles tab and the composer', () => {
    renderAs({ id: 'a1', email: 'editor@linearbits.com', admin_role: 'admin' });
    expect(screen.getByRole('link', { name: /Write in Studio/ }).getAttribute('href')).toBe(
      '/admin/articles',
    );
    cleanup();

    window.history.replaceState(null, '', '/learn/articles?compose=1');
    renderAs({ id: 'a1', email: 'editor@linearbits.com', admin_role: 'admin' });
    expect(screen.getByLabelText('Composer mode')).toBeTruthy();
  });

  it('hides authoring while an admin impersonates a learner', () => {
    renderAs({ id: 'a1', email: 'editor@linearbits.com', admin_role: 'admin' }, true);
    expect(screen.queryByRole('link', { name: /YouTube Studio/ })).toBeNull();
  });

  it('hydrates DB-persisted custom articles from /api/articles/published on public /learn/articles', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/articles/published')) {
        return new Response(
          JSON.stringify({
            articles: [
              {
                slug: 'db-dynamic-article',
                title: 'Dynamic DB Article on Public Shelf',
                status: 'published',
                article: {
                  slug: 'db-dynamic-article',
                  title: 'Dynamic DB Article on Public Shelf',
                  dek: 'Hydrated from Postgres into public Articles Studio',
                  category: 'Memory & learning',
                  series: 'spatial-mind',
                  seriesTitle: 'The Spatial Mind',
                  part: 99,
                  publishedAt: '2026-11-01',
                  readingMinutes: 5,
                  tags: ['postgres'],
                  question: 'Does /api/articles/published hydrate full DB articles?',
                  bigIdea: 'Full article_json payloads render on the public shelf.',
                  cover: {
                    src: '/articles/covers/why-you-remember-the-road.webp',
                    alt: 'Cover',
                    caption: 'Caption',
                    setting: 'Hall',
                    cast: 'Tya',
                    action: 'Action',
                    decode: 'Decode',
                    probe: 'Probe',
                  },
                  scenes: [],
                  blocks: [{ kind: 'p', text: 'Dynamic paragraph from Postgres.' }],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    try {
      window.history.replaceState(null, '', '/learn/articles/library');
      render(<ArticleStudio />);
      expect(await screen.findByText('Dynamic DB Article on Public Shelf')).toBeTruthy();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  // A reader's cached copy of an article the server deleted kept rendering:
  // the merge never dropped a slug missing from the server's answer.
  it('stops showing a cached article the server no longer has', async () => {
    saveCustomArticle(
      createStarterArticleDraft({ slug: 'deleted-on-server', title: 'Gone Essay' }),
    );
    markArticleUploaded('deleted-on-server');
    setArticleStatus('deleted-on-server', 'published');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ articles: [], statusBySlug: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    try {
      window.history.replaceState(null, '', '/learn/articles/deleted-on-server');
      render(<ArticleStudio />);
      expect(await screen.findByRole('heading', { name: 'Article not found' })).toBeTruthy();
      expect(getCustomArticle('deleted-on-server')).toBeNull();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('Articles front page', () => {
  it('renders a compact browsing dashboard with spotlight, series index, live filters, and all articles', () => {
    render(<ArticleStudio />);
    expect(screen.getByRole('heading', { level: 1, name: 'Articles' })).toBeTruthy();
    // Featured: the newest article when none is marked featured in the studio.
    expect(screen.getByRole('heading', { level: 2, name: LATEST_ARTICLE!.title })).toBeTruthy();
    // All articles are immediately browsable right on the landing dashboard.
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    for (const series of ARTICLE_SERIES) {
      expect(screen.getByRole('heading', { level: 3, name: series.title })).toBeTruthy();
    }
    expect(screen.getAllByRole('link', { name: 'Full library' })[0]?.getAttribute('href')).toBe(
      '/learn/articles/library',
    );
    // Featured inference prompt toggles the big idea inline without hiding the cover art.
    expect(screen.queryByText(LATEST_ARTICLE!.bigIdea)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal idea' }));
    expect(screen.getByText(LATEST_ARTICLE!.bigIdea)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide idea' }));
    expect(screen.queryByText(LATEST_ARTICLE!.bigIdea)).toBeNull();
  });

  it('filters live by search, topic, series, and tag, and carries active filters to the full library', () => {
    render(<ArticleStudio />);
    const topicGroup = screen.getByRole('group', { name: 'Filter by topic' });
    fireEvent.click(within(topicGroup).getByRole('button', { name: new RegExp(`^${TOPIC}`) }));
    expect(cards()).toHaveLength(ALL_ARTICLES.filter((a) => a.category === TOPIC).length);
    expect(screen.getByRole('link', { name: 'Open in full library' }).getAttribute('href')).toBe(
      `/learn/articles/library?topic=${encodeURIComponent(TOPIC).replace(/%20/g, '+')}`,
    );

    const search = screen.getByRole('searchbox', { name: 'Search articles' });
    fireEvent.change(search, { target: { value: 'zzqx-no-match' } });
    expect(cards()).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'No matches for “zzqx-no-match”' })).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Browse articles' })).getByRole('button', {
        name: 'Clear filters',
      }),
    );
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    expect(document.activeElement).toBe(search);

    fireEvent.click(screen.getByRole('button', { name: 'Tags' }));
    const tagsGroup = screen.getByRole('group', { name: 'Popular tags' });
    fireEvent.click(within(tagsGroup).getByRole('button', { name: /^#sleep/ }));
    expect(cards()).toHaveLength(ALL_ARTICLES.filter((a) => a.tags.includes('sleep')).length);
  });

  it('switches between series shelves, compact grid, and index rows and remembers the choice', () => {
    render(<ArticleStudio />);
    fireEvent.click(screen.getByRole('button', { name: 'Index view' }));
    expect(document.querySelectorAll('.article-landing__row')).toHaveLength(ALL_ARTICLES.length);
    expect(window.localStorage.getItem('article-studio:landing-view')).toBe('index');

    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(document.querySelectorAll('.article-landing__card')).toHaveLength(ALL_ARTICLES.length);
    expect(window.localStorage.getItem('article-studio:landing-view')).toBe('grid');
  });

  it('offers to pick up an article this browser has started', () => {
    const started = ALL_ARTICLES[2]!;
    window.localStorage.setItem(
      'article-studio:reading-history:v1',
      JSON.stringify([{ slug: started.slug, progress: 0.4, at: Date.now() }]),
    );
    render(<ArticleStudio />);
    const region = screen.getByRole('region', { name: 'Pick up where you left off' });
    expect(region.textContent).toContain(started.title);
    expect(region.textContent).toContain('40% read');
  });

  it('sends a filter link from before the front page existed to the library', () => {
    window.history.replaceState(null, '', '/learn/articles?tag=sleep');
    render(<ArticleStudio />);
    expect(window.location.pathname).toBe('/learn/articles/library');
    expect(window.location.search).toBe('?tag=sleep');
    expect(cards()).toHaveLength(ALL_ARTICLES.filter((a) => a.tags.includes('sleep')).length);
  });
});

describe('Articles Studio library', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/articles/library');
  });

  it('shelves every article under its series in reading order', () => {
    render(<ArticleStudio />);
    expect(screen.getByRole('heading', { level: 1, name: 'The library.' })).toBeTruthy();
    for (const series of ARTICLE_SERIES) {
      expect(screen.getByRole('heading', { level: 2, name: series.title })).toBeTruthy();
    }
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    expect(cards()[0]?.getAttribute('href')).toBe(`/learn/articles/${ALL_ARTICLES[0]?.slug}`);
    expect(cards()[0]?.querySelector('.article-studio__card-art img')?.getAttribute('src')).toBe(
      ALL_ARTICLES[0]?.cover.src,
    );
    expect(cards()[0]?.textContent).toContain(ALL_ARTICLES[0]?.cover.probe);
  });

  it('filters by topic chip, writes the URL, and keeps series counts honest', () => {
    render(<ArticleStudio />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${TOPIC}`) }));
    expect(new URL(window.location.href).searchParams.get('topic')).toBe(TOPIC);
    expect(cards()).toHaveLength(ALL_ARTICLES.filter((a) => a.category === TOPIC).length);
    expect(screen.getByRole('heading', { level: 2, name: TOPIC })).toBeTruthy();
    // A series with no part on this topic is still listed, at zero and disabled.
    const empty = ARTICLE_SERIES.find((s) => !s.articles.some((a) => a.category === TOPIC));
    expect(empty).toBeTruthy();
    const chip = screen.getByRole('button', { name: new RegExp(`^${empty?.title}`) });
    expect(chip).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    expect(window.location.search).toBe('');
  });

  it('searches titles, descriptions, arguments and tags from the shelf alone', () => {
    render(<ArticleStudio />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search articles' }), {
      target: { value: 'perceptron' },
    });
    const expected = ALL_ARTICLES.filter((a) =>
      /perceptron/i.test(`${a.title} ${a.dek} ${a.question} ${a.bigIdea} ${a.tags.join(' ')}`),
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(cards()).toHaveLength(expected.length);
    expect(new URL(window.location.href).searchParams.get('q')).toBe('perceptron');
  });

  it('keeps the spaces a reader types between search words', () => {
    render(<ArticleStudio />);
    const box = screen.getByRole('searchbox', { name: 'Search articles' }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'memory ' } });
    expect(box.value).toBe('memory ');
    expect(new URL(window.location.href).searchParams.get('q')).toBe('memory');
    fireEvent.change(box, { target: { value: 'memory palace' } });
    expect(box.value).toBe('memory palace');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box.value).toBe('');
  });

  it('clears only the selected filter and keeps the shareable shelf state', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/articles/library?series=spatial-mind&q=road&tag=sleep',
    );
    render(<ArticleStudio />);
    const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search articles' });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search.value).toBe('');
    expect(new URL(window.location.href).searchParams.get('series')).toBe('spatial-mind');
    fireEvent.click(screen.getByRole('button', { name: /^Remove series / }));
    expect(document.activeElement).toBe(search);
    const params = new URL(window.location.href).searchParams;
    expect(params.get('series')).toBeNull();
    expect(params.get('tag')).toBe('sleep');
    expect(params.get('q')).toBeNull();
  });

  it('moves from search to the results section without rewriting the shelf URL', () => {
    render(<ArticleStudio />);
    const input = screen.getByRole('searchbox', { name: 'Search articles' });
    fireEvent.change(input, { target: { value: 'memory' } });
    const url = window.location.href;
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Article results' }));
    expect(window.location.href).toBe(url);
  });

  it('opens on a shared tag link and can drop the tag', () => {
    window.history.replaceState(null, '', '/learn/articles/library?tag=sleep');
    render(<ArticleStudio />);
    const expected = ALL_ARTICLES.filter((a) => a.tags.includes('sleep'));
    expect(expected.length).toBeGreaterThan(0);
    expect(cards()).toHaveLength(expected.length);
    fireEvent.click(screen.getByRole('button', { name: '#sleep' }));
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    expect(new URL(window.location.href).searchParams.get('tag')).toBeNull();
  });

  it('names the search that empties the library and clears it with every filter', () => {
    window.history.replaceState(null, '', '/learn/articles/library?q=zzqxnothing&tag=sleep');
    render(<ArticleStudio />);
    expect(cards()).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'No matches for “zzqxnothing”' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all articles' }));
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search articles' }));
    const params = new URL(window.location.href).searchParams;
    expect(params.get('q')).toBeNull();
    expect(params.get('tag')).toBeNull();
  });

  it('switches card density and remembers it for the next visit', () => {
    render(<ArticleStudio />);
    fireEvent.click(screen.getByRole('button', { name: 'List layout' }));
    expect(document.querySelector('.article-studio__grid')?.getAttribute('data-layout')).toBe(
      'list',
    );
    expect(window.localStorage.getItem('article-studio:density')).toBe('list');
  });

  it('puts the index rail beside the stories and leads with the newest article', () => {
    render(<ArticleStudio />);
    const lib = document.querySelector('.article-studio__lib');
    expect(lib?.children).toHaveLength(2);
    expect(lib?.children[0]?.classList.contains('article-studio__rail')).toBe(true);
    expect(lib?.children[1]?.classList.contains('article-studio__main')).toBe(true);
    const lead = document.querySelector('.article-studio__lead');
    expect(lead?.getAttribute('href')).toBe(`/learn/articles/${LATEST_ARTICLE?.slug}`);
    expect(lead?.textContent).toContain(LATEST_ARTICLE?.title);
    // The lead is a feature, not a shelf entry: the card count stays the article count.
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
  });

  it('drops the lead when the reader narrows the shelf', () => {
    window.history.replaceState(null, '', '/learn/articles/library?q=perceptron');
    render(<ArticleStudio />);
    expect(document.querySelector('.article-studio__lead')).toBeNull();
  });

  it('groups the newest-first stream under month headings', () => {
    window.history.replaceState(null, '', '/learn/articles/library?sort=newest');
    render(<ArticleStudio />);
    const headings = [...document.querySelectorAll('.article-studio__month > h3')];
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0]?.textContent).toMatch(/^[A-Z][a-z]+ \d{4}\d+ articles?$/);
    expect(cards()).toHaveLength(ALL_ARTICLES.length);
  });
});

describe('Articles Studio memory route', () => {
  it('shows a scene for each main idea and recalls before revealing the illustration', async () => {
    window.history.replaceState(null, '', '/learn/articles/why-you-remember-the-road');
    render(<ArticleStudio />);
    const route = await screen.findByRole('navigation', { name: 'Article memory route' });
    expect(route.textContent).toContain('Your route · 6 rooms');
    expect(document.querySelector('.article-reader__cover img')?.getAttribute('src')).toBe(
      '/articles/covers/why-you-remember-the-road.webp',
    );
    expect(screen.queryByText(ALL_ARTICLES[0]!.bigIdea)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: "Reveal the article's idea" }));
    expect(screen.getByText(ALL_ARTICLES[0]!.bigIdea)).toBeTruthy();
    expect(screen.getAllByText('The puzzle').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.article-scene')).toHaveLength(6);
    expect(document.querySelectorAll('.article-scene__art')).toHaveLength(6);
    expect(document.querySelector('.article-scene__art')?.getAttribute('src')).toBe(
      '/articles/scenes/spatial-mind/why-you-remember-the-road-01.webp',
    );
    expect(document.querySelectorAll('.article-scene__decode')).toHaveLength(0);
    expect(screen.queryByText(/The road poses the article's question/)).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Check the meaning' })[0]!);
    expect(document.querySelectorAll('.article-scene__decode')).toHaveLength(1);
    expect(screen.getByText(/The road poses the article's question/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Test my memory' })[0]!);
    expect(window.location.search).toBe('?recall=1');
    expect(document.querySelectorAll('.article-scene__art')).toHaveLength(0);
    expect(screen.queryByText(ALL_ARTICLES[0]!.bigIdea)).toBeNull();
    expect(screen.queryByText('The puzzle')).toBeNull();
    expect(screen.queryByText('Turnstile hall')).toBeNull();
    expect(screen.getAllByText(/Which room is this\?/)).toHaveLength(6);
    expect(screen.queryByText(/Close your eyes and walk through the home/)).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Need a clue' })[0]!);
    expect(screen.getByText('Setting: hall')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Need a clue' })[0]!);
    expect(screen.getByText('Cast: Tya')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reveal room' })[0]!);
    expect(document.querySelectorAll('.article-scene__art')).toHaveLength(1);
    expect(document.querySelectorAll('.article-scene__decode')).toHaveLength(0);
    expect(screen.getByText('What does the road give the loose fact?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Check the meaning' }));
    expect(screen.getByText(/spatial addresses help recover ideas/)).toBeTruthy();
  });

  it('opens an article when the path has a trailing slash', async () => {
    window.history.replaceState(null, '', '/learn/articles/why-you-remember-the-road/');
    render(<ArticleStudio />);
    expect(await screen.findByRole('navigation', { name: 'Article memory route' })).toBeTruthy();
  });

  it('opens primary research from a linked source citation', async () => {
    window.history.replaceState(null, '', '/learn/articles/recognition-is-not-recall');
    render(<ArticleStudio />);
    const citation = await screen.findByRole('link', {
      name: /Karpicke.*Metacognitive strategies in student learning/,
    });
    expect(citation.getAttribute('href')).toBe(
      'https://learninglab.psych.purdue.edu/downloads/2009/2009_Karpicke_Butler_Roediger.pdf',
    );
  });

  it('reads in two columns: a rail with the series and contents beside the prose', async () => {
    window.history.replaceState(null, '', '/learn/articles/why-you-remember-the-road');
    render(<ArticleStudio />);
    await screen.findByRole('navigation', { name: 'Article memory route' });
    const layout = document.querySelector('.article-reader__layout');
    expect(layout?.children[0]?.classList.contains('article-reader__rail')).toBe(true);
    expect(layout?.children[1]?.querySelector('.article-studio__prose')).toBeTruthy();
    const current = layout?.querySelector('.article-reader__series-list [aria-current="page"]');
    expect(current?.getAttribute('href')).toBe('/learn/articles/why-you-remember-the-road');
    expect(screen.getByRole('navigation', { name: 'In this article' })).toBeTruthy();
  });

  it('keeps series, tag, and query on the way back to the shelf', async () => {
    window.history.replaceState(
      null,
      '',
      '/learn/articles/why-you-remember-the-road?series=spatial-mind&tag=sleep&q=road&recall=1',
    );
    render(<ArticleStudio />);
    const back = await screen.findByRole('link', { name: 'Back to articles' });
    expect(back.getAttribute('href')).toBe(
      '/learn/articles/library?series=spatial-mind&tag=sleep&q=road',
    );
  });

  it('transitions between front page, library and article on browser popstate', async () => {
    render(<ArticleStudio />);
    expect(screen.getByRole('heading', { level: 1, name: 'Articles' })).toBeTruthy();

    window.history.pushState(null, '', '/learn/articles/library');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('heading', { level: 1, name: 'The library.' })).toBeTruthy();

    window.history.pushState(null, '', '/learn/articles/why-you-remember-the-road');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(await screen.findByRole('navigation', { name: 'Article memory route' })).toBeTruthy();
  });

  it('syncs route state on pushAppUrl without popstate and keeps composer open when server delete fails', async () => {
    render(<ArticleStudio />);
    pushAppUrl('/learn/articles/library');
    expect(await screen.findByRole('heading', { level: 1, name: 'The library.' })).toBeTruthy();
    cleanup();

    saveCustomArticle(
      createStarterArticleDraft({ slug: 'protected-draft', title: 'Protected Draft' }),
    );
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (
        init?.method === 'DELETE' &&
        url.includes('/api/admin/youtube/articles/protected-draft')
      ) {
        return new Response(JSON.stringify({ error: 'Delete blocked by policy.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ articles: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      window.history.replaceState(null, '', '/learn/articles?compose=1&edit=protected-draft');
      renderAs({ id: 'a1', email: 'editor@linearbits.com', admin_role: 'admin' });
      const deleteBtn = await screen.findByRole('button', { name: 'Delete Draft' });
      render(<AppConfirmDialogHost />);
      fireEvent.click(deleteBtn);
      const typed = await within(await screen.findByRole('alertdialog')).findByRole('textbox');
      fireEvent.change(typed, { target: { value: 'Protected Draft' } });
      fireEvent.submit(typed.closest('form')!);

      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain('Delete blocked by policy.'),
      );
      expect(screen.getByLabelText('Composer mode')).toBeTruthy();
      expect(getCustomArticle('protected-draft')).not.toBeNull();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('article search', () => {
  it('requires each word instead of the whole box as one phrase', () => {
    const article = ALL_ARTICLES.find((row) => row.tags.length > 0 && row.title.includes(' '));
    expect(article).toBeTruthy();
    const titleWord = article!.title.toLowerCase().split(/\s+/)[0]!;
    const query = `${titleWord} ${article!.tags[0]}`;
    expect(article!.title.toLowerCase().includes(query)).toBe(false);
    expect(filterArticles({ query }).some((row) => row.slug === article!.slug)).toBe(true);
    expect(filterArticles({ query: `${query} not-a-real-word` })).toHaveLength(0);
  });
});

describe('article pager', () => {
  it('lets a long previous or next title shrink instead of painting over its neighbor', () => {
    const css = readFileSync('src/surfaces/learning/article-studio/articleStudio.css', 'utf8');
    expect(css).toMatch(/\.article-studio__pager a \{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.article-studio__pager strong \{[^}]*text-overflow:\s*ellipsis/);
  });
});
