import { lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookMarkedIcon,
  BoxesIcon,
  FolderTreeIcon,
  HelpCircleIcon,
  LibraryBigIcon,
  ListOrderedIcon,
  Loader2Icon,
  NetworkIcon,
  RefreshCwIcon,
  SparklesIcon,
} from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { pullAdminContentCatalogSummary } from '@linearbits/shared/api/contentApi';
import { consoleChrome } from '@admin/shell/console';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import {
  ACCESS_PAGE_TAB,
  ACCESS_TABS,
  BASE_PAGE_TABS,
  MEMORY_TABS,
  PLANS_INFO,
  COURSES_INFO,
  QUALITY_TABS,
  type AccessTab,
  type ContentPageTab,
  type MemoryTab,
  type QualityTab,
} from './contentWorkbenchTabs';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { Popover } from '@admin/shell/overlays';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { useAdminPermission, useAdminRole } from '@admin/shell/useAdminPermission';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useFreeSetModel } from './freeSet/useFreeSetModel';
import { invalidateAdminCatalogPull } from './contentSelection';
import {
  AuthoringTips,
  DeferredPanel,
  TabbedWorkspace,
  WorkspacePanel,
} from './ContentWorkbenchChrome';

const ContentModule = lazy(() =>
  import('./ContentModule').then((module) => ({ default: module.ContentModule })),
);
const FreeSetPanel = lazy(() =>
  import('./freeSet/FreeSetPanel').then((module) => ({ default: module.FreeSetPanel })),
);
const FreeSetRulesGrid = lazy(() =>
  import('./freeSet/FreeSetRulesGrid').then((module) => ({ default: module.FreeSetRulesGrid })),
);
const FreeSetPickerPanel = lazy(() =>
  import('./freeSet/FreeSetPickerPanel').then((module) => ({
    default: module.FreeSetPickerPanel,
  })),
);
// Billing Catalog owns the same owner-only panel as its Content access channel.
const ContentAccessPanel = lazy(() =>
  import('../billing/ContentAccessPanel').then((module) => ({
    default: module.ContentAccessPanel,
  })),
);
const CoursesPanel = lazy(() =>
  import('./courses/CoursesPanel').then((module) => ({ default: module.CoursesPanel })),
);
const TaxonomyPanel = lazy(() =>
  import('./structure/TaxonomyPanel').then((module) => ({ default: module.TaxonomyPanel })),
);
const PatternsPanel = lazy(() =>
  import('./structure/PatternsPanel').then((module) => ({ default: module.PatternsPanel })),
);
const LibraryOrderPanel = lazy(() =>
  import('./structure/LibraryOrderPanel').then((module) => ({
    default: module.LibraryOrderPanel,
  })),
);
const TechSkillsPanel = lazy(() =>
  import('./structure/TechSkillsPanel').then((module) => ({ default: module.TechSkillsPanel })),
);
const CourseHealthPanel = lazy(() =>
  import('./quality/CourseHealthPanel').then((module) => ({ default: module.CourseHealthPanel })),
);
const EducatorCoachingPanel = lazy(() =>
  import('./quality/EducatorCoachingPanel').then((module) => ({
    default: module.EducatorCoachingPanel,
  })),
);
const PrereqAuditPanel = lazy(() =>
  import('./quality/PrereqAuditPanel').then((module) => ({ default: module.PrereqAuditPanel })),
);
const MemoryScenesPanel = lazy(() =>
  import('./memory/MemoryScenesPanel').then((module) => ({ default: module.MemoryScenesPanel })),
);
const MemoryRoomsPanel = lazy(() =>
  import('./memory/MemoryRoomsPanel').then((module) => ({ default: module.MemoryRoomsPanel })),
);
const MemoryLanguageReview = lazy(() =>
  import('@memory-platform/MemoryLanguageReview2026_10_24').then((module) => ({
    default: module.MemoryLanguageReview2026_10_24,
  })),
);
const ArticlesAdminPanel = lazy(() =>
  import('./articles/ArticlesAdminPanel').then((module) => ({
    default: module.ArticlesAdminPanel,
  })),
);
const PlanTemplatesPanel = lazy(() =>
  import('./plans/PlanTemplatesPanel').then((module) => ({ default: module.PlanTemplatesPanel })),
);

