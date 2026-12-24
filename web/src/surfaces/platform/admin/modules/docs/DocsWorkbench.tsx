import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ActivityIcon,
  ArrowRightIcon,
  BookOpenCheckIcon,
  BookOpenTextIcon,
  ChevronRightIcon,
  GitBranchIcon,
  Layers3Icon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { Dialog } from '@admin/shell/overlays';
import { ML_MODULES } from '@admin/modules/ml/mlModules';
import { DOC_PAGES, SYSTEM_COMPONENTS, type DocId } from './docsContent';
import { DeliveryOperations, LearningPractice, PlatformData, SystemMap } from './DocsAppChapters';
import { AiFeatures, MlOperations, MlOverview } from './DocsMlChapters';
import { Sources } from './docsPrimitives';
import { DocsSearchDialog } from './DocsSearchDialog';
import { InterfaceParts } from './InterfaceParts';
import { PadHelperCatalog } from './PadHelperCatalog';
import { SourcePath } from './SourcePath';
import './docs-workbench.css';

function DocBody({ id, jump }: { id: DocId; jump: (id: DocId) => void }): ReactNode {
  switch (id) {
    case 'ml':
      return <MlOverview jump={jump} />;
    case 'models':
      return <PadHelperCatalog />;
    case 'ml-operations':
      return <MlOperations />;
    case 'ai-features':
      return <AiFeatures />;
    case 'system':
      return <SystemMap jump={jump} />;
    case 'learning':
      return <LearningPractice />;
    case 'platform':
      return <PlatformData />;
    case 'delivery':
      return <DeliveryOperations />;
    case 'interface':
      return <InterfaceParts />;
  }
}

export function DocsWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [query, setQuery] = useState('');
  const explicitSection = DOC_PAGES.find((page) => page.id === searchParams.get('section'))?.id;
  const activeId: DocId =
    explicitSection ??
    (ML_MODULES.some((module) => module.id === searchParams.get('model'))
      ? 'models'
      : SYSTEM_COMPONENTS.some((component) => component.id === searchParams.get('component'))
        ? 'system'
        : 'ml');
  const activePage = DOC_PAGES.find((page) => page.id === activeId) ?? DOC_PAGES[0]!;
  const group = activePage.group === 'Machine learning' ? 'ml' : 'app';
  const chapterPages = DOC_PAGES.filter((page) => page.group === activePage.group);
  const groupTabs: readonly AdminTabOption<'ml' | 'app'>[] = [
    { id: 'ml', label: 'Machine learning', icon: SparklesIcon },
    { id: 'app', label: 'Application', icon: Layers3Icon },
  ];
  const chapterTabs: readonly AdminTabOption<DocId>[] = chapterPages.map((page) => ({
    id: page.id,
    label: page.title,
  }));
  const pageIndex = DOC_PAGES.findIndex((page) => page.id === activeId);
  const previousPage = DOC_PAGES[pageIndex - 1];
  const nextPage = DOC_PAGES[pageIndex + 1];

  const jump = (id: DocId) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id === 'ml') next.delete('section');
      else next.set('section', id);
      next.delete('model');
      next.delete('component');
      next.delete('family');
      return next;
    });
  };

  const openSearchResult = (id: DocId, item?: { kind: 'model' | 'component'; id: string }) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id === 'ml') next.delete('section');
      else next.set('section', id);
      next.delete('model');
      next.delete('component');
      next.delete('family');
      if (item?.kind === 'model') next.set('model', item.id);
      if (item?.kind === 'component') next.set('component', item.id);
      return next;
    });
    setSearchOpen(false);
    setQuery('');
  };

  return (
    <div className="admin-workbench-shell bg-bg" data-admin-workbench="docs">
      <ModuleHeader
        icon={BookOpenTextIcon}
        title="Docs"
        subtitle="The implementation handbook"
        accent="#38bdf8"
        actions={
          <>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSearchOpen(true)}
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <SearchIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Search
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSourcesOpen(true)}
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <GitBranchIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Sources
            </button>
            <Link
              to="/admin/ml?tab=models"
              className="docs-header-link inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
            >
              <ActivityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ML Lab
            </Link>
          </>
        }
      />
      <div className="docs-chrome shrink-0 border-b border-edge bg-panel px-3 py-2">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-1.5">
          <AdminTabs
            id="docs-area"
            label="Documentation areas"
            tabs={groupTabs}
            value={group}
            onValueChange={(next) => jump(next === 'ml' ? 'ml' : 'system')}
          />
          <ChevronRightIcon
            className="hidden h-3.5 w-3.5 shrink-0 text-ink3 sm:block"
            aria-hidden="true"
          />
          <AdminTabs
            id="docs-chapter"
            label="Documentation chapters"
            tabs={chapterTabs}
            value={activeId}
            onValueChange={jump}
            className="max-w-full"
          />
        </div>
      </div>
      <div
        role="tabpanel"
        id={'docs-area-panel-' + group}
        aria-labelledby={'docs-area-tab-' + group}
        className="min-h-0 flex-1"
      >
        <div
          role="tabpanel"
          id={'docs-chapter-panel-' + activeId}
          aria-labelledby={'docs-chapter-tab-' + activeId}
          className="h-full min-h-0"
        >
          <main
            key={activeId}
            className="docs-article h-full min-w-0 overflow-y-auto"
            aria-label={activePage.title}
          >
            <div className="mx-auto max-w-5xl px-4 pb-10 pt-5 sm:px-6">
              <header className="docs-hero relative overflow-hidden rounded-xl border border-edge px-5 py-5 sm:px-6 sm:py-6">
                <div className="relative z-10 max-w-2xl">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] docs-accent-text">
                    {activePage.group}
                  </p>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    {activePage.title}
                  </h1>
                  <p className="mt-1.5 max-w-xl text-sm leading-6 text-ink2">
                    {activePage.description}
                  </p>
                </div>
                <div className="docs-hero__mark" aria-hidden="true">
                  <BookOpenTextIcon />
                </div>
              </header>
              <div className="mt-6">
                <DocBody id={activeId} jump={jump} />
              </div>
              <nav
                aria-label="Adjacent documents"
                className="mt-10 flex items-center justify-between gap-3 border-t border-edge pt-4"
              >
                {previousPage ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => jump(previousPage.id)}
                    className="docs-text-link"
                  >
                    <ChevronRightIcon className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
                    {previousPage.title}
                  </button>
                ) : (
                  <span />
                )}
                {nextPage ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => jump(nextPage.id)}
                    className="docs-text-link"
                  >
                    {nextPage.title}
                    <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </nav>
            </div>
          </main>
        </div>
      </div>
      <DocsSearchDialog
        open={searchOpen}
        query={query}
        onQueryChange={setQuery}
        onClose={() => setSearchOpen(false)}
        onSelect={openSearchResult}
      />
      <Dialog
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        icon={BookOpenCheckIcon}
        title={activePage.title + ' sources'}
        description="Canonical guides and owning code for this chapter."
        accent="#38bdf8"
        width="max-w-2xl"
      >
        <Sources page={activePage} />
        <div className="mt-4">
          <SourcePath path="docs/README.md" />
        </div>
      </Dialog>
    </div>
  );
}
