/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyServerArticlesHydration,
  createStarterArticleDraft,
  getArticleMetadata,
  getArticleStatus,
  getCustomArticle,
  getPendingArticleUpload,
  listPendingArticleMoves,
  markArticleUploaded,
  recordPendingArticleMove,
  sameArticleBody,
  saveCustomArticle,
  setArticleStatus,
} from './articleDrafts';
import {
  keepLocalArticleCopy,
  resendPendingArticleUploads,
  saveStudioArticleToServer,
  takeServerArticleCopy,
} from './articleStudioApi';
import type { Article } from './types';

const T1 = '2026-11-01T00:00:00.000Z';
const T2 = '2026-11-02T00:00:00.000Z';
const T3 = '2026-11-03T00:00:00.000Z';

type Row = { slug: string; status: string; updatedAt: string; article: unknown };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** The same object with every key order reversed, the way jsonb may hand it back. */
function reversedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .reverse()
        .map(([key, inner]) => [key, reversedKeys(inner)]),
    );
  }
  return value;
}

/**
 * A server holding `rows`: PUT and status PATCH check `expectedUpdatedAt`
 * the way the studio API does and stamp a fresh revision on success.
 */
function serveStudio(rows: Map<string, Row>, opts: { failPatch?: boolean } = {}) {
  let clock = 3;
  const calls: string[] = [];
  const spy = vi.spyOn(window, 'fetch').mockImplementation(async (url, init) => {
    const method = init?.method ?? 'GET';
    const path = new URL(String(url), window.location.href).pathname;
    calls.push(`${method} ${path}`);
    if (method === 'GET') return json({ articles: [...rows.values()] });
    const slug = decodeURIComponent(path.split('/')[5] ?? '');
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      expectedUpdatedAt?: string;
      create?: boolean;
      article?: unknown;
      status?: string;
    };
    const existing = rows.get(slug);
    if (method === 'PATCH') {
      if (opts.failPatch) return json({ error: 'down' }, 503);
      if (!existing) return json({ error: 'missing' }, 404);
      const next = { ...existing, status: body.status ?? existing.status };
      rows.set(slug, next);
      return json(next);
    }
    if (body.create ? existing : existing?.updatedAt !== body.expectedUpdatedAt) {
      return json({ error: 'stale' }, 409);
    }
    clock += 1;
    const next: Row = {
      slug,
      status: body.status ?? existing?.status ?? 'review',
      updatedAt: `2026-11-0${clock}T00:00:00.000Z`,
      article: body.article,
    };
    rows.set(slug, next);
    return json(next);
  });
  return { spy, calls };
}

