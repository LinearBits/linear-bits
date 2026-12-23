import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { countLabel } from '@/lib/utils/plural';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
} from 'lucide-react';
import { paddedIndex } from '../hub/PersonalMemoryCard';
import {
  dataStructureMemoryHubSpec,
  type DataStructureMemoryHubId,
} from '@/content/dataStructureMemoryHubSpecs';
import { useCatalog } from '@/content/catalogLive';
import { preloadAllPublicProblemBriefs } from '@/content/loadProblemBrief';
import { useMasteryPort } from '@/store/study';
import type { BuiltDataStructureMemoryHub } from '@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub';
import {
  addDataStructureMemoryHubNote,
  MAX_NOTES,
  markDataStructureMemoryHubCardSeen,
  rateDataStructureMemoryHubCard,
  removeDataStructureMemoryHubNote,
  setDataStructureMemoryHubGuidedMode,
  setDataStructureMemoryHubLastCard,
  updateDataStructureMemoryHubNote,
  useDataStructureMemoryHubState,
  type DataStructureMemoryHubNote,
  type DataStructureMemoryRecallLevel,
} from './dataStructureMemoryHubState';
import { MemoryGuideRail, type MemoryGuideStepId } from './MemoryGuideRail';
import { DataStructureCabinGalleryButton } from '@/surfaces/learning/learn/memory-scenes/DataStructureCabinGallery';
import { resolveDataStructureMemorySceneModel } from '@/surfaces/learning/learn/memory-scenes/dataStructureMemoryVisualRegistry';
import {
  DataStructureNoteComposer,
  DataStructureStoryCard,
  PersonalMemoryCard,
  ProblemMemoryCard,
  noteCard,
  problemCard,
  type MemoryDeckCard,
} from './DataStructureMemoryCards';
import '../memorize-dp/MemorizeDpPage.css';
import './DataStructureMemoryHubPage.css';

type DataStructureMemoryHubPageProps = {
  hubId: DataStructureMemoryHubId;
  onBack: () => void;
  onOpenProblem: (itemId: string) => void;
};

type SwipeOrigin = {
  pointerId: number;
  x: number;
  y: number;
};

const EMPTY_FAMILY_STATS = { total: 0, seen: 0, solid: 0 } as const;

