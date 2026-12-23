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
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
} from 'lucide-react';
import { paddedIndex } from '../hub/PersonalMemoryCard';
import { Rating } from 'ts-fsrs';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getItemsForCategory } from '@/content/browse';
import { useCatalog } from '@/content/catalogLive';
import { scheduleReviewRating } from '@/store/persistence/srs';
import { useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import type { AlgorithmMemoryPhase } from '@/surfaces/learning/learn/memory-scenes/AlgorithmMemoryScene';
import { AlgorithmMemoryWorldMap } from './AlgorithmMemoryWorldMap';
import { algorithmMemoryDistrictFor } from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import {
  addAlgorithmMemoryNote,
  MAX_NOTES,
  removeAlgorithmMemoryNote,
  setAlgorithmMemoryLastCard,
  useAlgorithmMemoryState,
} from './memoryHubState';
import type { AlgorithmMemoryFamily } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import {
  PersonalMemoryCard,
  ProblemMemoryCard,
  type MemoryCard,
  type NoteCard,
  type ProblemCard,
} from './AlgorithmMemoryProblemCard';

type AlgorithmMemoryHubCanvasProps = {
  family: AlgorithmMemoryFamily;
  onOpenProblem: (itemId: string) => void;
};

type SwipeOrigin = {
  pointerId: number;
  x: number;
  y: number;
};

export function AlgorithmMemoryHubCanvas({ family, onOpenProblem }: AlgorithmMemoryHubCanvasProps) {
  const runtime = useAppRuntime();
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
      setAlgorithmMemoryLastCard(runtime, family.id, deck[bounded]?.id ?? null);
    },
    [deck, family.id, runtime],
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
      const next = addAlgorithmMemoryNote(runtime, family.id, { title, body });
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
      setAlgorithmMemoryLastCard(runtime, family.id, noteId);
      setPhase('spot');
      setTitle('');
      setBody('');
      setSaveMessage('Your personal memory card is now in this family deck.');
    },
    [body, family.id, problemCards.length, runtime, state.notes.length, title],
  );

  const removeNote = useCallback(
    (noteId: string) => {
      const next = removeAlgorithmMemoryNote(runtime, family.id, noteId);
      const nextLength = problemCards.length + next.notes.length;
      const nextIndex = Math.min(activeIndex, Math.max(0, nextLength - 1));
      setPhase('spot');
      setActiveIndex(nextIndex);
      setAlgorithmMemoryLastCard(
        runtime,
        family.id,
        nextIndex < problemCards.length
          ? (problemCards[nextIndex]?.id ?? null)
          : `note:${next.notes[nextIndex - problemCards.length]?.id ?? ''}`,
      );
      setSaveMessage('Personal memory card removed.');
    },
    [activeIndex, family.id, problemCards, runtime],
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