/** A local edit based on revision T1 of `server`'s row, whatever the server holds now. */
function pendingEditOver(server: Row, local: Article): void {
  applyServerArticlesHydration([{ ...server, updatedAt: T1 }]);
  saveCustomArticle(local);
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('article upload conflicts', () => {
  it('reads a server copy with its keys reordered as the same body', () => {
    const article = createStarterArticleDraft({ slug: 'same-body', title: 'Same body' });
    expect(sameArticleBody(reversedKeys(article), article)).toBe(true);
    expect(sameArticleBody({ ...article, title: 'Other' }, article)).toBe(false);
  });

  it('settles silently when the server already took this copy and only its answer was lost', async () => {
    const local = createStarterArticleDraft({ slug: 'lost-answer', title: 'Lost answer' });
    const base = createStarterArticleDraft({ slug: 'lost-answer', title: 'Older' });
    const rows = new Map<string, Row>();
    pendingEditOver({ slug: 'lost-answer', status: 'review', updatedAt: T1, article: base }, local);
    // The PUT committed (T2) but the response never arrived: the base is still T1.
    rows.set('lost-answer', {
      slug: 'lost-answer',
      status: 'review',
      updatedAt: T2,
      article: reversedKeys(local),
    });
    serveStudio(rows);

    await resendPendingArticleUploads();
    expect(getPendingArticleUpload('lost-answer')).toBeNull();
    expect(getArticleMetadata('lost-answer').updatedAt).toBe(T2);
  });

  it('asks the writer when another tab changed the article, and keeps mine over it on request', async () => {
    const mine = createStarterArticleDraft({ slug: 'two-tabs', title: 'Mine' });
    const theirs = createStarterArticleDraft({ slug: 'two-tabs', title: 'Theirs' });
    const rows = new Map<string, Row>([
      ['two-tabs', { slug: 'two-tabs', status: 'review', updatedAt: T2, article: theirs }],
    ]);
    pendingEditOver({ slug: 'two-tabs', status: 'review', updatedAt: T1, article: theirs }, mine);
    const { calls } = serveStudio(rows);

    const refused = await saveStudioArticleToServer(mine, { alreadySavedLocally: true }).catch(
      (error: unknown) => error,
    );
    expect(refused).toMatchObject({
      name: 'StudioArticleConflictError',
      slug: 'two-tabs',
      serverUpdatedAt: T2,
    });
    expect(getPendingArticleUpload('two-tabs')).not.toBeNull();

    await keepLocalArticleCopy('two-tabs', T2);
    expect(getPendingArticleUpload('two-tabs')).toBeNull();
    expect((rows.get('two-tabs')?.article as Article).title).toBe('Mine');
    expect(calls.filter((call) => call.startsWith('PUT')).length).toBe(2);
  });

  it('asks again when a colleague saves between the prompt and Keep my copy', async () => {
    const mine = createStarterArticleDraft({ slug: 'late-colleague', title: 'Mine' });
    const theirs = createStarterArticleDraft({ slug: 'late-colleague', title: 'Theirs' });
    const rows = new Map<string, Row>([
      [
        'late-colleague',
        { slug: 'late-colleague', status: 'review', updatedAt: T2, article: theirs },
      ],
    ]);
    pendingEditOver(
      { slug: 'late-colleague', status: 'review', updatedAt: T1, article: theirs },
      mine,
    );
    serveStudio(rows);
    const refused = (await saveStudioArticleToServer(mine, { alreadySavedLocally: true }).catch(
      (error: unknown) => error,
    )) as { serverUpdatedAt: string | null };
    expect(refused.serverUpdatedAt).toBe(T2);

    // The colleague's save lands while the prompt is open.
    const colleague = createStarterArticleDraft({ slug: 'late-colleague', title: 'Colleague' });
    rows.set('late-colleague', {
      slug: 'late-colleague',
      status: 'review',
      updatedAt: T3,
      article: colleague,
    });

    const again = await keepLocalArticleCopy('late-colleague', refused.serverUpdatedAt).catch(
      (error: unknown) => error,
    );
    expect(again).toMatchObject({
      name: 'StudioArticleConflictError',
      serverUpdatedAt: T3,
    });
    expect((rows.get('late-colleague')?.article as Article).title).toBe('Colleague');
    expect(getPendingArticleUpload('late-colleague')).not.toBeNull();
  });

  it('drops this copy and loads the server one when the writer takes the server copy', async () => {
    const mine = createStarterArticleDraft({ slug: 'take-server', title: 'Mine' });
    const theirs = createStarterArticleDraft({ slug: 'take-server', title: 'Theirs' });
    const rows = new Map<string, Row>([
      ['take-server', { slug: 'take-server', status: 'published', updatedAt: T3, article: theirs }],
    ]);
    pendingEditOver(
      { slug: 'take-server', status: 'published', updatedAt: T1, article: theirs },
      mine,
    );
    serveStudio(rows);

    const loaded = await takeServerArticleCopy('take-server');
    expect(loaded?.title).toBe('Theirs');
    expect(getCustomArticle('take-server')?.title).toBe('Theirs');
    expect(getPendingArticleUpload('take-server')).toBeNull();
  });
});

describe('renames saved while the server was unreachable', () => {
  it('unpublishes the old slug once the new copy reaches the server', async () => {
    const rows = new Map<string, Row>([
      ['old-name', { slug: 'old-name', status: 'published', updatedAt: T1, article: {} }],
    ]);
    setArticleStatus('old-name', 'published');
    saveCustomArticle(createStarterArticleDraft({ slug: 'new-name', title: 'Renamed' }), {
      create: true,
    });
    recordPendingArticleMove('old-name', 'new-name');
    serveStudio(rows);

    await resendPendingArticleUploads();
    expect(getPendingArticleUpload('new-name')).toBeNull();
    expect(rows.get('old-name')?.status).toBe('unpublished');
    expect(getArticleStatus('old-name')).toBe('unpublished');
    expect(listPendingArticleMoves()).toEqual({});
  });

  it('keeps the move when the unpublish fails and retries it on the next studio load', async () => {
    const rows = new Map<string, Row>([
      ['old-slug', { slug: 'old-slug', status: 'published', updatedAt: T1, article: {} }],
    ]);
    saveCustomArticle(createStarterArticleDraft({ slug: 'new-slug', title: 'Renamed' }), {
      create: true,
    });
    recordPendingArticleMove('old-slug', 'new-slug');
    const first = serveStudio(rows, { failPatch: true });
    await resendPendingArticleUploads();
    expect(getPendingArticleUpload('new-slug')).toBeNull();
    expect(listPendingArticleMoves()).toEqual({ 'old-slug': 'new-slug' });
    first.spy.mockRestore();

    markArticleUploaded('new-slug');
    serveStudio(rows);
    await resendPendingArticleUploads();
    expect(rows.get('old-slug')?.status).toBe('unpublished');
    expect(listPendingArticleMoves()).toEqual({});
  });
});
