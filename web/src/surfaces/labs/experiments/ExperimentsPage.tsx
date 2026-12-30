import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import '@xyflow/react/dist/style.css';
import '@/styles/course-canvas.css';
import { pagePath, pathnameRest, pushAppUrl } from '@/lib/navigation/appRoute';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { useAppUrlSync } from './useExperimentSubroute';
import { useWorkspaceNavigation } from '@/store/workspace';
import { ExperimentHubPage } from './hub/ExperimentHubPage';
import { ExperimentProjectSidebar, type ExperimentProjectId } from './ExperimentProjectSidebar';
import { isDataStructureMemoryHubId } from '@/content/dataStructureMemoryHubSpecs';
import { LABS } from '@/surfaces/learning/learn/map/labsCourse';
import './ExperimentsPage.css';

const TokenizerLabPage = lazy(() =>
  import('./tokenizers/TokenizerLabPage').then((module) => ({
    default: module.TokenizerLabPage,
  })),
);
const AlgorithmMotionPage = lazy(() =>
  import('./algorithms/AlgorithmMotionPage').then((module) => ({
    default: module.AlgorithmMotionPage,
  })),
);
const SqlSandboxPage = lazy(() =>
  import('./sql-sandbox/SqlSandboxPage').then((module) => ({
    default: module.SqlSandboxPage,
  })),
);
const DesignProblemsPage = lazy(() =>
  import('./design/DesignProblemsPage').then((module) => ({ default: module.DesignProblemsPage })),
);
const TopologyAnatomyPage = lazy(() =>
  import('./topology/TopologyAnatomyPage').then((module) => ({
    default: module.TopologyAnatomyPage,
  })),
);
const TopologicalSortPage = lazy(() =>
  import('./topological-sort/TopologicalSortPage').then((module) => ({
    default: module.TopologicalSortPage,
  })),
);
const MemorizeArrayPage = lazy(() =>
  import('./memorize-array/MemorizeArrayPage').then((module) => ({
    default: module.MemorizeArrayPage,
  })),
);
const MemorizeDpPage = lazy(() =>
  import('./memorize-dp/MemorizeDpPage').then((module) => ({ default: module.MemorizeDpPage })),
);
const DpMindMapPage = lazy(() =>
  import('./dp-mind-map/DpMindMapPage').then((module) => ({ default: module.DpMindMapPage })),
);
const ChessPuzzlePage = lazy(() =>
  import('./chess-puzzle/ChessPuzzlePage').then((module) => ({ default: module.ChessPuzzlePage })),
);
const MemoryHubPage = lazy(() =>
  import('./memory-hub/MemoryHubPage').then((module) => ({ default: module.MemoryHubPage })),
);
const DataStructureMemoryHubPage = lazy(() =>
  import('./data-structure-memory/DataStructureMemoryHubPage').then((module) => ({
    default: module.DataStructureMemoryHubPage,
  })),
);
const PatternPreviewsPage = lazy(() =>
  import('./pattern-previews/PatternPreviewsPage').then((module) => ({
    default: module.PatternPreviewsPage,
  })),
);

function isExperimentLabId(value: string | undefined): value is ExperimentProjectId {
  return value !== undefined && LABS.some(({ id }) => id === value);
}

function readExperimentSection(): ExperimentProjectId {
  if (typeof location === 'undefined') return 'hub';
  const [, child] = pathnameRest(location.pathname).split('/');
  return isExperimentLabId(child) ? child : 'hub';
}

