import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon, LayersIcon, PuzzleIcon } from 'lucide-react';
import { getBrowseItemsForCategory, trackForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { browseTopicId, categoryIdFromBrowseTopic, getCategoryById } from '@/content/taxonomy';
import type { Topic } from '@/content/types';
import { useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { type MobileDeck as MobileDeckModel } from './deckModel';
import { useSpacedRepetitionDeck } from './useSpacedRepetitionDeck';
import { clearMobileSession, loadMobileSession, saveMobileSession } from '../mobileSession';
import { SwipeFrame } from './SwipeFrame';
import { recordMobileConceptQuizAnswer } from './mobileQuizEvidence';
import { useSchedulerPort } from '@/store/study';
import { newQuizRunSeed } from '@/lib/quiz';
import { CompleteScreen } from './CompleteScreen';
import { ImageQuizCardView } from './ImageQuizCardView';
import { MemorizeCardView } from './MemorizeCardView';
import { ReadCardView } from './ReadCardView';
import { ReassembleCardView } from './ReassembleCardView';
import { SwipeHint } from '@/components/shared';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
  useIsPracticeBlocked,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { isDataStructureImageQuizItemId } from './dsImageQuiz';

const FALLBACK_WITHHELD_ACCESS: CatalogItemAccessState = {
  state: 'locked',
  reason: 'plan',
};

function MobilePracticeLockedCard({ access }: { access: CatalogItemAccessState }) {
  return (
    <PracticeAccessContext.Provider value={access}>
      <LockedDrillStage
        drill="This practice card"
        shape="card"
        className="mobile-card-shell flex"
        noticeClassName="w-full max-w-md"
        testId="mobile-practice-locked"
      />
    </PracticeAccessContext.Provider>
  );
}

function initialIndices(
  topicId: string,
  blocks: MobileDeckModel['blocks'],
  startItemId?: string,
  resumePIdx?: number,
  resumeCIdx?: number,
  persist = true,
) {
  const clampP = (p: number) => Math.min(Math.max(0, p), Math.max(0, blocks.length - 1));
  const clampC = (pIdx: number, c: number) => {
    const max = blocks[pIdx]?.cards.length ?? 1;
    return Math.min(Math.max(0, c), Math.max(0, max - 1));
  };
  if (resumePIdx != null && resumeCIdx != null) {
    const pIdx = clampP(resumePIdx);
    return { pIdx, cIdx: clampC(pIdx, resumeCIdx) };
  }
  if (startItemId) {
    const session = persist ? loadMobileSession() : null;
    const resuming = session?.topicId === topicId && session.itemId === startItemId;
    // Items appear twice in the stage walk (learn block + assembly rebuild),
    // so a bare findIndex would always resume into the learn phase. The deck is
    // re-sorted on every load, so the saved index alone is not enough either:
    // find the item in the phase the learner left it in.
    const wantAssembly = resuming && session.phase === 'assembly';
    const isSaved = (b: (typeof blocks)[number] | undefined) =>
      !!b && b.item.id === startItemId && (b.phase === 'assembly') === wantAssembly;
    if (resuming) {
      const savedPIdx = clampP(session.pIdx);
      const pIdx = isSaved(blocks[savedPIdx]) ? savedPIdx : blocks.findIndex(isSaved);
      if (pIdx >= 0) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    }
    const i = blocks.findIndex((b) => b.item.id === startItemId);
    const pIdx = i >= 0 ? i : 0;
    if (resuming) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    return { pIdx, cIdx: 0 };
  }
  const session = persist ? loadMobileSession() : null;
  if (session?.topicId === topicId) {
    // The deck is re-sorted by review due date on every load, so the saved
    // position can hold a different problem now (the one just studied moves
    // back). Resume on the saved problem and phase; the card index only
    // applies when that is where we land.
    const savedPIdx = clampP(session.pIdx);
    if (!session.itemId) return { pIdx: savedPIdx, cIdx: clampC(savedPIdx, session.cIdx) };
    const wantAssembly = session.phase === 'assembly';
    const isSaved = (b: (typeof blocks)[number] | undefined) =>
      !!b && b.item.id === session.itemId && (b.phase === 'assembly') === wantAssembly;
    const pIdx = isSaved(blocks[savedPIdx]) ? savedPIdx : blocks.findIndex(isSaved);
    if (pIdx >= 0) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    return { pIdx: savedPIdx, cIdx: 0 };
  }
  return { pIdx: 0, cIdx: 0 };
}

function DeckNavigation({
  onExit,
  onHome,
}: {
  onExit: () => void;
  onHome?: (() => void) | undefined;
}) {
  return (
    <nav aria-label="Swipe navigation" className="flex shrink-0 items-center gap-0.5">
      <button
        tabIndex={0}
        type="button"
        onClick={onExit}
        className="mobile-header__control"
        aria-label="Back to topics"
      >
        <ChevronLeftIcon className="size-5" aria-hidden />
      </button>
      {onHome ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onHome}
          className="mobile-header__control"
          aria-label="Mobile home"
        >
          <HomeIcon className="size-5" aria-hidden />
        </button>
      ) : null}
    </nav>
  );
}

