import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftIcon,
  BookOpenCheckIcon,
  DatabaseIcon,
  Grid3X3Icon,
  SparklesIcon,
} from 'lucide-react';
import { paddedIndex } from '../hub/PersonalMemoryCard';
import { getItemsForCategory } from '@/content/browse';
import { useCatalog } from '@/content/catalogLive';
import { pagePath, pathnameRest, pushAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  ARRAY_MEMORY_PROBLEM_IDS,
  ARRAY_MEMORY_PROBLEMS,
  isArrayMemoryProblemId,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { countLabel } from '@/lib/utils/plural';
import { MemoryHubCanvas } from '../memorize-array/MemoryHubCanvas';
import { useMemorizeArrayState } from '@/store/learn/memorizeArrayState';
import { AlgorithmMemoryHubCanvas } from './AlgorithmMemoryHubCanvas';
import {
  ALGORITHM_MEMORY_FAMILIES,
  algorithmMemoryFamilyFor,
  isAlgorithmMemoryFamilyId,
} from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import type { AlgorithmMemoryFamilyId } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import '../memorize-dp/MemorizeDpPage.css';
import './MemoryHubPage.css';

type MemoryHubPageProps = {
  onBack: () => void;
  onRecallProblem: (id: ArrayMemoryProblemId) => void;
  onOpenDp?: () => void;
  onOpenProblem?: (itemId: string) => void;
};

type MemoryHubFamilyId = 'arrays' | AlgorithmMemoryFamilyId;

function readMemoryHubFamily(): MemoryHubFamilyId {
  if (typeof location === 'undefined') return 'arrays';
  const [, child, familyId] = pathnameRest(location.pathname).split('/');
  if (child !== 'memory-hub' || !familyId || familyId === 'arrays') return 'arrays';
  return isAlgorithmMemoryFamilyId(familyId) ? familyId : 'arrays';
}

export function MemoryHubPage({
  onBack,
  onRecallProblem,
  onOpenDp,
  onOpenProblem = () => undefined,
}: MemoryHubPageProps) {
  const state = useMemorizeArrayState();
  const { catalog } = useCatalog();
  const [activeFamilyId, setActiveFamilyId] = useState<MemoryHubFamilyId>(readMemoryHubFamily);
  const activeProblemId =
    state.lastProblem !== null && isArrayMemoryProblemId(state.lastProblem)
      ? state.lastProblem
      : ARRAY_MEMORY_PROBLEM_IDS[0]!;
  const activeFamily = algorithmMemoryFamilyFor(activeFamilyId);
  const activeAlgorithmItems = useMemo(
    () => (activeFamily ? getItemsForCategory(activeFamily.id, catalog) : []),
    [activeFamily, catalog],
  );
  const familyCounts = useMemo(
    () =>
      new Map(
        ALGORITHM_MEMORY_FAMILIES.map((family) => [
          family.id,
          getItemsForCategory(family.id, catalog).length,
        ]),
      ),
    [catalog],
  );
  const pageTitle = activeFamily ? `Memorize ${activeFamily.shortTitle}` : 'Memory Hub';
  const pageDescription = activeFamily
    ? activeFamily.summary
    : 'Every array pattern, compressed to its recognition cue, invariant, three moves, and one visual anchor.';
  const ritual = activeFamily
    ? activeFamily.ritual
    : {
        rhythm: 'Cue → invariant → moves → anchor',
        steps: [
          'Name the pattern in one glance.',
          'Protect the rule that stays true.',
          'Rebuild the three moves from memory.',
          'Keep one visual cue for next time.',
        ] as const,
      };

  useEffect(() => {
    const sync = () => setActiveFamilyId(readMemoryHubFamily());
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const openFamily = (familyId: MemoryHubFamilyId) => {
    const root = `${pagePath('experiments')}/memory-hub`;
    const pathname = familyId === 'arrays' ? root : `${root}/${familyId}`;
    const search = typeof location === 'undefined' ? '' : location.search;
    pushAppUrl(`${pathname}${search}`);
    setActiveFamilyId(familyId);
  };

  const openDp = () => {
    if (onOpenDp) {
      onOpenDp();
      return;
    }
    pushAppUrl(`${pagePath('experiments')}/memorize-dp`);
  };

  return (
    <div className="memorize-dp-page memory-hub-page" data-testid="memory-hub-page">
      <header className="memorize-dp-page__masthead">
        <button tabIndex={0} className="memorize-dp-page__back" type="button" onClick={onBack}>
          <ArrowLeftIcon size={16} /> All experiments
        </button>
        <div className="memorize-dp-page__title-row">
          <div>
            <p>Experiments / memory worlds</p>
            <h1>{pageTitle}</h1>
            <span>{pageDescription}</span>
          </div>
          <div className="memorize-dp-page__signal">
            <SparklesIcon size={17} aria-hidden="true" />
            <span>
              {activeFamily
                ? `${activeAlgorithmItems.length} canonical ${cardWord(activeAlgorithmItems.length)} · ${countLabel(activeFamily.districts.length, 'district')}`
                : `${ARRAY_MEMORY_PROBLEMS.length} essential cards · ${state.hubNotes.length} of your own`}
            </span>
          </div>
        </div>
      </header>

      <nav className="memory-hub-family-index" aria-label="Choose a memory hub">
        <button
          tabIndex={0}
          type="button"
          data-active={!activeFamily || undefined}
          data-accent="blue"
          onClick={() => openFamily('arrays')}
        >
          <Grid3X3Icon size={17} aria-hidden="true" />
          <span>Arrays</span>
          <small>29 cards</small>
        </button>
        <button tabIndex={0} type="button" data-accent="violet" onClick={openDp}>
          <DatabaseIcon size={17} aria-hidden="true" />
          <span>Dynamic Programming</span>
          <small>16 cards</small>
        </button>
        {ALGORITHM_MEMORY_FAMILIES.map((family) => {
          const active = activeFamily?.id === family.id;
          const cardCount = familyCounts.get(family.id) ?? 0;
          return (
            <button
              tabIndex={0}
              key={family.id}
              type="button"
              data-active={active || undefined}
              data-accent={family.theme.accent}
              onClick={() => openFamily(family.id)}
            >
              <span>{family.shortTitle}</span>
              <small>
                {cardCount} {cardWord(cardCount)}
              </small>
            </button>
          );
        })}
      </nav>

      <section className="dp-primer" aria-label={`${pageTitle} recall sequence`}>
        <div className="dp-primer__intro">
          <BookOpenCheckIcon size={20} aria-hidden="true" />
          <div>
            <span>One rhythm for every card</span>
            <strong>{ritual.rhythm}</strong>
          </div>
        </div>
        <ol>
          {ritual.steps.map((step, index) => (
            <li key={step}>
              <b>{paddedIndex(index + 1)}</b>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {activeFamily ? (
        <AlgorithmMemoryHubCanvas
          key={activeFamily.id}
          family={activeFamily}
          onOpenProblem={onOpenProblem}
        />
      ) : (
        <MemoryHubCanvas
          problems={ARRAY_MEMORY_PROBLEMS}
          activeProblemId={activeProblemId}
          state={state}
          onRecallProblem={onRecallProblem}
        />
      )}
    </div>
  );
}

function cardWord(count: number): string {
  return count === 1 ? 'card' : 'cards';
}