export function ExperimentsPage() {
  useDocumentTitle('Experiments Lab');
  const { goHome, openProblem } = useWorkspaceNavigation();
  const [section, setSection] = useState<ExperimentProjectId>(readExperimentSection);
  // Sidebar highlight paints before the lazy lab remount; `section` stays the
  // body source of truth until the transition commits.
  const [pendingSection, setPendingSection] = useState<ExperimentProjectId | null>(null);
  const sidebarSection = pendingSection ?? section;

  useEffect(() => {
    setPendingSection(null);
  }, [section]);

  useAppUrlSync(() => setSection(readExperimentSection()));

  const navigate = useCallback(
    (next: ExperimentProjectId) => {
      if (next === section && pendingSection == null) return;
      if (next === pendingSection) return;
      // Sidebar highlight + URL on the click turn. A post-login hydrate used
      // to starve the `startTransition` that used to wrap this push.
      setPendingSection(next);
      const root = pagePath('experiments');
      const pathname = next === 'hub' ? root : `${root}/${next}`;
      const search = typeof location === 'undefined' ? '' : location.search;
      pushAppUrl(`${pathname}${search}`);
      setSection(next);
    },
    [pendingSection, section],
  );

  const openArrayRecall = useCallback((id: string) => {
    setPendingSection('memorize-array');
    void import('@/store/learn/memorizeArrayState')
      .then(({ setMemorizeArrayLocation }) => {
        setMemorizeArrayLocation('flashcards', id);
        const search = typeof location === 'undefined' ? '' : location.search;
        pushAppUrl(`${pagePath('experiments')}/memorize-array/flashcards${search}`);
        setSection('memorize-array');
      })
      // A chunk that never loads (offline, stale deploy) otherwise leaves the
      // sidebar highlighting a lab the body never navigated to, for the rest
      // of the session, with an unhandled rejection as the only trace.
      .catch((err) => {
        setPendingSection(null);
        reportCrash(err, { where: 'experiments-open-array-recall' });
      });
  }, []);

  let page;
  if (section === 'tokenizers') page = <TokenizerLabPage onBack={() => navigate('hub')} />;
  else if (section === 'algorithms') page = <AlgorithmMotionPage onBack={() => navigate('hub')} />;
  else if (section === 'sql-sandbox') page = <SqlSandboxPage onBack={() => navigate('hub')} />;
  else if (section === 'design') page = <DesignProblemsPage onBack={() => navigate('hub')} />;
  else if (section === 'topology') page = <TopologyAnatomyPage onBack={() => navigate('hub')} />;
  else if (section === 'topological-sort')
    page = <TopologicalSortPage onBack={() => navigate('hub')} />;
  else if (section === 'memorize-array')
    page = <MemorizeArrayPage onBack={() => navigate('hub')} />;
  else if (section === 'memory-hub')
    page = (
      <MemoryHubPage
        onBack={() => navigate('hub')}
        onRecallProblem={openArrayRecall}
        onOpenDp={() => navigate('memorize-dp')}
        onOpenProblem={openProblem}
      />
    );
  else if (isDataStructureMemoryHubId(section))
    page = (
      <DataStructureMemoryHubPage
        key={section}
        hubId={section}
        onBack={() => navigate('hub')}
        onOpenProblem={openProblem}
      />
    );
  else if (section === 'memorize-dp') page = <MemorizeDpPage onBack={() => navigate('hub')} />;
  else if (section === 'dp-mind-map') page = <DpMindMapPage onBack={() => navigate('hub')} />;
  else if (section === 'chess-puzzle') page = <ChessPuzzlePage onBack={() => navigate('hub')} />;
  else if (section === 'pattern-previews')
    page = <PatternPreviewsPage onBack={() => navigate('hub')} />;
  else page = <ExperimentHubPage onBack={goHome} onOpenLab={navigate} />;

  return (
    <div className="experiments-page-shell">
      <ExperimentProjectSidebar activeId={sidebarSection} onNavigate={navigate} />
      <section
        className="experiments-page-shell__content"
        aria-labelledby="experiment-project-title"
      >
        <h1 id="experiment-project-title" className="sr-only">
          Experiment Project
        </h1>
        <Suspense
          fallback={
            <div className="grid h-full place-items-center p-8 text-sm text-ink3" role="status">
              Loading experiment…
            </div>
          }
        >
          {page}
        </Suspense>
      </section>
    </div>
  );
}