export function DataStructureMemoryHubPage({
  hubId,
  onBack,
  onOpenProblem,
}: DataStructureMemoryHubPageProps) {
  const runtime = useAppRuntime();
  const { catalog } = useCatalog();
  const spec = dataStructureMemoryHubSpec(hubId);
  const structureName = spec.title.replace(/ Memory Hub$/, '');
  const isDesignHub = spec.courseId === 'design';
  const hubDepsQuery = useQuery(
    {
      queryKey: ['data-structure-memory-hub-deps'],
      staleTime: Infinity,
      queryFn: async () => {
        try {
          const [mod, { problemMemoryCardFor }] = await Promise.all([
            import('@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub'),
            import('@/content/problemMemoryCards'),
            // Every card reads its brief; briefFor sees only shards already in memory.
            preloadAllPublicProblemBriefs().catch(() => {}),
          ]);
          return {
            buildDataStructureMemoryHub: mod.buildDataStructureMemoryHub,
            problemMemoryCardFor,
          };
        } catch (err) {
          // A chunk that never loads (offline, stale deploy) leaves the empty deck;
          // without this the only trace was an unhandled rejection.
          reportCrash(err, { where: 'data-structure-memory-hub-load' });
          throw err;
        }
      },
    },
    runtime.queryClient,
  );
  const hubReady = Boolean(hubDepsQuery.data);
  const hub = useMemo<BuiltDataStructureMemoryHub>(
    () =>
      hubDepsQuery.data
        ? hubDepsQuery.data.buildDataStructureMemoryHub(
            spec,
            catalog,
            hubDepsQuery.data.problemMemoryCardFor,
          )
        : { spec, families: spec.families, cards: [] },
    [catalog, hubDepsQuery.data, spec],
  );
  // State, not a ref: the commit that lands the hub still renders the pre-restore
  // index, and the "last card" / "seen" effects below must wait for the
  // restored one, or they record (permanently, for seen) a card never shown.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    setRestored(false);
  }, [catalog, spec]);
  const state = useDataStructureMemoryHubState(hubId);
  const mastery = useMasteryPort();
  const [activeIndex, setActiveIndex] = useState(() => {
    const initialDeck = [...hub.cards.map(problemCard), ...state.notes.map(noteCard)];
    return Math.max(
      0,
      initialDeck.findIndex(({ id }) => id === state.lastCardId),
    );
  });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [guideStep, setGuideStep] = useState<MemoryGuideStepId>('cue');
  const swipeStart = useRef<SwipeOrigin | null>(null);

  const deck = useMemo<MemoryDeckCard[]>(
    () => [...hub.cards.map(problemCard), ...state.notes.map(noteCard)],
    [hub.cards, state.notes],
  );
  useEffect(() => {
    if (!hubReady) {
      setActiveIndex((current) => Math.min(current, Math.max(0, deck.length - 1)));
      return;
    }
    if (!restored) {
      setRestored(true);
      const next = state.lastCardId ? deck.findIndex(({ id }) => id === state.lastCardId) : -1;
      setActiveIndex((current) =>
        next >= 0 ? next : Math.min(current, Math.max(0, deck.length - 1)),
      );
      return;
    }
    setActiveIndex((current) => Math.min(current, Math.max(0, deck.length - 1)));
  }, [deck, hubReady, restored, state.lastCardId]);
  const families = useMemo(
    () =>
      hub.families.filter((family) => hub.cards.some((problem) => problem.familyId === family.id)),
    [hub.cards, hub.families],
  );
  // Once per state change, not per render: the note composer below re-renders on every keystroke.
  const familyStats = useMemo(() => {
    const seen = new Set(state.seenCardIds);
    const totals = new Map<string, { total: number; seen: number; solid: number }>();
    for (const family of families) totals.set(family.id, { total: 0, seen: 0, solid: 0 });
    for (const problem of hub.cards) {
      const row = totals.get(problem.familyId);
      if (!row) continue;
      row.total += 1;
      if (seen.has(problem.id)) row.seen += 1;
      if (state.recallByCardId[problem.id]?.level === 'solid') row.solid += 1;
    }
    return totals;
  }, [families, hub.cards, state.recallByCardId, state.seenCardIds]);
  const activeCard = deck[activeIndex] ?? deck[0];
  const hubProblemIds = useMemo(() => new Set(hub.cards.map(({ id }) => id)), [hub.cards]);
  const memorySummary = useMemo(() => {
    const seen = state.seenCardIds.filter((id) => hubProblemIds.has(id)).length;
    const marks = Object.entries(state.recallByCardId).filter(([id]) => hubProblemIds.has(id));
    const solid = marks.filter(([, mark]) => mark.level === 'solid').length;
    const needsWork = marks.filter(([, mark]) => mark.level === 'needs-work').length;
    const masteryValues = hub.cards.map(({ id }) => ({
      proficiency: mastery.proficiencyFor(id),
      band: mastery.bandFor(id),
    }));
    const masteryPercent = Math.round(
      (masteryValues.reduce((sum, { proficiency }) => sum + proficiency, 0) /
        Math.max(1, masteryValues.length)) *
        100,
    );
    const mastered = masteryValues.filter(({ band }) => band === 'Mastered').length;
    return { seen, solid, needsWork, masteryPercent, mastered };
  }, [hub.cards, hubProblemIds, mastery, state.recallByCardId, state.seenCardIds]);

  useEffect(() => {
    if (!hubReady || !restored || !activeCard) return;
    setDataStructureMemoryHubLastCard(runtime, hubId, activeCard.id);
  }, [activeCard, hubId, hubReady, restored, runtime]);

  useEffect(() => {
    setGuideStep('cue');
    if (restored && activeCard?.kind === 'problem') {
      markDataStructureMemoryHubCardSeen(runtime, hubId, activeCard.problem.id);
    }
  }, [activeCard, hubId, restored, runtime]);

  const move = useCallback(
    (offset: number) => {
      setActiveIndex((current) => (current + offset + deck.length) % deck.length);
    },
    [deck.length],
  );

  const jumpToFamily = useCallback(
    (familyId: string) => {
      const index = deck.findIndex(
        (card) => card.kind === 'problem' && card.problem.familyId === familyId,
      );
      if (index >= 0) setActiveIndex(index);
    },
    [deck],
  );

  const handlePointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.isPrimary === false) return;
    if (
      event.target instanceof Element &&
      event.target.closest('button, a, input, textarea, select')
    ) {
      return;
    }
    swipeStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, []);

  const handlePointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const start = swipeStart.current;
      swipeStart.current = null;
      if (!start || start.pointerId !== event.pointerId) return;
      const distanceX = event.clientX - start.x;
      const distanceY = event.clientY - start.y;
      if (Math.abs(distanceX) >= 48 && Math.abs(distanceX) > Math.abs(distanceY) * 1.2) {
        move(distanceX < 0 ? 1 : -1);
      }
    },
    [move],
  );

  const handleDeckKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        move(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        move(-1);
      }
    },
    [move],
  );

  const addNote = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (editingNoteId) {
        // The store ignores a blank title or body; saying "updated" and leaving
        // edit mode then threw the edit away while claiming it was saved.
        if (!title.trim() || !body.trim()) return;
        updateDataStructureMemoryHubNote(runtime, hubId, editingNoteId, { title, body });
        setEditingNoteId(null);
        setTitle('');
        setBody('');
        setSaveMessage('Personal memory card updated.');
        return;
      }
      const context = activeCard?.kind === 'problem' ? activeCard.problem : undefined;
      const next = addDataStructureMemoryHubNote(runtime, hubId, {
        title,
        body,
        ...(context ? { problemId: context.id, familyId: context.familyId } : {}),
      });
      if (next.notes.length === state.notes.length) {
        if (state.notes.length >= MAX_NOTES) {
          setSaveMessage(
            `Deck is full — remove a personal card to add another (${MAX_NOTES} max).`,
          );
        }
        return;
      }
      setActiveIndex(hub.cards.length + next.notes.length - 1);
      setTitle('');
      setBody('');
      setSaveMessage(`Your ${structureName} memory card is now at the end of the deck.`);
    },
    [
      activeCard,
      body,
      editingNoteId,
      hub.cards.length,
      hubId,
      runtime,
      state.notes.length,
      structureName,
      title,
    ],
  );

  const beginEditNote = useCallback((note: DataStructureMemoryHubNote) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setBody(note.body);
    setSaveMessage('Editing this personal memory card.');
  }, []);

  const cancelEditNote = useCallback(() => {
    setEditingNoteId(null);
    setTitle('');
    setBody('');
    setSaveMessage('Edit canceled.');
  }, []);

  const removeNote = useCallback(
    (noteId: string) => {
      const next = removeDataStructureMemoryHubNote(runtime, hubId, noteId);
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setTitle('');
        setBody('');
      }
      setActiveIndex((current) =>
        Math.min(current, Math.max(0, hub.cards.length + next.notes.length - 1)),
      );
      setSaveMessage('Personal memory card removed.');
    },
    [editingNoteId, hub.cards.length, hubId, runtime],
  );

  const rateCard = useCallback(
    (level: DataStructureMemoryRecallLevel) => {
      if (activeCard?.kind !== 'problem') return;
      rateDataStructureMemoryHubCard(runtime, hubId, activeCard.problem.id, level);
    },
    [activeCard, hubId, runtime],
  );

  // A stable model lets the memo()'d scene skip note-composer keystrokes. Above
  // the early return so the hook order never changes.
  const activeSceneProblem = activeCard?.kind === 'problem' ? activeCard.problem : undefined;
  const activeSceneModel = useMemo(
    () =>
      activeSceneProblem ? resolveDataStructureMemorySceneModel(activeSceneProblem) : undefined,
    [activeSceneProblem],
  );

  if (!activeCard) {
    return (
      <div
        className="memorize-dp-page data-structure-memory-page"
        data-memory-hub-id={hubId}
        data-testid="data-structure-memory-hub-page"
      >
        <header className="memorize-dp-page__masthead">
          <button tabIndex={0} className="memorize-dp-page__back" type="button" onClick={onBack}>
            <ArrowLeftIcon size={16} /> All experiments
          </button>
          <div className="memorize-dp-page__title-row">
            <div>
              <p>Experiments / {isDesignHub ? 'design' : 'structure'} memory canvas</p>
              <h1>{spec.title}</h1>
              <span>{spec.description}</span>
            </div>
          </div>
        </header>
      </div>
    );
  }

  const activeFamilyId =
    activeCard.kind === 'problem' ? activeCard.problem.familyId : activeCard.note.familyId;
  const activeFamily =
    families.find(({ id }) => id === activeFamilyId) ??
    (activeCard.kind === 'problem' ? families[0] : undefined);
  const activeProblem = activeCard.kind === 'problem' ? activeCard.problem : undefined;
  const activeProficiency = activeProblem ? mastery.proficiencyFor(activeProblem.id) : 0;
  const activeMasteryBand = activeProblem ? mastery.bandFor(activeProblem.id) : 'New';
  const activeRecallMark = activeProblem ? state.recallByCardId[activeProblem.id] : undefined;

  return (
    <div
      className="memorize-dp-page data-structure-memory-page"
      data-memory-hub-id={hubId}
      data-guided-mode={state.guidedMode ? 'true' : 'false'}
      data-testid="data-structure-memory-hub-page"
    >
      <header className="memorize-dp-page__masthead">
        <button tabIndex={0} className="memorize-dp-page__back" type="button" onClick={onBack}>
          <ArrowLeftIcon size={16} /> All experiments
        </button>
        <div className="memorize-dp-page__title-row">
          <div>
            <p>Experiments / {isDesignHub ? 'design' : 'structure'} memory canvas</p>
            <h1>{spec.title}</h1>
            <span>{spec.description}</span>
          </div>
          <div className="data-memory-cabin-actions">
            <DataStructureCabinGalleryButton courseId={spec.courseId} />
            <div
              className="memorize-dp-page__signal data-memory-signal"
              role="group"
              aria-label="Memory progress indicators"
            >
              <SparklesIcon size={17} aria-hidden="true" />
              <span>{countLabel(hub.cards.length, 'card')}</span>
              <i aria-hidden="true">·</i>
              <span>{memorySummary.seen} seen</span>
              <i aria-hidden="true">·</i>
              <span>{memorySummary.solid} solid</span>
              <i aria-hidden="true">·</i>
              <span>{memorySummary.masteryPercent}% Learn</span>
              <span
                className="data-memory-signal__meter"
                role="progressbar"
                aria-label={`Solid recall: ${memorySummary.solid}/${hub.cards.length}`}
                aria-valuemin={0}
                aria-valuemax={hub.cards.length}
                aria-valuenow={memorySummary.solid}
              />
            </div>
          </div>
        </div>
      </header>

      <MemoryGuideRail
        className="dp-primer data-memory-primer"
        enabled={state.guidedMode}
        step={guideStep}
        accent={activeFamily ? `var(--dp-${activeFamily.accent})` : 'var(--dp-blue)'}
        onEnabledChange={(enabled) => setDataStructureMemoryHubGuidedMode(runtime, hubId, enabled)}
        onStepChange={setGuideStep}
      />

      <nav className="dp-family-nav" aria-label={`${spec.shortTitle} memory districts`}>
        {families.map((family, index) => {
          const active = activeFamily?.id === family.id;
          const stats = familyStats.get(family.id) ?? EMPTY_FAMILY_STATS;
          return (
            <button
              tabIndex={0}
              key={family.id}
              type="button"
              data-active={active || undefined}
              data-accent={family.accent}
              aria-pressed={active}
              aria-label={`${paddedIndex(index + 1)} ${family.shortTitle}, ${stats.solid} of ${stats.total} solid, ${stats.seen} seen`}
              onClick={() => jumpToFamily(family.id)}
            >
              <b>{paddedIndex(index + 1)}</b>
              <span>{family.shortTitle}</span>
            </button>
          );
        })}
      </nav>

      <section
        className="dp-memory-deck"
        aria-label={`${spec.shortTitle} memory hub deck`}
        aria-roledescription="swipeable card deck"
        tabIndex={0}
        onKeyDown={handleDeckKeyDown}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
      >
        <div className="dp-memory-deck__chrome">
          <span>
            {activeCard.kind === 'problem'
              ? isDesignHub
                ? 'Design memory'
                : 'Structure memory'
              : 'Your memory'}
          </span>
          <strong aria-live="polite">
            Card {activeIndex + 1} of {deck.length}
          </strong>
        </div>

        {activeCard.kind === 'problem' && activeFamily && activeSceneModel ? (
          <ProblemMemoryCard
            card={activeCard}
            family={activeFamily}
            familyPosition={families.findIndex(({ id }) => id === activeFamily.id) + 1}
            sceneKind={spec.courseId}
            sceneModel={activeSceneModel}
            guideEnabled={state.guidedMode}
            guideStep={guideStep}
            masteryBand={activeMasteryBand}
            proficiency={activeProficiency}
            recallMark={activeRecallMark}
            position={activeIndex + 1}
            total={deck.length}
            onRate={rateCard}
            onOpenProblem={onOpenProblem}
          />
        ) : activeCard.kind === 'note' ? (
          <PersonalMemoryCard
            card={activeCard}
            contextTitle={hub.cards.find(({ id }) => id === activeCard.note.problemId)?.title}
            familyTitle={families.find(({ id }) => id === activeCard.note.familyId)?.title}
            position={activeIndex + 1}
            total={deck.length}
            onEdit={beginEditNote}
            onRemove={removeNote}
          />
        ) : null}

        <div className="dp-memory-deck__controls">
          <button
            tabIndex={0}
            type="button"
            aria-label={`Previous ${spec.shortTitle} memory card`}
            onClick={() => move(-1)}
          >
            <ChevronLeftIcon size={19} />
          </button>
          <div
            className="dp-memory-deck__progress"
            role="progressbar"
            aria-label={`${spec.shortTitle} deck position: card ${activeIndex + 1} of ${deck.length}`}
            aria-valuemin={1}
            aria-valuemax={deck.length}
            aria-valuenow={activeIndex + 1}
          >
            <span style={{ width: `${((activeIndex + 1) / deck.length) * 100}%` }} />
          </div>
          <button
            tabIndex={0}
            type="button"
            aria-label={`Next ${spec.shortTitle} memory card`}
            onClick={() => move(1)}
          >
            <ChevronRightIcon size={19} />
          </button>
        </div>
        <p className="dp-memory-deck__gesture">
          <ArrowLeftIcon size={14} /> Swipe, tap, or use arrow keys <ArrowRightIcon size={14} />
        </p>
      </section>

      {activeProblem && activeFamily && activeSceneModel ? (
        <DataStructureStoryCard
          problem={activeProblem}
          family={activeFamily}
          sceneKind={spec.courseId}
          sceneModel={activeSceneModel}
        />
      ) : null}

      <DataStructureNoteComposer
        structureName={structureName}
        editingNoteId={editingNoteId}
        activeProblemTitle={activeProblem?.title}
        title={title}
        body={body}
        saveMessage={saveMessage}
        onTitleChange={setTitle}
        onBodyChange={setBody}
        onSubmit={addNote}
        onCancelEdit={cancelEditNote}
      />
    </div>
  );
}
