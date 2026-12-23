import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  BrainCircuitIcon,
  CombineIcon,
  FlameIcon,
  GraduationCapIcon,
  Layers3Icon,
  MapIcon,
  MessageSquareTextIcon,
  PuzzleIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { problemContentIdForItem } from '@/content/catalog';
import {
  getContentBodyCacheEpoch,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { useCatalog } from '@/content/catalogLive';
import { briefFor, type ProblemBrief } from '@/content/problemBriefs';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import type { Item } from '@/content/types';
import { pagePath, pathnameRest, pushAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { useAppUrlSync } from '../useExperimentSubroute';
import { useSrsCards } from '@/store/persistence/srs';
import { useMasteryPort } from '@/store/study';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { useWorkspaceNavigation } from '@/store/workspace/useWorkspace';
import {
  ARRAY_MEMORY_PROBLEM_IDS,
  ARRAY_MEMORY_PROBLEMS,
  isArrayMemoryProblemId,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import {
  MEMORIZE_ARRAY_CANVAS_IDS,
  setMemorizeArrayLocation,
  type MemorizeArrayCanvasId,
  useMemorizeArrayState,
} from '@/store/learn/memorizeArrayState';
import type { MemorizeArraySolution } from './memorizeArraySolution';
import { MemorizeArrayCanvases } from './MemorizeArrayCanvases';
import './MemorizeArrayPage.css';

const CANVAS_META = {
  atlas: { label: 'Atlas', short: 'Atlas', Icon: MapIcon },
  flashcards: { label: 'Flashcards', short: 'Cards', Icon: Layers3Icon },
  story: { label: 'Array City', short: 'Story', Icon: BrainCircuitIcon },
  forge: { label: 'Story Forge', short: 'Forge', Icon: FlameIcon },
  mnemonics: { label: 'Mnemonics', short: 'Hooks', Icon: MessageSquareTextIcon },
  contrasts: { label: 'Contrasts', short: 'Compare', Icon: CombineIcon },
  rebuild: { label: 'Rebuild', short: 'Rebuild', Icon: PuzzleIcon },
  'teach-back': { label: 'Teach-back', short: 'Teach', Icon: GraduationCapIcon },
  review: { label: 'Review', short: 'Review', Icon: RefreshCwIcon },
} satisfies Record<MemorizeArrayCanvasId, { label: string; short: string; Icon: typeof MapIcon }>;

type MemoryProblem = {
  memory: ArrayMemoryProblem;
  item: Item | undefined;
  brief: ProblemBrief | undefined;
};

function routeState(): { canvas: MemorizeArrayCanvasId; invalid: boolean } | null {
  if (typeof location === 'undefined') return { canvas: 'atlas', invalid: false };
  const parts = pathnameRest(location.pathname).split('/').filter(Boolean);
  // The URL listeners fire before this page unmounts, so another route's
  // sub-path must not read as an invalid canvas and be replaced with ours.
  if (parts[1] !== 'memorize-array') return null;
  const candidate = parts[2];
  if (!candidate) return { canvas: 'atlas', invalid: false };
  const valid = (MEMORIZE_ARRAY_CANVAS_IDS as readonly string[]).includes(candidate);
  return {
    canvas: valid ? (candidate as MemorizeArrayCanvasId) : 'atlas',
    invalid: !valid || parts.length > 3,
  };
}

function canvasPath(canvas: MemorizeArrayCanvasId): string {
  const root = `${pagePath('experiments')}/memorize-array`;
  return canvas === 'atlas' ? root : `${root}/${canvas}`;
}

function orderedForReview(
  ids: readonly ArrayMemoryProblemId[],
  cards: ReturnType<typeof useSrsCards>,
): ArrayMemoryProblemId[] {
  const now = Date.now();
  return [...ids].sort((a, b) => {
    const aCard = cards[a];
    const bCard = cards[b];
    const aKey = !aCard ? 0 : aCard.due <= now ? -1 : aCard.due;
    const bKey = !bCard ? 0 : bCard.due <= now ? -1 : bCard.due;
    return aKey - bKey || ARRAY_MEMORY_PROBLEM_IDS.indexOf(a) - ARRAY_MEMORY_PROBLEM_IDS.indexOf(b);
  });
}

export type MemorizeArrayPageProps = {
  onBack: () => void;
};

export function MemorizeArrayPage({ onBack }: MemorizeArrayPageProps) {
  const { catalog } = useCatalog();
  const memoryState = useMemorizeArrayState();
  const srs = { cards: useSrsCards() };
  const mastery = useMasteryPort();
  const [language] = useProgrammingLanguage();
  const { enterWorkspace } = useWorkspaceNavigation();
  const [canvas, setCanvas] = useState<MemorizeArrayCanvasId>(
    () => routeState()?.canvas ?? 'atlas',
  );
  const [problemId, setProblemId] = useState<ArrayMemoryProblemId>(() =>
    memoryState.lastProblem !== null && isArrayMemoryProblemId(memoryState.lastProblem)
      ? memoryState.lastProblem
      : ARRAY_MEMORY_PROBLEM_IDS[0]!,
  );
  const [sessionIds, setSessionIds] = useState<ArrayMemoryProblemId[] | null>(null);
  const [solution, setSolution] = useState<MemorizeArraySolution | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [solutionAttempt, setSolutionAttempt] = useState(0);

  const baseProblems = useMemo(
    () => ARRAY_MEMORY_PROBLEMS.map((memory) => ({ memory, item: catalog.getItem(memory.id) })),
    [catalog],
  );
  // briefFor reads only public-brief shards already in memory; re-derive once they land.
  // Kept apart from baseProblems so a late shard does not reload the open solution.
  const briefShardsLoaded = usePublicProblemBriefReady('all');
  const problems = useMemo<MemoryProblem[]>(() => {
    void briefShardsLoaded;
    return baseProblems.map((problem) => ({
      ...problem,
      brief: problem.item ? briefFor(problem.item) : undefined,
    }));
  }, [baseProblems, briefShardsLoaded]);

  const active = problems.find(({ memory }) => memory.id === problemId) ?? problems[0]!;
  const solutionTarget =
    baseProblems.find(({ memory }) => memory.id === problemId) ?? baseProblems[0]!;
  const frozenIds = sessionIds ?? orderedForReview(ARRAY_MEMORY_PROBLEM_IDS, srs.cards);
  const activeSessionIndex = frozenIds.indexOf(problemId);
  const nextProblemId =
    canvas === 'flashcards' && activeSessionIndex >= 0
      ? frozenIds[activeSessionIndex + 1]
      : ARRAY_MEMORY_PROBLEM_IDS[ARRAY_MEMORY_PROBLEM_IDS.indexOf(problemId) + 1];

  useAppUrlSync(() => {
    const next = routeState();
    if (!next) return;
    setCanvas(next.canvas);
    if (next.invalid) replaceAppUrl(canvasPath('atlas'));
  });

  useEffect(() => {
    setMemorizeArrayLocation(canvas, problemId);
  }, [canvas, problemId]);

  useEffect(() => {
    if (canvas === 'flashcards' && !sessionIds) {
      setSessionIds(orderedForReview(ARRAY_MEMORY_PROBLEM_IDS, srs.cards));
    }
  }, [canvas, sessionIds, srs.cards]);

  const needsSolution = canvas === 'flashcards' || canvas === 'rebuild';
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  useEffect(() => {
    if (!needsSolution || !solutionTarget) {
      setSolution(null);
      setSolutionLoading(false);
      return;
    }
    let cancelled = false;
    const runnerProblemId = solutionTarget.item?.id ?? solutionTarget.memory.id;
    const pluginId = solutionTarget.item
      ? problemContentIdForItem(solutionTarget.item)
      : solutionTarget.memory.id;
    setSolutionLoading(true);
    setSolution(null);
    void import('./memorizeArraySolution')
      .then(
        ({
          loadMemorizeArraySolution,
          prefetchMemorizeArraySolution,
          retryMemorizeArraySolution,
        }) => {
          const loader =
            solutionAttempt > 0
              ? retryMemorizeArraySolution(runnerProblemId, pluginId, language)
              : loadMemorizeArraySolution(runnerProblemId, pluginId, language);
          return loader.then((next) => {
            if (cancelled) return;
            setSolution(next);
            setSolutionLoading(false);
            const nextItem = nextProblemId ? catalog.getItem(nextProblemId) : undefined;
            prefetchMemorizeArraySolution(
              nextItem?.id ?? nextProblemId,
              nextItem ? problemContentIdForItem(nextItem) : nextProblemId,
              language,
            );
          });
        },
      )
      .catch(() => {
        if (!cancelled) setSolutionLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    cacheEpoch,
    catalog,
    language,
    needsSolution,
    nextProblemId,
    solutionAttempt,
    solutionTarget,
  ]);

  const navigateCanvas = useCallback(
    (next: MemorizeArrayCanvasId) => {
      if (next === canvas) return;
      if (next === 'flashcards') {
        setSessionIds(orderedForReview(ARRAY_MEMORY_PROBLEM_IDS, srs.cards));
      }
      pushAppUrl(canvasPath(next));
      setCanvas(next);
    },
    [canvas, srs.cards],
  );

  const selectProblem = useCallback((next: ArrayMemoryProblemId) => {
    setProblemId(next);
    setSolutionAttempt(0);
  }, []);

  const startReview = useCallback(
    (ids?: readonly ArrayMemoryProblemId[]) => {
      const nextIds = orderedForReview(ids ?? ARRAY_MEMORY_PROBLEM_IDS, srs.cards);
      setSessionIds(nextIds);
      if (nextIds[0]) selectProblem(nextIds[0]);
      if (canvas !== 'flashcards') pushAppUrl(canvasPath('flashcards'));
      setCanvas('flashcards');
    },
    [canvas, selectProblem, srs.cards],
  );

  return (
    <section className="memorize-array" data-testid="memorize-array-page">
      <header className="memorize-array__header">
        <div className="memorize-array__identity">
          <button tabIndex={0} type="button" className="memorize-array__back" onClick={onBack}>
            Experiments
          </button>
          <span aria-hidden="true">/</span>
          <div>
            <p>Active recall laboratory</p>
            <h1>Memorize Array</h1>
          </div>
          <span className="memorize-array__count">29 landmarks · 8 districts</span>
        </div>

        <nav className="memorize-array__canvas-tabs" aria-label="Memorize Array canvases">
          {MEMORIZE_ARRAY_CANVAS_IDS.map((id) => {
            const { label, short, Icon } = CANVAS_META[id];
            return (
              <button
                tabIndex={0}
                key={id}
                type="button"
                aria-current={canvas === id ? 'page' : undefined}
                data-active={canvas === id || undefined}
                onClick={() => navigateCanvas(id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span className="memorize-array__tab-full">{label}</span>
                <span className="memorize-array__tab-short">{short}</span>
              </button>
            );
          })}
        </nav>

        <label className="memorize-array__canvas-picker">
          <span>Canvas</span>
          <select
            value={canvas}
            onChange={(event) => navigateCanvas(event.target.value as MemorizeArrayCanvasId)}
          >
            {MEMORIZE_ARRAY_CANVAS_IDS.map((id) => (
              <option key={id} value={id}>
                {CANVAS_META[id].label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="memorize-array__stage">
        <MemorizeArrayCanvases
          canvas={canvas}
          problems={problems}
          activeProblemId={problemId}
          sessionIds={sessionIds ?? frozenIds}
          state={memoryState}
          srsCards={srs.cards}
          proficiencyFor={mastery.proficiencyFor}
          bandFor={mastery.bandFor}
          solution={solution}
          solutionLoading={solutionLoading}
          language={language}
          onSelectProblem={selectProblem}
          onOpenCanvas={navigateCanvas}
          onStartReview={startReview}
          onOpenStudio={() => active && enterWorkspace(active.memory.id)}
          onRetrySolution={() => setSolutionAttempt((value) => value + 1)}
        />
      </div>
    </section>
  );
}