export function MobileDeck({
  topic,
  startItemId,
  initialPIdx,
  initialCIdx,
  onExit,
  onHome,
  onGoTopic,
  headerRight,
}: {
  topic: Topic;
  startItemId?: string;
  initialPIdx?: number;
  initialCIdx?: number;
  onExit: () => void;
  /** Jump straight back to the mobile browse home from anywhere in the deck. */
  onHome?: () => void;
  onGoTopic: (topicId: string) => void;
  headerRight?: ReactNode;
}) {
  const { enterWorkspace } = useWorkspaceNavigation();
  // Deck position, progress and reviews are kept in this browser for guests and
  // Free accounts; only the learning event goes to the account's record.
  const { canMark: recordsToAccount, canSave: canSaveProgress } = usePersonalizationAccess();
  const scheduler = useSchedulerPort();
  const {
    deck,
    loading: deckLoading,
    withheldCount,
    withheldReason,
  } = useSpacedRepetitionDeck(topic);
  const blocks = deck.blocks;
  // Learning blocks first, then the final assembly phase — one flat stage walk.
  const stages = useMemo(() => [...deck.blocks, ...deck.assembly], [deck.blocks, deck.assembly]);
  const deckReady = !deckLoading && deck.topic === topic;

  const start = useMemo(
    () => initialIndices(topic.id, stages, startItemId, initialPIdx, initialCIdx, canSaveProgress),
    [topic.id, stages, startItemId, initialPIdx, initialCIdx, canSaveProgress],
  );

  const [pIdx, setPIdx] = useState(start.pIdx);
  const [cIdx, setCIdx] = useState(start.cIdx);
  // `start` is {0,0} on the first (empty) async render, so seed the real resume /
  // deep-link position once the deck resolves — before paint to avoid a flash.
  const seededTopicRef = useRef<string | null>(null);
  // The stages the current position indexes into.
  const seededStagesRef = useRef(stages);
  useLayoutEffect(() => {
    if (!deckReady) return;
    if (seededTopicRef.current === topic.id) return;
    seededTopicRef.current = topic.id;
    seededStagesRef.current = stages;
    setPIdx(start.pIdx);
    setCIdx(start.cIdx);
  }, [deckReady, stages, start, topic.id]);
  // The deck is rebuilt once when a failed plan read recovers, which re-sorts
  // it: keep the learner on the stage they were on, not on its old index.
  useLayoutEffect(() => {
    const previous = seededStagesRef.current;
    if (previous === stages || !deckReady || seededTopicRef.current !== topic.id) return;
    seededStagesRef.current = stages;
    const current = previous[pIdx];
    if (!current) return;
    const next = stages.findIndex(
      (stage) => stage.item.id === current.item.id && stage.phase === current.phase,
    );
    if (next < 0 || next === pIdx) return;
    setPIdx(next);
    setCIdx((c) => Math.min(c, Math.max(0, (stages[next]?.cards.length ?? 1) - 1)));
  }, [deckReady, pIdx, stages, topic.id]);
  const [dir, setDir] = useState<1 | -1>(1);
  const [quizRunSeed, setQuizRunSeed] = useState(() => newQuizRunSeed());
  const [quizAttempt, setQuizAttempt] = useState(0);
  const [quizNavLocked, setQuizNavLocked] = useState(false);
  // First-run swipe affordance: shown only on the very first card until the
  // user moves once, then persisted as seen so it never reappears.
  const [showSwipeHint, setShowSwipeHint] = useState(
    () => !readStorageJson<boolean>(STORAGE_KEYS.MOBILE_SWIPE_HINT_SEEN, false),
  );
  const done = pIdx >= stages.length;
  const block = done ? null : stages[pIdx];
  // The prepended data-structure image quiz is a synthetic block, not a problem.
  // Counting it inflated both halves of "Problem N of M" for the whole deck, so
  // a 6-problem topic read as 7 and the first real problem was announced as #2.
  const problemBlocks = useMemo(
    () => blocks.filter((entry) => !isDataStructureImageQuizItemId(entry.item.id)),
    [blocks],
  );
  const problemIndex =
    block && !isDataStructureImageQuizItemId(block.item.id) ? problemBlocks.indexOf(block) : -1;
  const card = block?.cards[cIdx];
  const isPracticeBlocked = useIsPracticeBlocked();
  const realPracticeItemIds = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...topic.items.filter((entry) => entry.kind === 'problem').map((entry) => entry.id),
            ...blocks.map((entry) => entry.item.id),
          ].filter((id) => id && !isDataStructureImageQuizItemId(id)),
        ),
      ),
    [blocks, topic.items],
  );
  // Count and reason travel together from the deck build — deriving the
  // reason live from a different id set let the two disagree.
  const withheldAccess = useMemo<CatalogItemAccessState | null>(
    () =>
      withheldCount > 0 && withheldReason ? { state: 'locked', reason: withheldReason } : null,
    [withheldCount, withheldReason],
  );
  const syntheticBlock = block ? isDataStructureImageQuizItemId(block.item.id) : false;
  // With no current block — an empty deck — fall back to a topic item so the
  // empty state can still tell "nothing authored here" from "all of it walled".
  const gateItemId = syntheticBlock || !block ? (realPracticeItemIds[0] ?? '') : block.item.id;
  const practiceAccess = useCatalogItemAccess(gateItemId);
  // The cabin recognition block has no catalog id of its own. It remains live
  // while any real problem in the topic is practiceable, matching the initial
  // deck filter; once all are revoked it closes on the same render.
  const syntheticPracticeAllowed = useMemo(
    () => realPracticeItemIds.some((id) => !isPracticeBlocked(id)),
    [realPracticeItemIds, isPracticeBlocked],
  );
  const currentContentLocked =
    !!block && (syntheticBlock ? !syntheticPracticeAllowed : practiceAccess.state !== 'open');
  const publishedPracticeAccess =
    currentContentLocked && practiceAccess.state === 'open'
      ? FALLBACK_WITHHELD_ACCESS
      : practiceAccess;
  const inAssembly = block?.phase === 'assembly';
  const hintVisible = showSwipeHint && deckReady && !done && pIdx === 0 && cIdx === 0;
  // Persisting "seen" is only honest if the hint actually rendered — entering
  // the deck mid-topic (resume, tapping a later problem) must not burn the
  // one-time affordance sight unseen.
  const hintShownRef = useRef(false);
  useEffect(() => {
    if (hintVisible) hintShownRef.current = true;
  }, [hintVisible]);

  // Fresh shuffle per problem so Q1 order does not repeat across the deck.
  useEffect(() => {
    setQuizRunSeed(newQuizRunSeed());
    setQuizAttempt(0);
  }, [pIdx]);

  // The furthest question reached in the current quiz run — back-navigation to
  // an earlier dot must not strand the learner behind an answered-gate.
  const [furthestQIndex, setFurthestQIndex] = useState(1);
  useEffect(() => {
    setFurthestQIndex(1);
  }, [pIdx, quizRunSeed, quizAttempt]);
  useEffect(() => {
    if (card?.kind === 'image-quiz') {
      setFurthestQIndex((reached) => Math.max(reached, card.qIndex));
    }
  }, [card]);

  // Dismiss + remember the swipe hint the moment the learner moves off card 1.
  useEffect(() => {
    if (showSwipeHint && (pIdx !== 0 || cIdx !== 0)) {
      if (hintShownRef.current && canSaveProgress)
        writeStorageJson(STORAGE_KEYS.MOBILE_SWIPE_HINT_SEEN, true);
      setShowSwipeHint(false);
    }
  }, [showSwipeHint, pIdx, cIdx, canSaveProgress]);

  useEffect(() => {
    // While the deck is still loading, stages is empty and `done` is vacuously
    // true — persisting then would clear (or overwrite) the very session the
    // resume path is about to read.
    if (!deckReady) return;
    if (!canSaveProgress) return;
    if (done) {
      // An empty deck is "done" without ever dealing a card, so it has no
      // completion to record — clearing here would wipe a DIFFERENT topic's
      // resume point just because the viewer glanced at a walled one.
      if (stages.length > 0) clearMobileSession();
      return;
    }
    const stage = stages[pIdx];
    const itemId = stage?.item.id;
    saveMobileSession({
      topicId: topic.id,
      ...(itemId !== undefined ? { itemId } : {}),
      pIdx,
      cIdx,
      ...(stage?.phase === 'assembly' ? { phase: 'assembly' as const } : {}),
    });
  }, [topic.id, pIdx, cIdx, done, stages, deckReady, canSaveProgress]);

  const advance = useCallback(() => {
    const b = stages[pIdx];
    if (!b) return;
    setDir(1);
    if (cIdx < b.cards.length - 1) {
      setCIdx(cIdx + 1);
    } else {
      setCIdx(0);
      setPIdx(pIdx + 1);
    }
  }, [stages, pIdx, cIdx]);

  const back = useCallback(() => {
    setDir(-1);
    if (cIdx > 0) {
      setCIdx(cIdx - 1);
      return;
    }
    if (pIdx > 0) {
      const prev = stages[pIdx - 1];
      if (!prev) return;
      setPIdx(pIdx - 1);
      setCIdx(Math.max(0, prev.cards.length - 1));
    }
  }, [stages, cIdx, pIdx]);

  const goToNextProblem = useCallback(() => {
    if (pIdx >= stages.length - 1) return;
    setDir(1);
    setCIdx(0);
    setPIdx(pIdx + 1);
  }, [stages.length, pIdx]);

  const canNextProblem = !done && pIdx < stages.length - 1;

  const goToCard = useCallback(
    (targetCIdx: number) => {
      if (!block) return;
      const clamped = Math.min(Math.max(0, targetCIdx), block.cards.length - 1);
      if (clamped === cIdx) return;
      setDir(clamped > cIdx ? 1 : -1);
      setCIdx(clamped);
    },
    [block, cIdx],
  );

  const restartQuiz = useCallback(() => {
    const b = stages[pIdx];
    if (!b) return;
    const firstQuiz = b.cards.findIndex((c) => c.kind === 'image-quiz');
    if (firstQuiz < 0) return;
    setDir(1);
    setCIdx(firstQuiz);
    setQuizRunSeed(newQuizRunSeed());
    setQuizAttempt((n) => n + 1);
  }, [stages, pIdx]);

  // One FSRS rating per quiz run (per-choice scheduling was over-grading the
  // same item): 'Again' on the wrong answer that ends the run, 'Good' when the
  // learner finishes the last image-quiz card correctly. A run is one attempt
  // through the cabin image quiz; the ref dedupes any second grade within it (repeat
  // failures, or Back-navigation replays after a grade was already recorded).
  const gradedRunRef = useRef<string | null>(null);
  // Swipe and ArrowRight pass a quiz card without an answer, so reaching the
  // last card proves nothing: Good needs every quiz card of the run correct.
  const correctCardsRef = useRef<{ run: string; cards: Set<number> }>({
    run: '',
    cards: new Set(),
  });
  const onAnswered = useCallback(
    (correct: boolean) => {
      const item = stages[pIdx]?.item;
      const cards = stages[pIdx]?.cards;
      if (!item || !cards) return;
      if (recordsToAccount) recordMobileConceptQuizAnswer(item, correct);
      if (!canSaveProgress) return;
      const runKey = `${pIdx}:${quizRunSeed}:${quizAttempt}`;
      if (gradedRunRef.current === runKey) return;
      if (!correct) {
        gradedRunRef.current = runKey;
        scheduler.scheduleReview(item.id, false);
        return;
      }
      if (correctCardsRef.current.run !== runKey) {
        correctCardsRef.current = { run: runKey, cards: new Set() };
      }
      correctCardsRef.current.cards.add(cIdx);
      const lastQuizIdx = cards.reduce((last, c, i) => (c.kind === 'image-quiz' ? i : last), -1);
      if (cIdx !== lastQuizIdx) return;
      const allCorrect = cards.every(
        (c, i) => c.kind !== 'image-quiz' || correctCardsRef.current.cards.has(i),
      );
      if (!allCorrect) return;
      gradedRunRef.current = runKey;
      scheduler.scheduleReview(item.id, true);
    },
    [stages, cIdx, pIdx, quizAttempt, quizRunSeed, scheduler, canSaveProgress, recordsToAccount],
  );

  const restart = useCallback(() => {
    setDir(1);
    setPIdx(0);
    setCIdx(0);
    setQuizRunSeed(newQuizRunSeed());
    setQuizAttempt(0);
  }, []);

  const handleFinishExit = useCallback(() => {
    if (canSaveProgress) clearMobileSession();
    onExit();
  }, [onExit, canSaveProgress]);

  const openStudio = useCallback(() => {
    if (!block) return;
    if (canSaveProgress)
      saveMobileSession({
        topicId: topic.id,
        itemId: block.item.id,
        pIdx,
        cIdx,
        ...(block.phase === 'assembly' ? { phase: 'assembly' as const } : {}),
      });
    enterWorkspace(block.item.id);
  }, [block, topic.id, pIdx, cIdx, enterWorkspace, canSaveProgress]);

  // Card changes remount the keyed subtree, dropping keyboard focus to <body>.
  // Refocusing the (tabIndex -1) card container keeps tab order anchored where
  // the learner is; programmatic focus does not match :focus-visible, so no
  // ring appears for touch users.
  const cardContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!deckReady) return;
    cardContainerRef.current?.focus({ preventScroll: true });
  }, [deckReady, pIdx, cIdx, done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Alt+Arrow is browser history and Cmd/Ctrl+Arrow is text navigation.
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || quizNavLocked) return;
      const t = e.target;
      if (isEditableTarget(t) || (t instanceof HTMLElement && t.closest('[data-noswipe]'))) {
        return;
      }
      // A dialog portaled out of the card (enlarged snippet, unlock prompt)
      // owns the keys; paging under it remounted the card and dropped it.
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === 'ArrowRight') advance();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, back, onExit, quizNavLocked]);

  // Browse decks use synthetic `browse-<catId>` topic ids that never appear in
  // catalog courses, so the "what's next" stop resolves from the browse
  // taxonomy there; legacy `#topic/{id}` decks keep the course-topic walk.
  // Live snapshot dep: memoizing on the never-changing store proxy would keep
  // a boot-catalog "what's next" after the API catalog lands.
  const liveCatalog = useLiveCatalog();
  const nextStop = useMemo(() => {
    const catId = categoryIdFromBrowseTopic(topic.id);
    if (catId) {
      const ids = trackForCategory(catId)?.categoryIds ?? [];
      const at = ids.indexOf(catId);
      if (at < 0) return undefined;
      for (let i = at + 1; i < ids.length; i++) {
        const nextCatId = ids[i];
        if (!nextCatId) continue;
        // Same practice-lock check the deck builder applies. Without it the
        // completion screen's "Next: <topic>" could hand the learner a topic
        // whose blocks are all stripped — a deck that opens saying "No drillable
        // problems here yet".
        const nextItems = getBrowseItemsForCategory(nextCatId, liveCatalog);
        if (!nextItems.some((entry) => !isPracticeBlocked(entry.id))) continue;
        const nextCat = getCategoryById(nextCatId);
        if (nextCat) return { id: browseTopicId(nextCatId), title: nextCat.title };
      }
      return undefined;
    }
    const course = liveCatalog.getCourse(topic.courseId);
    const tIdx = course ? course.topics.findIndex((t) => t.id === topic.id) : -1;
    const next = course && tIdx >= 0 ? course.topics[tIdx + 1] : undefined;
    return next ? { id: next.id, title: next.title } : undefined;
  }, [topic.id, topic.courseId, isPracticeBlocked, liveCatalog]);

  // Minimal escape chrome for the loading / empty states — a phone user must
  // always have an on-screen way back, even before the deck resolves.
  const chromeHeader = (
    <header className="flex shrink-0 items-center gap-3 border-b border-edge bg-[var(--surface-glass)] p-1 pe-2 backdrop-blur-xl">
      <DeckNavigation onExit={onExit} onHome={onHome} />
      <h1 className="min-w-0 flex-1 wrap-anywhere text-[length:var(--fs-sm)] font-semibold text-ink">
        {topic.title}
      </h1>
      {headerRight}
    </header>
  );

  if (!deckReady) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {chromeHeader}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
          <div className="relative grid h-16 w-16 place-items-center rounded-3xl border border-edge bg-panel/80 shadow-theme-md">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-edge border-t-accent" />
          </div>
          <div>
            <p className="text-[length:var(--fs-title)] font-semibold text-ink">Preparing deck</p>
            <p className="mt-1 text-[length:var(--fs-sm)] text-ink3">Loading {topic.title}…</p>
          </div>
        </div>
      </div>
    );
  }

  if (blocks.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {chromeHeader}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
          {practiceAccess.state === 'locked' ? (
            // The deck strips every walled block at build time, so a topic the
            // viewer cannot practise arrives here empty. Saying it has nothing
            // to drill describes a library they can unlock as barren.
            <MobilePracticeLockedCard access={practiceAccess} />
          ) : (
            <>
              <div className="grid h-16 w-16 place-items-center rounded-3xl border border-edge bg-panel/80 text-ink3 shadow-theme-md">
                <LayersIcon className="h-8 w-8" />
              </div>
              <div>
                <p className="text-[length:var(--fs-title)] font-semibold text-ink">
                  No drillable problems here yet
                </p>
                <p className="mt-1 text-[length:var(--fs-sm)] text-ink3">
                  Pick another topic to keep practicing.
                </p>
              </div>
            </>
          )}
          <button
            tabIndex={0}
            type="button"
            onClick={onExit}
            className="rounded-full bg-accent px-5 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)] shadow-theme-sm"
          >
            Back to topics
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-density="ultra">
      <header className="shrink-0 border-b border-edge bg-[var(--surface-glass)] p-1 pe-2 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <DeckNavigation onExit={onExit} onHome={onHome} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1">
              <h1 className="min-w-0 wrap-anywhere text-[length:var(--fs-sm)] font-semibold text-ink">
                {block?.item.title ?? topic.title}
              </h1>
              {canNextProblem && (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={goToNextProblem}
                  aria-label="Next problem"
                  className="mobile-header__control"
                >
                  <ChevronRightIcon className="size-5" aria-hidden />
                </button>
              )}
            </div>
            <div className="text-[length:var(--fs-tight)] tabular-nums text-ink3">
              {done ? (
                'Topic complete'
              ) : inAssembly ? (
                <span className="inline-flex items-center gap-1">
                  <PuzzleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {`Final assembly · Rebuild ${pIdx - blocks.length + 1} of ${deck.assembly.length}`}
                </span>
              ) : problemIndex >= 0 ? (
                `${topic.title} · Problem ${problemIndex + 1} of ${problemBlocks.length}`
              ) : (
                `${topic.title} · Warm-up`
              )}
            </div>
          </div>
          {headerRight}
        </div>
        {!done && block && (
          <div
            className="mt-2 flex items-center gap-1"
            role="progressbar"
            aria-valuenow={cIdx + 1}
            aria-valuemin={1}
            aria-valuemax={block.cards.length}
            aria-label={`Step ${cIdx + 1} of ${block.cards.length}`}
          >
            {block.cards.map((c, i) => (
              <span
                key={c.key}
                className={cn(
                  'mobile-progress-step-wrap h-1 flex-1 overflow-hidden rounded-full',
                  c.kind === 'image-quiz' ? 'mobile-progress-step-wrap--quiz' : undefined,
                  i === cIdx ? 'animate' : undefined,
                )}
              >
                <span
                  className={cn(
                    'mobile-progress-step block h-full rounded-full transition-all duration-300',
                    i === cIdx ? 'mobile-progress-step--active' : '',
                    c.kind === 'image-quiz' ? 'mobile-progress-step--quiz' : '',
                  )}
                  style={{
                    width: i < cIdx ? '100%' : i === cIdx ? '60%' : '0%',
                    background:
                      i <= cIdx
                        ? c.kind === 'image-quiz'
                          ? 'var(--good)'
                          : 'var(--accent)'
                        : 'transparent',
                  }}
                />
              </span>
            ))}
          </div>
        )}
      </header>

      {/* Outside the keyed subtree so remounts don't silence the announcement. */}
      <span className="sr-only" aria-live="polite">
        {done
          ? 'Topic complete'
          : inAssembly
            ? `Final assembly, rebuild ${pIdx - blocks.length + 1} of ${deck.assembly.length}`
            : problemIndex >= 0
              ? `Problem ${problemIndex + 1} of ${problemBlocks.length}, step ${cIdx + 1} of ${block?.cards.length ?? 1}`
              : // The synthetic warm-up quiz is not a problem; the visible
                // sub-header calls it "Warm-up", so announce the same thing.
                `Warm-up, step ${cIdx + 1} of ${block?.cards.length ?? 1}`}
      </span>

      <SwipeFrame
        key={done ? 'done' : `${pIdx}:${cIdx}`}
        ref={cardContainerRef}
        dir={dir}
        onNext={advance}
        onPrev={back}
        enabled={!done && !quizNavLocked}
      >
        {done ? (
          <CompleteScreen
            topicTitle={topic.title}
            totalQuiz={deck.totalQuiz}
            problemCount={problemBlocks.length}
            rebuildCount={deck.assembly.length}
            {...(withheldCount > 0 && withheldAccess
              ? {
                  // The deal quietly skipped these; the finish line is where
                  // the honest count and the standard unlock pitch belong.
                  withheldNotice: (
                    <PracticeAccessContext.Provider value={withheldAccess}>
                      <p className="text-[length:var(--fs-sm)] text-ink3">
                        {countLabel(withheldCount, 'problem')} more in this topic{' '}
                        {withheldCount === 1 ? 'is' : 'are'} not open to you yet.
                      </p>
                      <PracticeLockedNotice
                        compact
                        drill="The rest of this topic"
                        className="w-full text-left"
                      />
                    </PracticeAccessContext.Provider>
                  ),
                }
              : {})}
            onRestart={restart}
            onExit={handleFinishExit}
            {...(nextStop
              ? {
                  onNextCategory: () => onGoTopic(nextStop.id),
                  nextCategoryTitle: nextStop.title,
                }
              : {})}
          />
        ) : currentContentLocked ? (
          <MobilePracticeLockedCard access={publishedPracticeAccess} />
        ) : block && card?.kind === 'read' ? (
          <ReadCardView
            block={block}
            problemIndex={problemIndex}
            problemCount={problemBlocks.length}
            onContinue={advance}
            onOpenStudio={openStudio}
          />
        ) : block && card?.kind === 'memorize' ? (
          <MemorizeCardView
            card={card}
            block={block}
            problemIndex={problemIndex}
            problemCount={problemBlocks.length}
            onContinue={advance}
            onOpenStudio={openStudio}
          />
        ) : block && card?.kind === 'image-quiz' ? (
          <ImageQuizCardView
            card={card}
            block={block}
            furthestQIndex={furthestQIndex}
            quizRunSeed={quizRunSeed}
            quizAttempt={quizAttempt}
            onAnswered={onAnswered}
            onAdvance={advance}
            onRestartQuiz={restartQuiz}
            onNavLockChange={setQuizNavLocked}
            onPrev={back}
            onNext={advance}
            canPrev={pIdx > 0 || cIdx > 0}
            canNext={cIdx < block.cards.length - 1 || pIdx < stages.length - 1}
            onGoToQuestion={(qIndex) => {
              const i = block.cards.findIndex(
                (c) => c.kind === 'image-quiz' && c.qIndex === qIndex,
              );
              if (i >= 0) goToCard(i);
            }}
          />
        ) : block && card?.kind === 'reassemble' ? (
          <ReassembleCardView
            card={card}
            block={block}
            {...(inAssembly
              ? { assemblyIndex: pIdx - blocks.length, assemblyCount: deck.assembly.length }
              : {})}
            onComplete={advance}
            onSkip={advance}
            onOpenStudio={openStudio}
          />
        ) : null}
      </SwipeFrame>

      {hintVisible && (
        <div className="shrink-0 pb-2">
          <SwipeHint message="Swipe left or right to move between cards" />
        </div>
      )}
    </div>
  );
}
