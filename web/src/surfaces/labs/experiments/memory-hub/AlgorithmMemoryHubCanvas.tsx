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
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BrainCircuitIcon,
  BookOpenCheckIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Clock3Icon,
  PlusIcon,
  SparklesIcon,
} from 'lucide-react';
import {
  PersonalMemoryCard as SharedPersonalMemoryCard,
  paddedIndex,
} from '../hub/PersonalMemoryCard';
import { Rating } from 'ts-fsrs';
import { getItemsForCategory } from '@/content/browse';
import { useCatalog } from '@/content/catalogLive';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import type { Item } from '@/content/types';
import { useMasteryPort } from '@/store/study';
import { scheduleReviewRating, useSrsCards } from '@/store/persistence/srs';
import { useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import { BriefGuidedHint } from '@/surfaces/learning/panels/problem/BriefGuidedHint';
import { BriefGuidedToggle } from '@/surfaces/learning/panels/problem/BriefGuidedToggle';
import {
  AlgorithmMemoryScene,
  ALGORITHM_MEMORY_SCENE_META,
  type AlgorithmMemoryPhase,
} from '@/surfaces/learning/learn/memory-scenes/AlgorithmMemoryScene';
import {
  AlgorithmMemoryGuidedText,
  AlgorithmMemoryGuideProvider,
  ALGORITHM_MEMORY_GUIDE_POINTS,
} from './AlgorithmMemoryGuidedText';
import { AlgorithmMemoryWorldMap } from './AlgorithmMemoryWorldMap';
import { algorithmMemoryCardContent } from '@/surfaces/learning/learn/memory-scenes/algorithmMemoryCards';
import { algorithmMemoryDistrictFor } from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import {
  addAlgorithmMemoryNote,
  MAX_NOTES,
  removeAlgorithmMemoryNote,
  setAlgorithmMemoryLastCard,
  useAlgorithmMemoryState,
  type AlgorithmMemoryNote,
} from './memoryHubState';
import type {
  AlgorithmMemoryDistrict,
  AlgorithmMemoryFamily,
} from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import { countLabel } from '@/lib/utils/plural';

type AlgorithmMemoryHubCanvasProps = {
  family: AlgorithmMemoryFamily;
  onOpenProblem: (itemId: string) => void;
};

type ProblemCard = {
  kind: 'problem';
  id: string;
  item: Item;
  district: AlgorithmMemoryDistrict;
};

type NoteCard = {
  kind: 'note';
  id: string;
  note: AlgorithmMemoryNote;
};

type MemoryCard = ProblemCard | NoteCard;

type SwipeOrigin = {
  pointerId: number;
  x: number;
  y: number;
};

const RECIPE_TONES = ['state', 'transition', 'base', 'order'] as const;
const MEMORY_PHASES = [
  { id: 'spot', label: 'Spot', hint: 'Name the pattern' },
  { id: 'predict', label: 'Predict', hint: 'Say the next move' },
  { id: 'reveal', label: 'Reveal', hint: 'Check and grade' },
] as const satisfies readonly {
  id: AlgorithmMemoryPhase;
  label: string;
  hint: string;
}[];
const RATING_BUTTONS = [
  { rating: Rating.Again, label: 'Again', hint: '< 1 min' },
  { rating: Rating.Hard, label: 'Hard', hint: 'Needs work' },
  { rating: Rating.Good, label: 'Good', hint: 'Remembered' },
  { rating: Rating.Easy, label: 'Easy', hint: 'Automatic' },
] as const;

function dueLabel(due: number | undefined): string {
  if (due == null) return 'New card';
  const delta = due - Date.now();
  if (delta <= 0) return 'Due now';
  const minutes = Math.ceil(delta / 60_000);
  if (minutes < 60) return `Due in ${minutes}m`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `Due in ${hours}h`;
  return `Due in ${Math.ceil(hours / 24)}d`;
}

function PersonalMemoryCard({
  card,
  position,
  total,
  onRemove,
}: {
  card: NoteCard;
  position: number;
  total: number;
  onRemove: (noteId: string) => void;
}) {
  return (
    <SharedPersonalMemoryCard
      noteId={card.note.id}
      title={card.note.title}
      body={card.note.body}
      position={position}
      total={total}
      cardAttr="data-memory-hub-card"
      cardId={card.id}
      hint="Keep the strange image, bug, or sentence that makes this family click for you."
      onRemove={onRemove}
    />
  );
}

function ProblemMemoryCard({
  card,
  family,
  position,
  total,
  phase,
  guided,
  rated,
  onPhaseChange,
  onRate,
  onOpenProblem,
}: {
  card: ProblemCard;
  family: AlgorithmMemoryFamily;
  position: number;
  total: number;
  phase: AlgorithmMemoryPhase;
  guided: boolean;
  rated: boolean;
  onPhaseChange: (phase: AlgorithmMemoryPhase) => void;
  onRate: (rating: Rating) => void;
  onOpenProblem: (itemId: string) => void;
}) {
  const { item, district } = card;
  // briefFor reads only public-brief shards already in memory; re-derive once this item's land.
  const briefShardsLoaded = usePublicProblemBriefReady(item);
  const content = useMemo(() => {
    void briefShardsLoaded;
    return algorithmMemoryCardContent(
      item,
      family,
      district,
      problemMemoryCardFor(item.id, item.pluginId),
    );
  }, [briefShardsLoaded, district, family, item]);
  const cards = useSrsCards();
  const mastery = useMasteryPort();
  const sceneMeta = ALGORITHM_MEMORY_SCENE_META[family.id];
  const practiceMeta = [item.difficulty, ...item.tags.slice(0, 2)].filter(Boolean).join(' · ');
  const reviewCard = cards[item.id] ?? (item.pluginId ? cards[item.pluginId] : undefined);
  const proficiency = Math.round(mastery.proficiencyFor(item.id) * 100);
  const band = mastery.bandFor(item.id);
  const revealed = phase === 'reveal';
  const phaseCopy =
    phase === 'spot'
      ? sceneMeta.cue
      : phase === 'predict'
        ? `Pause here. Say the state, next move, and invariant before you reveal.`
        : sceneMeta.reveal;
  const guideScopeId = `memory:algorithm:${family.id}:${item.id}`;
  const guideSeeds = useMemo(
    () => [
      { pointIndex: ALGORITHM_MEMORY_GUIDE_POINTS.cue, text: content.cue },
      { pointIndex: ALGORITHM_MEMORY_GUIDE_POINTS.invariant, text: content.invariant },
      ...content.recipe.map((step, index) => ({
        pointIndex:
          [
            ALGORITHM_MEMORY_GUIDE_POINTS.move0,
            ALGORITHM_MEMORY_GUIDE_POINTS.move1,
            ALGORITHM_MEMORY_GUIDE_POINTS.move2,
            ALGORITHM_MEMORY_GUIDE_POINTS.move3,
          ][index] ?? ALGORITHM_MEMORY_GUIDE_POINTS.move3,
        text: step.body,
      })),
      ...content.checks.slice(0, 3).map((check, index) => ({
        pointIndex:
          [
            ALGORITHM_MEMORY_GUIDE_POINTS.check0,
            ALGORITHM_MEMORY_GUIDE_POINTS.check1,
            ALGORITHM_MEMORY_GUIDE_POINTS.check2,
          ][index] ?? ALGORITHM_MEMORY_GUIDE_POINTS.check2,
        text: check,
      })),
      { pointIndex: ALGORITHM_MEMORY_GUIDE_POINTS.pitfall, text: content.pitfall },
    ],
    [content],
  );
  const advancePhase = () => {
    if (!guided) {
      onPhaseChange(revealed ? 'spot' : 'reveal');
      return;
    }
    onPhaseChange(phase === 'spot' ? 'predict' : phase === 'predict' ? 'reveal' : 'spot');
  };

  return (
    <AlgorithmMemoryGuideProvider scopeId={guideScopeId} seeds={guideSeeds}>
      <article
        className="dp-hub-card dp-hub-card--problem algorithm-memory-card"
        data-memory-hub-card={item.id}
        data-family-id={family.id}
        data-memory-phase={phase}
      >
        <header className="dp-hub-card__header">
          <div>
            <span>
              {paddedIndex(position)} / {paddedIndex(total)}
            </span>
            <p>{district.title}</p>
          </div>
          <div
            className="dp-hub-card__district"
            data-accent={district.accent}
            aria-label={`${district.title} district`}
          >
            {family.districts.findIndex(({ id }) => id === district.id) + 1}
          </div>
        </header>

        <div className="algorithm-memory-guidebar">
          <div
            className="algorithm-memory-phases"
            role="group"
            aria-label={`${item.title} recall phases`}
          >
            {MEMORY_PHASES.map((step, index) => (
              <button
                tabIndex={0}
                key={step.id}
                type="button"
                data-active={phase === step.id || undefined}
                data-complete={
                  MEMORY_PHASES.findIndex(({ id }) => id === phase) > index || undefined
                }
                aria-pressed={phase === step.id}
                onClick={() => onPhaseChange(step.id)}
              >
                <b>{phase === step.id ? <SparklesIcon size={12} /> : paddedIndex(index + 1)}</b>
                <span>
                  <strong>{step.label}</strong>
                  <small>{step.hint}</small>
                </span>
              </button>
            ))}
          </div>
          <BriefGuidedToggle
            itemId={guideScopeId}
            className="algorithm-memory-guide-toggle shrink-0"
          />
        </div>

        <BriefGuidedHint />

        <div
          className="algorithm-memory-status"
          aria-label={`${item.title} memory status: ${String(band)}, ${proficiency} percent, ${dueLabel(
            reviewCard?.due,
          )}`}
        >
          <span data-status="band">
            <BrainCircuitIcon size={14} aria-hidden="true" />
            <b>{String(band)}</b>
            <small>memory</small>
          </span>
          <span data-status="mastery">
            <i aria-hidden="true">
              <em style={{ width: `${proficiency}%` }} />
            </i>
            <b>{proficiency}%</b>
            <small>mastery</small>
          </span>
          <span data-status="due">
            <Clock3Icon size={14} aria-hidden="true" />
            <b>{dueLabel(reviewCard?.due)}</b>
            <small>{reviewCard ? countLabel(reviewCard.reps, 'review') : 'unseen'}</small>
          </span>
        </div>

        <div className="dp-hub-card__hero">
          <figure className="dp-hub-card__scene algorithm-memory-card__scene">
            <button
              tabIndex={0}
              type="button"
              data-revealed={revealed || undefined}
              aria-pressed={revealed}
              aria-label={`${item.title}: ${phaseCopy} Activate to ${
                phase === 'spot'
                  ? guided
                    ? 'predict the move'
                    : 'reveal the memory move'
                  : phase === 'predict'
                    ? 'reveal the memory move'
                    : 'restart recall'
              }.`}
              onClick={advancePhase}
            >
              <AlgorithmMemoryScene
                item={item}
                familyId={family.id}
                revealed={revealed}
                phase={phase}
                guided={guided}
                decorative
                districtLabel={district.title}
              />
            </button>
            <figcaption aria-live="polite">{phaseCopy}</figcaption>
          </figure>

          <div className="dp-hub-card__recognition">
            <span>Recognize this</span>
            <h2>{item.title}</h2>
            <AlgorithmMemoryGuidedText
              text={content.cue}
              pointIndex={ALGORITHM_MEMORY_GUIDE_POINTS.cue}
            />
            <div className="dp-hub-card__signature">
              <BookOpenCheckIcon size={16} aria-hidden="true" />
              <div>
                <strong>Invariant</strong>
                <AlgorithmMemoryGuidedText
                  text={content.invariant}
                  pointIndex={ALGORITHM_MEMORY_GUIDE_POINTS.invariant}
                />
              </div>
            </div>
          </div>
        </div>

        <section className="dp-hub-card__recipe" aria-label={`${item.title} memory recipe`}>
          {content.recipe.map((step, index) => (
            <div
              className={`dp-hub-card__recipe-step dp-hub-card__recipe-step--${RECIPE_TONES[index]}`}
              key={step.label}
            >
              <span>
                {paddedIndex(index + 1)} · {step.label}
              </span>
              <AlgorithmMemoryGuidedText
                text={step.body}
                pointIndex={
                  [
                    ALGORITHM_MEMORY_GUIDE_POINTS.move0,
                    ALGORITHM_MEMORY_GUIDE_POINTS.move1,
                    ALGORITHM_MEMORY_GUIDE_POINTS.move2,
                    ALGORITHM_MEMORY_GUIDE_POINTS.move3,
                  ][index] ?? ALGORITHM_MEMORY_GUIDE_POINTS.move3
                }
              />
            </div>
          ))}
        </section>

        <footer className="dp-hub-card__footer">
          <div className="dp-hub-card__checks">
            <span>Check before you trust it</span>
            <ul>
              {content.checks.map((check, index) => (
                <li key={check}>
                  <AlgorithmMemoryGuidedText
                    text={check}
                    pointIndex={
                      [
                        ALGORITHM_MEMORY_GUIDE_POINTS.check0,
                        ALGORITHM_MEMORY_GUIDE_POINTS.check1,
                        ALGORITHM_MEMORY_GUIDE_POINTS.check2,
                      ][index] ?? ALGORITHM_MEMORY_GUIDE_POINTS.check2
                    }
                  />
                </li>
              ))}
            </ul>
          </div>
          <div className="dp-hub-card__risk">
            <span>Trap to avoid</span>
            <AlgorithmMemoryGuidedText
              text={content.pitfall}
              pointIndex={ALGORITHM_MEMORY_GUIDE_POINTS.pitfall}
            />
            <small>{district.mnemonic}</small>
          </div>
          <div className="memory-hub-card__handoff">
            <div className="dp-hub-card__complexity">{practiceMeta || family.shortTitle}</div>
            <button tabIndex={0} type="button" onClick={() => onOpenProblem(item.id)}>
              Open in Studio <ArrowRightIcon size={15} />
            </button>
          </div>
        </footer>

        <section
          className="algorithm-memory-rating"
          data-ready={revealed || undefined}
          data-rated={rated || undefined}
          aria-label={`${item.title} recall grade`}
        >
          <div>
            <span>{rated ? <CheckIcon size={15} /> : <BrainCircuitIcon size={15} />}</span>
            <p>
              <strong>
                {rated ? 'Memory saved' : revealed ? 'How did recall feel?' : 'Recall first'}
              </strong>
              <small>
                {rated
                  ? 'This card is scheduled in your shared review deck.'
                  : revealed
                    ? 'Grade once. Honest difficulty makes the next review smarter.'
                    : 'Reveal the move before grading your memory.'}
              </small>
            </p>
          </div>
          <div role="group" aria-label="Spaced review rating">
            {RATING_BUTTONS.map((option) => (
              <button
                tabIndex={!revealed || rated ? -1 : 0}
                key={option.label}
                type="button"
                disabled={!revealed || rated}
                onClick={() => onRate(option.rating)}
              >
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </section>
      </article>
    </AlgorithmMemoryGuideProvider>
  );
}

export function AlgorithmMemoryHubCanvas({ family, onOpenProblem }: AlgorithmMemoryHubCanvasProps) {
  const { catalog } = useCatalog();
  const state = useAlgorithmMemoryState(family.id);
  const [activeIndex, setActiveIndex] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [phase, setPhase] = useState<AlgorithmMemoryPhase>('spot');
  const [ratedIds, setRatedIds] = useState<Set<string>>(() => new Set());
  const [guided] = useBriefGuidedMode();
  const swipeStart = useRef<SwipeOrigin | null>(null);

  const problems = useMemo(() => getItemsForCategory(family.id, catalog), [catalog, family.id]);
  const problemCards = useMemo<ProblemCard[]>(
    () =>
      problems.map((item) => ({
        kind: 'problem',
        id: item.id,
        item,
        district: algorithmMemoryDistrictFor(item, family),
      })),
    [family, problems],
  );
  const deck = useMemo<MemoryCard[]>(
    () => [
      ...problemCards,
      ...state.notes.map<NoteCard>((note) => ({ kind: 'note', id: `note:${note.id}`, note })),
    ],
    [problemCards, state.notes],
  );
  const districtCounts = useMemo(
    () =>
      new Map(
        family.districts.map((district) => [
          district.id,
          problemCards.filter((card) => card.district.id === district.id).length,
        ]),
      ),
    [family.districts, problemCards],
  );
  const activeCard = deck[activeIndex] ?? deck[0];

  useEffect(() => {
    const restored = state.lastCardId ? deck.findIndex((card) => card.id === state.lastCardId) : -1;
    setActiveIndex(restored >= 0 ? restored : 0);
  }, [deck, family.id, state.lastCardId]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, deck.length - 1)));
  }, [deck.length]);

  useEffect(() => setPhase('spot'), [activeCard?.id]);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (deck.length === 0) return;
      const bounded = (nextIndex + deck.length) % deck.length;
      setPhase('spot');
      setActiveIndex(bounded);
      setAlgorithmMemoryLastCard(family.id, deck[bounded]?.id ?? null);
    },
    [deck, family.id],
  );

  const move = useCallback((offset: number) => goTo(activeIndex + offset), [activeIndex, goTo]);

  const jumpToDistrict = useCallback(
    (districtId: string) => {
      const index = deck.findIndex(
        (card) => card.kind === 'problem' && card.district.id === districtId,
      );
      if (index >= 0) goTo(index);
    },
    [deck, goTo],
  );

  const handleSwipeStart = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.isPrimary === false) return;
    // Capturing a press that began on a control retargets its click to the deck,
    // so the deck's own buttons would never fire.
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

  /**
   * Capture is taken on every swipe start, so it has to be given back on every
   * end — including cancels and pointers that don't match the tracked gesture.
   * Holding it kept routing later pointer events to this element, which swallowed
   * subsequent taps on the deck.
   */
  const releaseSwipe = useCallback((event: PointerEvent<HTMLElement>) => {
    swipeStart.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  }, []);

  const handleSwipeCancel = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      releaseSwipe(event);
    },
    [releaseSwipe],
  );

  const handleSwipeEnd = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const start = swipeStart.current;
      releaseSwipe(event);
      if (!start || start.pointerId !== event.pointerId) return;
      const distanceX = event.clientX - start.x;
      const distanceY = event.clientY - start.y;
      if (Math.abs(distanceX) >= 48 && Math.abs(distanceX) > Math.abs(distanceY) * 1.2) {
        move(distanceX < 0 ? 1 : -1);
      }
    },
    [move, releaseSwipe],
  );

  const handleDeckKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        move(1);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        move(-1);
      }
    },
    [move],
  );

  const addNote = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const next = addAlgorithmMemoryNote(family.id, { title, body });
      if (next.notes.length === state.notes.length) {
        if (state.notes.length >= MAX_NOTES) {
          setSaveMessage(
            `Deck is full — remove a personal card to add another (${MAX_NOTES} max).`,
          );
        }
        return;
      }
      const note = next.notes[next.notes.length - 1];
      const noteId = note ? `note:${note.id}` : null;
      setActiveIndex(problemCards.length + next.notes.length - 1);
      setAlgorithmMemoryLastCard(family.id, noteId);
      setPhase('spot');
      setTitle('');
      setBody('');
      setSaveMessage('Your personal memory card is now in this family deck.');
    },
    [body, family.id, problemCards.length, state.notes.length, title],
  );

  const removeNote = useCallback(
    (noteId: string) => {
      const next = removeAlgorithmMemoryNote(family.id, noteId);
      const nextLength = problemCards.length + next.notes.length;
      const nextIndex = Math.min(activeIndex, Math.max(0, nextLength - 1));
      setPhase('spot');
      setActiveIndex(nextIndex);
      setAlgorithmMemoryLastCard(
        family.id,
        nextIndex < problemCards.length
          ? (problemCards[nextIndex]?.id ?? null)
          : `note:${next.notes[nextIndex - problemCards.length]?.id ?? ''}`,
      );
      setSaveMessage('Personal memory card removed.');
    },
    [activeIndex, family.id, problemCards],
  );

  const rateActiveCard = useCallback(
    (rating: Rating) => {
      if (
        phase !== 'reveal' ||
        activeCard?.kind !== 'problem' ||
        ratedIds.has(activeCard.item.id)
      ) {
        return;
      }
      scheduleReviewRating(activeCard.item.id, rating);
      setRatedIds((current) => new Set(current).add(activeCard.item.id));
    },
    [activeCard, phase, ratedIds],
  );

  if (!activeCard) return null;

  return (
    <div className="memory-hub-canvas algorithm-memory-canvas">
      <nav className="dp-family-nav" aria-label={`${family.shortTitle} memory districts`}>
        {family.districts.map((district, index) => {
          const active = activeCard.kind === 'problem' && activeCard.district.id === district.id;
          const count = districtCounts.get(district.id) ?? 0;
          return (
            <button
              tabIndex={0}
              key={district.id}
              type="button"
              data-active={active || undefined}
              data-accent={district.accent}
              aria-label={`${district.title}: ${count} ${count === 1 ? 'card' : 'cards'}`}
              disabled={count === 0}
              onClick={() => jumpToDistrict(district.id)}
            >
              <b>{paddedIndex(index + 1)}</b>
              <span>{district.shortTitle}</span>
              <small>{count}</small>
            </button>
          );
        })}
      </nav>

      <section
        className="dp-memory-deck"
        aria-label={`${family.shortTitle} memory hub deck`}
        aria-roledescription="swipeable card deck"
        tabIndex={0}
        onKeyDown={handleDeckKeyDown}
        onPointerDown={handleSwipeStart}
        onPointerUp={handleSwipeEnd}
        onPointerCancel={handleSwipeCancel}
      >
        <div className="dp-memory-deck__chrome">
          <span>{activeCard.kind === 'problem' ? 'Algorithm memory' : 'Your memory'}</span>
          <strong aria-live="polite">
            Card {activeIndex + 1} of {deck.length}
          </strong>
        </div>

        {activeCard.kind === 'problem' ? (
          <ProblemMemoryCard
            card={activeCard}
            family={family}
            position={activeIndex + 1}
            total={deck.length}
            phase={phase}
            guided={guided}
            rated={ratedIds.has(activeCard.item.id)}
            onPhaseChange={setPhase}
            onRate={rateActiveCard}
            onOpenProblem={onOpenProblem}
          />
        ) : (
          <PersonalMemoryCard
            card={activeCard}
            position={activeIndex + 1}
            total={deck.length}
            onRemove={removeNote}
          />
        )}

        <div className="dp-memory-deck__controls">
          <button
            tabIndex={0}
            type="button"
            aria-label="Previous memory card"
            onClick={() => move(-1)}
          >
            <ChevronLeftIcon size={19} />
          </button>
          <div className="dp-memory-deck__progress" aria-hidden="true">
            <span style={{ width: `${((activeIndex + 1) / deck.length) * 100}%` }} />
          </div>
          <button tabIndex={0} type="button" aria-label="Next memory card" onClick={() => move(1)}>
            <ChevronRightIcon size={19} />
          </button>
        </div>
        <p className="dp-memory-deck__gesture">
          <ArrowLeftIcon size={14} /> Swipe, tap, or use arrow keys <ArrowRightIcon size={14} />
        </p>
      </section>

      {activeCard.kind === 'problem' ? (
        <section
          className="algorithm-memory-character-card"
          data-accent={activeCard.district.accent}
          aria-label={`${activeCard.item.title} animal hero schema`}
        >
          <AlgorithmMemoryWorldMap
            family={family}
            activeDistrict={activeCard.district}
            itemTitle={activeCard.item.title}
          />
        </section>
      ) : null}

      <form className="dp-memory-composer" onSubmit={addNote}>
        <div className="dp-memory-composer__heading">
          <PlusIcon size={21} aria-hidden="true" />
          <div>
            <p>Make the canvas yours</p>
            <h2>Add a personal {family.shortTitle} card</h2>
          </div>
          <span>Saved on this device</span>
        </div>
        <div className="dp-memory-composer__fields">
          <label>
            <span>Memory title</span>
            <input
              value={title}
              maxLength={72}
              placeholder="e.g. The bug I never repeat"
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>
          <label>
            <span>What should future-you remember?</span>
            <textarea
              value={body}
              maxLength={720}
              placeholder="A strange image, tiny example, invariant, or failure worth remembering."
              rows={3}
              onChange={(event) => setBody(event.target.value)}
              required
            />
          </label>
        </div>
        <footer>
          <span aria-live="polite">{saveMessage}</span>
          <button tabIndex={0} type="submit">
            <PlusIcon size={16} /> Add to deck
          </button>
        </footer>
      </form>
    </div>
  );
}
