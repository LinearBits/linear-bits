/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import type { Profile } from '@linearbits/shared/api/types';
import {
  createStarterArticleDraft,
  getCustomArticle,
  getPendingArticleUpload,
  saveCustomArticle,
} from '@/surfaces/learning/article-studio/articleDrafts';
import { resendPendingArticleUploads } from '@/surfaces/learning/article-studio/articleStudioApi';
import { AdminArticlesPage } from './AdminArticlesPage';

const auth = vi.hoisted(() => ({
  profile: { email: 'admin@linearbits.com', admin_role: 'owner' } as Profile,
  impersonating: false,
  userId: 'owner-1',
}));
// What the open composer's guard answers: false while it holds unsaved edits.
const composer = vi.hoisted(() => ({ allowLeave: false }));
// What the open link form's guard answers.
const linkForm = vi.hoisted(() => ({ allowLeave: true }));

vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => auth }));
vi.mock('@admin/shell/AdminGate', () => ({
  AdminGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/surfaces/learning/article-studio/StudioResourcesPage', () => ({
  StudioResourcesPage: ({
    onLeaveGuardChange,
  }: {
    onLeaveGuardChange?: (guard: (() => Promise<boolean>) | null) => void;
  }) => {
    useLayoutEffect(() => {
      onLeaveGuardChange?.(async () => linkForm.allowLeave);
      return () => onLeaveGuardChange?.(null);
    }, [onLeaveGuardChange]);
    return <div>Shared resources loaded</div>;
  },
}));
vi.mock('@/surfaces/learning/article-studio/StudioAICopilot', () => ({
  StudioAICopilot: () => null,
}));
vi.mock('@/surfaces/learning/article-studio/StudioArticlesTab', () => ({
  StudioArticlesTab: ({
    onLeaveGuardChange,
  }: {
    onLeaveGuardChange?: (guard: (() => Promise<boolean>) | null) => void;
  }) => {
    useLayoutEffect(() => {
      onLeaveGuardChange?.(async () => composer.allowLeave);
      return () => onLeaveGuardChange?.(null);
    }, [onLeaveGuardChange]);
    return <div>Articles tab loaded</div>;
  },
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/admin/articles');
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ articles: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  composer.allowLeave = false;
  linkForm.allowLeave = true;
});

// The tab mounts once the article list has loaded; under a full parallel run
// that can take longer than findBy's 1s default.
const settle = { timeout: 5000 };

describe('Articles admin tabs', () => {
  // Switching to Shared resources unmounted an open composer with no prompt.
  it('stays on Articles while the open composer holds unsaved edits', async () => {
    render(<AdminArticlesPage />);
    await screen.findByText('Articles tab loaded', {}, settle);

    await act(async () => {
      fireEvent.click(screen.getByRole('tab', { name: 'Shared resources' }));
    });
    expect(screen.getByText('Articles tab loaded')).toBeTruthy();
    expect(screen.queryByText('Shared resources loaded')).toBeNull();

    composer.allowLeave = true;
    fireEvent.click(screen.getByRole('tab', { name: 'Shared resources' }));
    expect(await screen.findByText('Shared resources loaded')).toBeTruthy();
  });

  // Switching from Shared resources dropped a half-typed link with no prompt.
  it('stays on Shared resources while the link form holds unsaved edits', async () => {
    window.history.replaceState(null, '', '/admin/articles?tab=resources');
    render(<AdminArticlesPage />);
    expect(screen.getByText('Shared resources loaded')).toBeTruthy();

    linkForm.allowLeave = false;
    await act(async () => {
      fireEvent.click(screen.getByRole('tab', { name: 'Articles' }));
    });
    expect(screen.getByText('Shared resources loaded')).toBeTruthy();
    expect(window.location.search).toBe('?tab=resources');

    linkForm.allowLeave = true;
    fireEvent.click(screen.getByRole('tab', { name: 'Articles' }));
    expect(await screen.findByText('Articles tab loaded', {}, settle)).toBeTruthy();
    expect(screen.queryByText('Shared resources loaded')).toBeNull();
  });

  it('shows a loading skeleton on the theme surface until the list arrives', async () => {
    let answerList: () => void = () => undefined;
    const listAsked = new Promise<void>((resolve) => (answerList = resolve));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        await listAsked;
        return new Response(JSON.stringify({ articles: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
    render(<AdminArticlesPage />);

    expect(screen.getByRole('status').textContent).toBe('Loading articles…');
    expect(screen.getByTestId('admin-articles-page').className).not.toMatch(/bg-\[|text-slate/);
    answerList();
    await screen.findByText('Articles tab loaded', {}, settle);
    expect(screen.queryByTestId('admin-articles-loading')).toBeNull();
  });

  // Retry reloaded the whole admin app, dropping anything else open in it.
  it('retries a failed database load by asking for the list again', async () => {
    const answers = [500, 200];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/healthz')) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ articles: [] }), {
        status: answers.shift() ?? 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminArticlesPage />);
    expect((await screen.findByRole('alert', {}, settle)).textContent).toBe(
      'Could not load the article database. Retry before editing.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await screen.findByText('Articles tab loaded', {}, settle)).toBeTruthy();
    const articleLoads = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/admin/youtube/articles'),
    );
    expect(articleLoads).toHaveLength(2);
  });

  it('puts focus back on Retry when the retry fails too', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('/healthz')
        ? new Response(JSON.stringify({ ok: true }), { status: 200 })
        : new Response('{}', { status: 503 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminArticlesPage />);
    const retry = await screen.findByRole('button', { name: 'Retry' }, settle);
    retry.focus();

    fireEvent.click(retry);
    const again = await screen.findByRole('button', { name: 'Retry' }, settle);
    await waitFor(() => expect(document.activeElement).toBe(again));
    const articleLoads = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/admin/youtube/articles'),
    );
    expect(articleLoads).toHaveLength(2);
  });

  // A token renewal hands back a new profile object; re-hydrating then pruned drafts mid-edit.
  it('loads the article database once while the profile object is refreshed', async () => {
    const view = render(<AdminArticlesPage />);
    await screen.findByText('Articles tab loaded', {}, settle);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    auth.profile = { ...auth.profile };
    view.rerender(<AdminArticlesPage />);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  // The studio's resend can create a local-only article while the list is on its way.
  it('keeps an article the server took after the database list was asked for', async () => {
    window.localStorage.clear();
    saveCustomArticle(createStarterArticleDraft({ slug: 'resent-create', title: 'Resent' }), {
      create: true,
    });
    let answerList: () => void = () => undefined;
    const listAsked = new Promise<void>((resolve) => (answerList = resolve));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const json = (body: unknown) =>
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        if (init?.method === 'PUT') {
          return json({
            slug: 'resent-create',
            status: 'review',
            updatedAt: new Date().toISOString(),
          });
        }
        await listAsked;
        // The list as the server had it when asked: another article, not this one yet.
        return json({
          articles: [
            { slug: 'older-article', status: 'published', updatedAt: '2026-11-01T00:00:00Z' },
          ],
        });
      }),
    );
    render(<AdminArticlesPage />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    await resendPendingArticleUploads();
    expect(getPendingArticleUpload('resent-create')).toBeNull();
    answerList();
    await waitFor(() => expect(screen.queryByText(/Could not load/)).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getCustomArticle('resent-create')?.title).toBe('Resent');
    window.localStorage.clear();
  });
});