export function ContentWorkbench() {
  const runtime = useAppRuntime();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statsLabel, setStatsLabel] = useState('Loading catalog…');
  const [memoryTab, setMemoryTab] = useState<MemoryTab>('scenes');
  const [qualityTab, setQualityTab] = useState<QualityTab>('health');
  const [accessTab, setAccessTab] = useState<AccessTab>('rules');
  const [visitedPanels, setVisitedPanels] = useState<Set<string>>(
    () => new Set(['memory:scenes', 'quality:health', 'access:rules']),
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const guideButtonRef = useRef<HTMLButtonElement>(null);
  const statsReq = useLatestRequest();
  // Free access is a read-only view of the fixed v1 policy. This mirrors the
  // GET's server gate — Content Studio view, or site config — so nobody is
  // offered a tab whose only possible result is a 403. Changing the policy stays
  // a site-config write, which the server refuses for v1 regardless.
  const canViewContent = useAdminPermission('content', 'list');
  const canViewPaywalls = useAdminPermission('billing', 'list');
  const canManageSiteConfig = useAdminPermission('config', 'edit');
  const canViewFreeAccess = canViewContent || canManageSiteConfig;
  const canEditContent = useAdminPermission('content', 'edit');
  const requestedPageTab = searchParams.get('section');
  const pageTab: ContentPageTab =
    requestedPageTab === 'courses' ||
    requestedPageTab === 'structure' ||
    requestedPageTab === 'memory' ||
    requestedPageTab === 'quality' ||
    requestedPageTab === 'plans' ||
    (requestedPageTab === 'access' && canViewFreeAccess)
      ? requestedPageTab
      : 'catalog';
  const [visitedPages, setVisitedPages] = useState<Set<ContentPageTab>>(() => new Set([pageTab]));
  const pageTabs = useMemo<readonly AdminTabOption<ContentPageTab>[]>(
    () => [...BASE_PAGE_TABS, ...(canViewFreeAccess ? [ACCESS_PAGE_TAB] : [])],
    [canViewFreeAccess],
  );
  const accessTabs = useMemo(
    () => ACCESS_TABS.filter((tab) => canViewPaywalls || tab.id !== 'paywalls'),
    [canViewPaywalls],
  );
  const qualityTabs = useMemo(
    () => QUALITY_TABS.filter((tab) => canEditContent || tab.id === 'health'),
    [canEditContent],
  );
  // The articles database and the language review are served to the owner and
  // admins only (`IsAdminTier`), so for a support or editor grant both tabs
  // could only ever load a 403.
  const adminRole = useAdminRole();
  const adminTier = adminRole === 'owner' || adminRole === 'admin';
  const memoryTabs = useMemo(
    () =>
      MEMORY_TABS.filter((tab) => adminTier || (tab.id !== 'articles' && tab.id !== 'language')),
    [adminTier],
  );
  const freeSet = useFreeSetModel();

  useEffect(() => {
    setVisitedPages((current) => new Set(current).add(pageTab));
  }, [pageTab]);

  // Tabs stay mounted (hidden) once visited, so a record opened on one would
  // outlive the switch; the sidebar belongs to the tab on screen.
  const detailHost = useAdminDetail();
  const detailHostRef = useRef(detailHost);
  detailHostRef.current = detailHost;
  useEffect(() => {
    detailHostRef.current?.close();
  }, [pageTab]);

  useEffect(() => {
    if (!canEditContent && qualityTab !== 'health') setQualityTab('health');
  }, [canEditContent, qualityTab]);

  useEffect(() => {
    if (!canViewPaywalls && accessTab === 'paywalls') setAccessTab('rules');
  }, [canViewPaywalls, accessTab]);

  useEffect(() => {
    if (!memoryTabs.some((tab) => tab.id === memoryTab)) setMemoryTab('scenes');
  }, [memoryTabs, memoryTab]);

  // Every save and Refresh re-reads the counts; an older read that lands after a
  // newer one would otherwise put the pre-write numbers back in the header.
  const refreshStats = useCallback(() => {
    const reqId = statsReq.begin();
    void pullAdminContentCatalogSummary()
      .then((summary) => {
        if (!statsReq.isLatest(reqId)) return;
        setStatsLabel(
          summary
            ? `${summary.problems} problem items · ${summary.courses} courses (incl. archived)`
            : 'Catalog unavailable',
        );
      })
      .catch(() => {
        if (statsReq.isLatest(reqId)) setStatsLabel('Catalog unavailable');
      });
  }, [statsReq]);

  useEffect(() => {
    refreshStats();
    const onRefresh = () => refreshStats();
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    return () => window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
  }, [refreshStats]);

  const selectPage = (value: ContentPageTab) => {
    setVisitedPages((current) => new Set(current).add(value));
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === 'catalog') next.delete('section');
        else next.set('section', value);
        return next;
      },
      { replace: true },
    );
  };

  const visitPanel = (key: string) => {
    setVisitedPanels((current) => new Set(current).add(key));
  };

  const deferred = (node: ReactNode) => <DeferredPanel>{node}</DeferredPanel>;

  const statsLoading = statsLabel.includes('…');

  const pagePanel = (tab: ContentPageTab) => ({
    id: `content-page-panel-${tab}`,
    role: 'tabpanel' as const,
    'aria-labelledby': `content-page-tab-${tab}`,
    hidden: pageTab !== tab,
    style: pageTab !== tab ? { display: 'none' } : undefined,
  });

  return (
    <div className="admin-workbench-shell admin-content-page bg-bg" data-admin-layout="panels">
      <ModuleHeader
        icon={FolderTreeIcon}
        title="Content Studio"
        accent="#34d399"
        meta={
          <span className={consoleChrome.badge} role={statsLoading ? 'status' : undefined}>
            {statsLoading ? <Loader2Icon className="me-1 inline h-2.5 w-2.5 animate-spin" /> : null}
            {statsLabel}
          </span>
        }
        tabs={
          <AdminTabs
            id="content-page"
            label="Content Studio sections"
            tabs={pageTabs}
            value={pageTab}
            onValueChange={selectPage}
          />
        }
        actions={
          <>
            <button
              tabIndex={0}
              ref={guideButtonRef}
              type="button"
              className={btnCls}
              aria-haspopup="dialog"
              aria-expanded={guideOpen}
              onClick={() => setGuideOpen((open) => !open)}
            >
              <HelpCircleIcon className="h-3.5 w-3.5" /> Authoring guide
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => {
                setStatsLabel('Refreshing catalog…');
                invalidateAdminCatalogPull(runtime);
                window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));
              }}
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', statsLoading && 'animate-spin')} />{' '}
              Refresh
            </button>
          </>
        }
      />

      <Popover
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        anchorRef={guideButtonRef}
        label="Content authoring guide"
        className="w-[min(24rem,calc(100vw-1rem))] p-3"
      >
        <div data-popover-autofocus tabIndex={-1}>
          <AuthoringTips />
        </div>
      </Popover>

      <div className="admin-workbench-shell__body">
        <PageContainer size="large" className="flex h-full min-h-0 flex-col p-3 sm:px-3">
          <div className="flex min-h-0 flex-1 flex-col">
            {/* One panel: guided creation lives on the editor's overview, so an
                open record gets the whole width beside the tree. */}
            <section {...pagePanel('catalog')} className="flex min-h-0 flex-1 flex-col">
              {visitedPages.has('catalog') ? (
                <WorkspacePanel
                  id="content-catalog-editor"
                  title={canEditContent ? 'Catalog & editor' : 'Catalog'}
                  info={{
                    summary: canEditContent
                      ? 'Search the course tree, select a record and edit it in place; the editor saves only the record it shows.'
                      : 'Search the course tree and inspect any course, topic, item, linked problem or revision history.',
                    points: [
                      'Expand a course to reach its topics and items; drafts and archived rows are marked.',
                      'A problem item opens its linked problem: solutions, quiz, checkpoints and animations.',
                      'With nothing selected, the editor shows catalog counts and, for creators, guided creation and bulk import. Overview returns there.',
                    ],
                    note: 'Writes refresh every open Content Studio view through the catalog refresh event.',
                  }}
                  icon={FolderTreeIcon}
                  className="min-h-0 flex-1"
                  bodyClassName="overflow-hidden p-0"
                >
                  {deferred(
                    <div className="h-full min-h-0 overflow-hidden">
                      <ContentModule />
                    </div>,
                  )}
                </WorkspacePanel>
              ) : null}
            </section>

            <section {...pagePanel('courses')} className="min-h-0 flex-1 overflow-y-auto">
              {visitedPages.has('courses') ? (
                <WorkspacePanel
                  id="content-courses"
                  title="Courses"
                  info={COURSES_INFO}
                  icon={LibraryBigIcon}
                  className="min-h-[24rem]"
                >
                  {deferred(<CoursesPanel onEditCourse={() => selectPage('catalog')} />)}
                </WorkspacePanel>
              ) : null}
            </section>

            <section
              {...pagePanel('structure')}
              className="grid min-h-0 flex-1 content-start items-stretch gap-3 overflow-y-auto lg:grid-cols-2"
            >
              {visitedPages.has('structure') ? (
                <>
                  <WorkspacePanel
                    id="content-taxonomy"
                    title="Taxonomy"
                    info={{
                      summary:
                        'The Browse tracks and the categories under them. A category stores its content mode, completion rule and course-id sources.',
                      points: [
                        'Select a track or category to edit it beside the list.',
                        'Create, reorder by sort order, or delete tracks and categories.',
                      ],
                      note: 'A successful browse API response is authoritative; the bundled taxonomy is only a fallback when the API is down.',
                    }}
                    icon={NetworkIcon}
                    className="min-h-[36rem]"
                  >
                    {deferred(<TaxonomyPanel />)}
                  </WorkspacePanel>
                  <WorkspacePanel
                    id="content-patterns"
                    title="Patterns"
                    info={{
                      summary:
                        'Reusable pattern cards keyed by tag id. A problem with a matching tag shows the card in its Pattern / Cheat panels.',
                      points: [
                        'Edit the idea, when to use it, complexity, tips, pitfalls and tradeoffs.',
                        'Archive to hide a card from learners; delete removes it for good.',
                      ],
                      note: 'A deleted card stays hidden after the enrichment seed runs again.',
                    }}
                    icon={SparklesIcon}
                    className="min-h-[36rem]"
                  >
                    {deferred(<PatternsPanel />)}
                  </WorkspacePanel>
                  <WorkspacePanel
                    id="content-library-order"
                    title="Library order"
                    info={{
                      summary:
                        'The problems the Library’s Recommended sort lists first, in this order; each one’s problem family follows it.',
                      points: [
                        'Pin up to 100 problems, reorder them, or reset to the default three.',
                        'Preview the Library’s opening rows on the right before saving.',
                      ],
                      note: 'Saved as the version-checked site-config field libraryPins, so saving needs Site Config edit. Families are curated in code.',
                    }}
                    icon={ListOrderedIcon}
                    className="min-h-[24rem] lg:col-span-2"
                  >
                    {deferred(<LibraryOrderPanel />)}
                  </WorkspacePanel>
                  <WorkspacePanel
                    id="content-tech-skills"
                    title="Tech skills"
                    info={{
                      summary:
                        'The knowledge base behind /learn/tech and the resume and interview lookups, grouped into categories.',
                      points: [
                        'Select a category or skill to edit it beside the list.',
                        'Create, edit and delete skills and categories.',
                      ],
                      note: 'A fresh database serves the bundled catalog; the first save copies it into the database, which is authoritative from then on.',
                    }}
                    icon={BoxesIcon}
                    className="min-h-[36rem] lg:col-span-2"
                  >
                    {deferred(<TechSkillsPanel />)}
                  </WorkspacePanel>
                </>
              ) : null}
            </section>

            <section {...pagePanel('memory')} className="min-h-0 flex-1">
              {visitedPages.has('memory') ? (
                <TabbedWorkspace
                  id="content-memory"
                  title="Memory environments"
                  label="Memory content"
                  tabs={memoryTabs}
                  value={memoryTab}
                  onValueChange={(value) => {
                    visitPanel(`memory:${value}`);
                    setMemoryTab(value);
                  }}
                  visited={(tab) => visitedPanels.has(`memory:${tab}`)}
                  render={(tab) =>
                    deferred(
                      tab === 'scenes' ? (
                        <MemoryScenesPanel />
                      ) : tab === 'rooms' ? (
                        <MemoryRoomsPanel />
                      ) : tab === 'articles' ? (
                        <ArticlesAdminPanel />
                      ) : (
                        <MemoryLanguageReview />
                      ),
                    )
                  }
                />
              ) : null}
            </section>

            <section {...pagePanel('quality')} className="min-h-0 flex-1">
              {visitedPages.has('quality') ? (
                <TabbedWorkspace
                  id="content-quality"
                  title="Learning quality"
                  label="Content quality"
                  tabs={qualityTabs}
                  value={qualityTab}
                  onValueChange={(value) => {
                    visitPanel(`quality:${value}`);
                    setQualityTab(value);
                  }}
                  visited={(tab) => visitedPanels.has(`quality:${tab}`)}
                  render={(tab) =>
                    tab === 'health'
                      ? deferred(<CourseHealthPanel />)
                      : tab === 'coaching'
                        ? deferred(<EducatorCoachingPanel />)
                        : deferred(
                            <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto">
                              <PrereqAuditPanel />
                            </div>,
                          )
                  }
                />
              ) : null}
            </section>

            {canViewFreeAccess ? (
              <section {...pagePanel('access')} className="min-h-0 flex-1">
                {visitedPages.has('access') ? (
                  <TabbedWorkspace
                    id="content-access"
                    title="Free access policy"
                    label="Free access policy"
                    tabs={accessTabs}
                    value={accessTab}
                    onValueChange={(value) => {
                      visitPanel(`access:${value}`);
                      setAccessTab(value);
                    }}
                    visited={(tab) => visitedPanels.has(`access:${tab}`)}
                    render={(tab) =>
                      deferred(
                        tab === 'paywalls' ? (
                          <ContentAccessPanel />
                        ) : tab === 'rules' ? (
                          <FreeSetRulesGrid model={freeSet} />
                        ) : tab === 'set' ? (
                          <FreeSetPanel model={freeSet} />
                        ) : (
                          <FreeSetPickerPanel model={freeSet} />
                        ),
                      )
                    }
                  />
                ) : null}
              </section>
            ) : null}

            <section {...pagePanel('plans')} className="min-h-0 flex-1">
              {visitedPages.has('plans') ? (
                <WorkspacePanel
                  id="content-plan-templates"
                  title="Plan templates"
                  info={PLANS_INFO}
                  icon={BookMarkedIcon}
                  className="h-full min-h-0"
                >
                  {deferred(<PlanTemplatesPanel />)}
                </WorkspacePanel>
              ) : null}
            </section>
          </div>
        </PageContainer>
      </div>
    </div>
  );
}
