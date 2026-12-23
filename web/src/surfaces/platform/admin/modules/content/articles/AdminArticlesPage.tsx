import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl } from '@linearbits/shared/api/request';
import { Skeleton, WorkspacePageHeader } from '@linearbits/sdk/ui';
import { FileTextIcon, Link2Icon } from 'lucide-react';
import { BrowserRouter } from 'react-router-dom';
import { canOpenYouTubeStudio } from '@/lib/adminAccess';
import { getAdminUrl } from '@/lib/adminUrl';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { StudioArticlesTab } from '@/surfaces/learning/article-studio/StudioArticlesTab';
import { StudioAICopilot } from '@/surfaces/learning/article-studio/StudioAICopilot';
import { StudioResourcesPage } from '@/surfaces/learning/article-studio/StudioResourcesPage';
import {
  applyServerArticlesHydration,
  type ServerHydratedArticleInput,
} from '@/surfaces/learning/article-studio/articleDrafts';
import type { StudioAIAction } from '@/surfaces/learning/article-studio/articleStudioApi';
import { AdminGate } from '@admin/shell/AdminGate';
import { useAuth } from '@admin/shell/adminAuth';
import '@/surfaces/learning/article-studio/articleAdminStudio.css';

type ArticleContext = { slug: string; title: string; markdown: string; category: string };
type GeneratedDraft = {
  title: string;
  subtitle: string;
  markdown: string;
  summary: string;
  invariant: string;
};
type StudioTab = 'articles' | 'resources';
const TABS = [
  { id: 'articles', label: 'Articles', icon: <FileTextIcon /> },
  { id: 'resources', label: 'Shared resources', icon: <Link2Icon /> },
];
type LeaveGuard = () => boolean;

function ArticlesLoading() {
  return (
    <div role="status" className="flex flex-col gap-3 p-5" data-testid="admin-articles-loading">
      <span className="sr-only">Loading articles…</span>
      <Skeleton className="h-8 w-56 max-w-full" />
      <Skeleton className="h-10 w-full" />
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-24 w-full" />
      ))}
    </div>
  );
}

function AdminArticlesContent() {
  const { profile, impersonating } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const retryRef = useRef<HTMLButtonElement>(null);
  const [copilot, setCopilot] = useState<{
    action: StudioAIAction;
    context: ArticleContext;
  } | null>(null);
  const [generated, setGenerated] = useState<GeneratedDraft | null>(null);
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('article');
  const [tab, setTab] = useState<StudioTab>(
    params.get('tab') === 'resources' ? 'resources' : 'articles',
  );
  // Each tab's unsaved-changes guard: the open article composer, the open link form.
  const leaveGuards = useRef<Record<StudioTab, LeaveGuard | null>>({
    articles: null,
    resources: null,
  });
  const registerArticleLeaveGuard = useCallback((guard: LeaveGuard | null) => {
    leaveGuards.current.articles = guard;
  }, []);
  const registerResourceLeaveGuard = useCallback((guard: LeaveGuard | null) => {
    leaveGuards.current.resources = guard;
  }, []);
  const chooseTab = (next: StudioTab) => {
    if (next !== tab && !(leaveGuards.current[tab]?.() ?? true)) return;
    setTab(next);
    setCopilot(null);
    const url = new URL(window.location.href);
    if (next === 'resources') url.searchParams.set('tab', 'resources');
    else url.searchParams.delete('tab');
    replaceAppUrl(url.pathname + url.search);
  };

  // A profile refresh hands back a new object; only the access answer may rerun the load.
  const canOpen = canOpenYouTubeStudio(profile);
  useEffect(() => {
    if (impersonating || !canOpen) return;
    const controller = new AbortController();
    // A save the server takes while this list is on its way (the studio's resend
    // of a local-only save, say) is missing from it but not deleted.
    const requestedAt = Date.now();
    void window
      .fetch(apiUrl('/api/admin/youtube/articles'), {
        credentials: 'include',
        signal: controller.signal,
      })
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Could not load the article database. Retry before editing.');
        return response.json() as Promise<{ articles?: ServerHydratedArticleInput[] }>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (Array.isArray(data.articles))
          applyServerArticlesHydration(data.articles, { authoritative: true, requestedAt });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load the article database.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });
    return () => {
      controller.abort();
    };
  }, [impersonating, canOpen, attempt]);

  const retryLoad = () => {
    setError('');
    setLoaded(false);
    setAttempt((count) => count + 1);
  };
  // A retry that fails again brings back the button it took away.
  useEffect(() => {
    if (attempt === 0 || !error) return;
    const active = document.activeElement;
    if (active === null || active === document.body) retryRef.current?.focus();
  }, [attempt, error]);

  if (impersonating || !canOpen) return <NotFoundPanel />;
  return (
    <main
      className="yt-studio flex h-full min-h-0 w-full flex-col"
      data-testid="admin-articles-page"
    >
      <WorkspacePageHeader
        backHref={getAdminUrl()}
        backLabel="Back to Admin"
        title="Articles admin"
        tabs={TABS}
        activeTab={tab}
        onTabChange={(id) => chooseTab(id as StudioTab)}
        tabsLabel="Admin publishing tools"
      />
      {tab === 'resources' ? (
        <StudioResourcesPage onLeaveGuardChange={registerResourceLeaveGuard} />
      ) : null}
      {tab === 'articles' && error ? (
        <p role="alert" className="yt-editor-save-error">
          {error}
        </p>
      ) : null}
      {tab !== 'articles' ? null : !loaded ? (
        <ArticlesLoading />
      ) : error ? (
        <button
          tabIndex={0}
          ref={retryRef}
          type="button"
          className="yt-btn yt-btn-secondary self-start"
          onClick={retryLoad}
        >
          Retry
        </button>
      ) : (
        <StudioArticlesTab
          initialSelectedSlug={slug}
          onLeaveGuardChange={registerArticleLeaveGuard}
          pendingAIDraft={generated}
          onDismissAIDraft={() => setGenerated(null)}
          onOpenAICopilot={(action, context) => setCopilot({ action, context })}
        />
      )}
      <StudioAICopilot
        open={Boolean(copilot)}
        onClose={() => setCopilot(null)}
        initialAction={copilot?.action ?? 'article_copilot'}
        articleContext={copilot?.context ?? null}
        onSendArticleToStudio={(draft) => {
          setGenerated(draft);
          setCopilot(null);
        }}
      />
    </main>
  );
}

export function AdminArticlesPage() {
  useDocumentTitle('Articles admin');
  return (
    <BrowserRouter basename={getAdminUrl()}>
      <AdminGate>
        <AdminArticlesContent />
      </AdminGate>
    </BrowserRouter>
  );
}
