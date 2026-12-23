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
  BookOpenCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
} from 'lucide-react';
import {
  PersonalMemoryCard as SharedPersonalMemoryCard,
  paddedIndex,
} from '../hub/PersonalMemoryCard';
import {
  ARRAY_MEMORY_FAMILIES,
  ARRAY_MEMORY_FAMILIES_BY_ID,
  ARRAY_MEMORY_PROBLEMS,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import {
  addMemorizeArrayHubNote,
  MAX_HUB_NOTES,
  removeMemorizeArrayHubNote,
  type MemorizeArrayHubNote,
  type MemorizeArrayState,
} from '@/store/learn/memorizeArrayState';
import { MemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';

type MemoryHubCanvasProps = {
  problems: readonly ArrayMemoryProblem[];
  activeProblemId: ArrayMemoryProblemId;
  state: MemorizeArrayState;
  onRecallProblem: (id: ArrayMemoryProblemId) => void;
};

type MemoryHubCard =
  | { kind: 'problem'; id: string; problem: ArrayMemoryProblem }
  | { kind: 'note'; id: string; note: MemorizeArrayHubNote };

function problemCard(problem: ArrayMemoryProblem): MemoryHubCard {
  return { kind: 'problem', id: problem.id, problem };
}

function noteCard(note: MemorizeArrayHubNote): MemoryHubCard {
  return { kind: 'note', id: `note:${note.id}`, note };
}

const MEMORY_FAMILY_ACCENTS = [
  'blue',
  'amber',
  'mint',
  'violet',
  'pink',
  'lime',
  'rose',
  'blue',
] as const;

function familyAccent(familyId: ArrayMemoryProblem['family']) {
  const familyIndex = ARRAY_MEMORY_FAMILIES.findIndex(({ id }) => id === familyId);
  return MEMORY_FAMILY_ACCENTS[familyIndex] ?? 'blue';
}

function ProblemMemoryCard({
  card,
  position,
  total,
  onRecallProblem,
}: {
  card: Extract<MemoryHubCard, { kind: 'problem' }>;
  position: number;
  total: number;
  onRecallProblem: (id: ArrayMemoryProblemId) => void;
}) {
  const { problem } = card;
  const family = ARRAY_MEMORY_FAMILIES_BY_ID[problem.family];
  const scene = MEMORY_SCENE_VISUALS[problem.id];
  const contrast = problem.contrastIds[0]
    ? ARRAY_MEMORY_PROBLEMS.find(({ id }) => id === problem.contrastIds[0])
    : undefined;
  const accent = familyAccent(family.id);

  return (
    <article className="dp-hub-card dp-hub-card--problem" data-memory-hub-card={problem.id}>
      <header className="dp-hub-card__header">
        <div>
          <span>
            {paddedIndex(position)} / {paddedIndex(total)}
          </span>
          <p>{family.title}</p>
        </div>
        <div
          className="dp-hub-card__district"
          data-accent={accent}
          aria-label={`${family.title} district`}
        >
          {ARRAY_MEMORY_FAMILIES.findIndex(({ id }) => id === family.id) + 1}
        </div>
      </header>

      <div className="dp-hub-card__hero">
        <figure className="dp-hub-card__scene">
          <MemorySceneSvg problemId={problem.id} emphasis="algorithm" />
          <figcaption>{scene.memoryHook}</figcaption>
        </figure>
        <div className="dp-hub-card__recognition">
          <span>See this</span>
          <h2>{problem.title}</h2>
          <p>{problem.recognitionCue}</p>
          <div className="dp-hub-card__signature">
            <BookOpenCheckIcon size={16} aria-hidden="true" />
            <div>
              <strong>Invariant</strong>
              <span>{problem.invariant}</span>
            </div>
          </div>
        </div>
      </div>

      <section className="dp-hub-card__recipe" aria-label={`${problem.title} essential moves`}>
        {problem.steps.map((step, index) => (
          <div
            className={`dp-hub-card__recipe-step dp-hub-card__recipe-step--${['state', 'transition', 'base'][index]}`}
            key={step}
          >
            <span>{paddedIndex(index + 1)} · Move</span>
            <p>{step}</p>
          </div>
        ))}
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--order">
          <span>04 · Anchor</span>
          <p>{problem.mnemonic}</p>
        </div>
      </section>

      <footer className="dp-hub-card__footer">
        <div className="dp-hub-card__checks">
          <span>Check before you trust it</span>
          <ul>
            {problem.edgeCases.map((edgeCase) => (
              <li key={edgeCase}>{edgeCase}</li>
            ))}
          </ul>
        </div>
        <div className="dp-hub-card__risk">
          <span>Trap to avoid</span>
          <p>{problem.pitfall}</p>
          {contrast ? <small>Keep separate from {contrast.title}.</small> : null}
        </div>
        <div className="memory-hub-card__handoff">
          <div className="dp-hub-card__complexity">
            Time {problem.timeComplexity} · Space {problem.spaceComplexity}
          </div>
          <button tabIndex={0} type="button" onClick={() => onRecallProblem(problem.id)}>
            Recall card <ArrowRightIcon size={15} />
          </button>
        </div>
      </footer>
    </article>
  );
}

function PersonalMemoryCard({
  card,
  position,
  total,
  onRemove,
}: {
  card: Extract<MemoryHubCard, { kind: 'note' }>;
  position: number;
  total: number;
  onRemove: (id: string) => void;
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
      hint="Use this as a bridge: a phrase, a bug you once hit, or a visual that makes a whole family click."
      onRemove={onRemove}
    />
  );
}

export function MemoryHubCanvas({
  problems,
  activeProblemId,
  state,
  onRecallProblem,
}: MemoryHubCanvasProps) {
  const [notes, setNotes] = useState<MemorizeArrayHubNote[]>(state.hubNotes);
  const [activeIndex, setActiveIndex] = useState(() => {
    const index = problems.findIndex(({ id }) => id === activeProblemId);
    return Math.max(0, index);
  });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const swipeStart = useRef<number | null>(null);

  const deck = useMemo<MemoryHubCard[]>(
    () => [...problems.map(problemCard), ...notes.map(noteCard)],
    [notes, problems],
  );
  const activeCard = deck[activeIndex] ?? deck[0];
  const activeProblemIndex = deck.findIndex(
    (card) => card.kind === 'problem' && card.problem.id === activeProblemId,
  );

  useEffect(() => setNotes(state.hubNotes), [state.hubNotes]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, deck.length - 1)));
  }, [deck.length]);

  useEffect(() => {
    if (activeProblemIndex >= 0) setActiveIndex(activeProblemIndex);
  }, [activeProblemIndex]);

  const move = useCallback(
    (offset: number) => {
      setActiveIndex((current) => (current + offset + deck.length) % deck.length);
    },
    [deck.length],
  );

  const jumpToDistrict = useCallback(
    (familyId: ArrayMemoryProblem['family']) => {
      const index = deck.findIndex(
        (card) => card.kind === 'problem' && card.problem.family === familyId,
      );
      if (index >= 0) setActiveIndex(index);
    },
    [deck],
  );

  const handleSwipeStart = useCallback((event: PointerEvent<HTMLElement>) => {
    swipeStart.current = event.clientX;
  }, []);

  const handleSwipeEnd = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (swipeStart.current === null) return;
      const distance = event.clientX - swipeStart.current;
      swipeStart.current = null;
      if (Math.abs(distance) < 48) return;
      move(distance < 0 ? 1 : -1);
    },
    [move],
  );

  const handleDeckKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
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
      const next = addMemorizeArrayHubNote({ title, body });
      if (next.hubNotes.length === notes.length) {
        if (notes.length >= MAX_HUB_NOTES) {
          setSaveMessage(
            `Deck is full — remove a personal card to add another (${MAX_HUB_NOTES} max).`,
          );
        }
        return;
      }
      setNotes(next.hubNotes);
      setActiveIndex(problems.length + next.hubNotes.length - 1);
      setTitle('');
      setBody('');
      setSaveMessage('Your personal memory card is now in the deck.');
    },
    [body, notes.length, problems.length, title],
  );

  const removeNote = useCallback(
    (noteId: string) => {
      const next = removeMemorizeArrayHubNote(noteId);
      setNotes(next.hubNotes);
      setActiveIndex((current) =>
        Math.min(current, Math.max(0, problems.length + next.hubNotes.length - 1)),
      );
      setSaveMessage('Personal memory card removed.');
    },
    [problems.length],
  );

  if (!activeCard) return null;

  return (
    <div className="memory-hub-canvas">
      <nav className="dp-family-nav" aria-label="Jump to memory district">
        {ARRAY_MEMORY_FAMILIES.map((family, index) => {
          const active = activeCard.kind === 'problem' && activeCard.problem.family === family.id;
          return (
            <button
              tabIndex={0}
              key={family.id}
              type="button"
              data-active={active || undefined}
              data-accent={familyAccent(family.id)}
              onClick={() => jumpToDistrict(family.id)}
            >
              <b>{paddedIndex(index + 1)}</b>
              <span>{family.shortTitle}</span>
            </button>
          );
        })}
      </nav>

      <section
        className="dp-memory-deck"
        aria-label="Array memory hub deck"
        aria-roledescription="swipeable card deck"
        tabIndex={0}
        onKeyDown={handleDeckKeyDown}
        onPointerDown={handleSwipeStart}
        onPointerUp={handleSwipeEnd}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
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
            position={activeIndex + 1}
            total={deck.length}
            onRecallProblem={onRecallProblem}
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
          className="memory-hub-story"
          data-accent={familyAccent(activeCard.problem.family)}
          aria-label={`${activeCard.problem.title} story anchor`}
        >
          <div>
            <span>Walk the memory route</span>
            <h2>{ARRAY_MEMORY_FAMILIES_BY_ID[activeCard.problem.family].storyLocation}</h2>
            <p>{activeCard.problem.storyBeat}</p>
            <strong>{activeCard.problem.storyEncoding}</strong>
          </div>
          <MemorySceneSvg problemId={activeCard.problem.id} emphasis="story" decorative />
        </section>
      ) : null}

      <form className="dp-memory-composer" onSubmit={addNote}>
        <div className="dp-memory-composer__heading">
          <PlusIcon size={21} aria-hidden="true" />
          <div>
            <p>Make the canvas yours</p>
            <h2>Add a personal array card</h2>
          </div>
          <span>Saved on this device</span>
        </div>
        <div className="dp-memory-composer__fields">
          <label>
            <span>Card title</span>
            <input
              value={title}
              maxLength={72}
              placeholder="e.g. My pointer rule"
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>
          <label>
            <span>What do you want to remember?</span>
            <textarea
              value={body}
              maxLength={720}
              placeholder="Write it in your own words. A vivid cue beats a perfect explanation."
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
