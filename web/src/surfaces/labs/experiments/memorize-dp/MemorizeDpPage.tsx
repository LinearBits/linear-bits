import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DatabaseIcon,
  PenLineIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react';
import { paddedIndex } from '../hub/PersonalMemoryCard';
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
  decodeRoutePart,
  pagePath,
  pathnameRest,
  pushAppUrl,
  replaceAppUrl,
} from '@/lib/navigation/appRoute';
import { useAppUrlSync } from '../useExperimentSubroute';
import {
  DP_MEMORY_FAMILIES,
  DP_MEMORY_FAMILIES_BY_ID,
  DP_MEMORY_PROBLEMS,
  type DpMemoryFamilyId,
  type DpMemoryProblem,
} from '@/lib/memory/memorizeDpData';
import { DpMemorySceneSvg } from '@/surfaces/learning/learn/memory-scenes/DpMemorySceneSvg';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  addMemorizeDpNote,
  MAX_NOTES,
  removeMemorizeDpNote,
  setMemorizeDpLastCard,
  useMemorizeDpState,
  type MemorizeDpNote,
} from './memorizeDpState';
import { DpCharacterScene } from './DpCharacterScene';
import './MemorizeDpPage.css';

type MemorizeDpPageProps = {
  onBack: () => void;
};

type DpMemoryCard =
  | { kind: 'problem'; id: string; problem: DpMemoryProblem }
  | { kind: 'note'; id: string; note: MemorizeDpNote };

function cardForProblem(problem: DpMemoryProblem): DpMemoryCard {
  return { kind: 'problem', id: problem.id, problem };
}

function cardForNote(note: MemorizeDpNote): DpMemoryCard {
  return { kind: 'note', id: `note:${note.id}`, note };
}

function buildDeck(notes: MemorizeDpNote[]): DpMemoryCard[] {
  return [...DP_MEMORY_PROBLEMS.map(cardForProblem), ...notes.map(cardForNote)];
}

function routeCardId(): { cardId: string | null; invalid: boolean } {
  if (typeof location === 'undefined') return { cardId: null, invalid: false };
  const parts = pathnameRest(location.pathname).split('/').filter(Boolean);
  if (parts[1] !== 'memorize-dp') return { cardId: null, invalid: false };
  if (!parts[2]) return { cardId: null, invalid: false };
  if (parts[2] === 'card' && parts[3]) {
    return { cardId: decodeRoutePart(parts[3]), invalid: parts.length > 4 };
  }
  return { cardId: null, invalid: true };
}

function cardPath(cardId: string): string {
  const pathname = `${pagePath('experiments')}/memorize-dp/card/${encodeURIComponent(cardId)}`;
  if (typeof location === 'undefined') return pathname;
  return `${pathname}${location.search}${location.hash}`;
}

function dpBasePath(): string {
  const pathname = `${pagePath('experiments')}/memorize-dp`;
  if (typeof location === 'undefined') return pathname;
  return `${pathname}${location.search}${location.hash}`;
}

function indexForCardId(
  deck: DpMemoryCard[],
  cardId: string | null,
  fallbackId: string | null,
): number {
  if (cardId) {
    const routeIndex = deck.findIndex(({ id }) => id === cardId);
    if (routeIndex >= 0) return routeIndex;
  }
  const storedIndex = deck.findIndex(({ id }) => id === fallbackId);
  return Math.max(0, storedIndex);
}

function ProblemCard({
  card,
  position,
  total,
}: {
  card: Extract<DpMemoryCard, { kind: 'problem' }>;
  position: number;
  total: number;
}) {
  const { problem } = card;
  const family = DP_MEMORY_FAMILIES_BY_ID[problem.family];
  return (
    <article className="dp-hub-card dp-hub-card--problem" data-dp-memory-card={problem.id}>
      <header className="dp-hub-card__header">
        <div>
          <span>
            {paddedIndex(position)} / {paddedIndex(total)}
          </span>
          <p>{family.title}</p>
        </div>
        <div
          className="dp-hub-card__district"
          data-accent={family.accent}
          aria-label={`${family.title} district`}
        >
          {DP_MEMORY_FAMILIES.findIndex(({ id }) => id === family.id) + 1}
        </div>
      </header>

      <div className="dp-hub-card__hero">
        <figure className="dp-hub-card__scene">
          <DpMemorySceneSvg kind={problem.visualKind} title={problem.title} />
          <figcaption>{problem.memoryHook}</figcaption>
        </figure>
        <div className="dp-hub-card__recognition">
          <span>Recognize this</span>
          <h2>{problem.title}</h2>
          <p>{problem.recognitionCue}</p>
          <div className="dp-hub-card__signature">
            <DatabaseIcon size={16} aria-hidden="true" />
            <div>
              <strong>State</strong>
              <span>{problem.state}</span>
            </div>
          </div>
        </div>
      </div>

      <section className="dp-hub-card__recipe" aria-label={`${problem.title} DP recipe`}>
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--state">
          <span>01 · State</span>
          <p>{problem.state}</p>
        </div>
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--transition">
          <span>02 · Transition</span>
          <p>{problem.transition}</p>
        </div>
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--base">
          <span>03 · Base cases</span>
          <ul>
            {problem.baseCases.map((baseCase) => (
              <li key={baseCase}>{baseCase}</li>
            ))}
          </ul>
        </div>
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--order">
          <span>04 · Fill order</span>
          <p>{problem.fillOrder}</p>
        </div>
      </section>

      <footer className="dp-hub-card__footer">
        <div className="dp-hub-card__checks">
          <span>Check before you trust it</span>
          <ul>
            {problem.edgeChecks.map((edgeCheck) => (
              <li key={edgeCheck}>{edgeCheck}</li>
            ))}
          </ul>
        </div>
        <div className="dp-hub-card__risk">
          <span>Trap to avoid</span>
          <p>{problem.pitfall}</p>
        </div>
        <div className="dp-hub-card__complexity">{problem.complexity}</div>
      </footer>
    </article>
  );
}

function PersonalCard({
  card,
  position,
  total,
  onRemove,
}: {
  card: Extract<DpMemoryCard, { kind: 'note' }>;
  position: number;
  total: number;
  onRemove: (id: string) => void;
}) {
  return (
    <article className="dp-hub-card dp-hub-card--note" data-dp-memory-card={card.id}>
      <header className="dp-hub-card__header">
        <div>
          <span>
            {paddedIndex(position)} / {paddedIndex(total)}
          </span>
          <p>Personal anchor</p>
        </div>
        <PenLineIcon size={21} aria-hidden="true" />
      </header>
      <div className="dp-hub-card__note-visual" aria-hidden="true">
        <i />
        <i />
        <i />
        <b>you</b>
      </div>
      <div className="dp-hub-card__note-copy">
        <span>Your custom memory card</span>
        <h2>{card.note.title}</h2>
        <p>{card.note.body}</p>
      </div>
      <footer className="dp-hub-card__note-footer">
        <p>
          Use this as a bridge: a phrase, a bug you once hit, or a visual that makes a whole family
          click.
        </p>
        <button tabIndex={0} type="button" onClick={() => onRemove(card.note.id)}>
          <Trash2Icon size={15} /> Remove card
        </button>
      </footer>
    </article>
  );
}

export function MemorizeDpPage({ onBack }: MemorizeDpPageProps) {
  const runtime = useAppRuntime();
  const state = useMemorizeDpState();
  const [activeIndex, setActiveIndex] = useState(() => {
    const restoredDeck = buildDeck(state.notes);
    return indexForCardId(restoredDeck, routeCardId().cardId, state.lastCardId);
  });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const swipeStart = useRef<number | null>(null);
  const skipUrlPush = useRef(true);

  const deck = useMemo<DpMemoryCard[]>(() => buildDeck(state.notes), [state.notes]);
  const activeCard = deck[activeIndex] ?? deck[0];
  const deckRef = useRef(deck);
  deckRef.current = deck;

  // Reads the deck through a ref: having `deck` in the deps meant adding a note
  // re-ran this against the URL of the *previous* card, snapping the selection
  // back before the push effect could update the URL.
  useAppUrlSync(() => {
    const route = routeCardId();
    if (route.invalid) {
      replaceAppUrl(dpBasePath());
      return;
    }
    if (!route.cardId) return;
    setActiveIndex((current) => {
      const nextIndex = deckRef.current.findIndex(({ id }) => id === route.cardId);
      return nextIndex >= 0 ? nextIndex : current;
    });
  });

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, deck.length - 1)));
  }, [deck.length]);

  useEffect(() => {
    if (skipUrlPush.current) {
      skipUrlPush.current = false;
      return;
    }
    if (!activeCard) return;
    const route = routeCardId();
    if (route.cardId === activeCard.id) return;
    pushAppUrl(cardPath(activeCard.id));
  }, [activeCard]);

  useEffect(() => {
    if (activeCard) setMemorizeDpLastCard(runtime, activeCard.id);
  }, [activeCard, runtime]);

  const move = useCallback(
    (offset: number) => {
      setActiveIndex((current) => (current + offset + deck.length) % deck.length);
    },
    [deck.length],
  );

  const jumpToFamily = useCallback(
    (familyId: DpMemoryFamilyId) => {
      const index = deck.findIndex(
        (card) => card.kind === 'problem' && card.problem.family === familyId,
      );
      if (index >= 0) setActiveIndex(index);
    },
    [deck],
  );

  const handlePointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    swipeStart.current = event.clientX;
  }, []);

  const handlePointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (swipeStart.current === null) return;
      const distance = event.clientX - swipeStart.current;
      swipeStart.current = null;
      if (Math.abs(distance) >= 48) move(distance < 0 ? 1 : -1);
    },
    [move],
  );

  const handleDeckKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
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
      const next = addMemorizeDpNote(runtime, { title, body });
      if (next.notes.length === state.notes.length) {
        if (state.notes.length >= MAX_NOTES) {
          setSaveMessage(
            `Deck is full — remove a personal card to add another (${MAX_NOTES} max).`,
          );
        }
        return;
      }
      setActiveIndex(DP_MEMORY_PROBLEMS.length + next.notes.length - 1);
      setTitle('');
      setBody('');
      setSaveMessage('Your DP memory card is now at the end of the deck.');
    },
    [body, runtime, state.notes.length, title],
  );

  const removeNote = useCallback(
    (noteId: string) => {
      const next = removeMemorizeDpNote(runtime, noteId);
      setActiveIndex((current) =>
        Math.min(current, Math.max(0, DP_MEMORY_PROBLEMS.length + next.notes.length - 1)),
      );
      setSaveMessage('Personal DP memory card removed.');
    },
    [runtime],
  );

  if (!activeCard) return null;

  return (
    <div className="memorize-dp-page" data-testid="memorize-dp-page">
      <header className="memorize-dp-page__masthead">
        <button tabIndex={0} className="memorize-dp-page__back" type="button" onClick={onBack}>
          <ArrowLeftIcon size={16} /> All experiments
        </button>
        <div className="memorize-dp-page__title-row">
          <div>
            <p>Experiments / mnemonic canvas</p>
            <h1>Memorize DP</h1>
            <span>
              A swipeable memory hub for turning dynamic-programming ideas into durable instincts.
            </span>
          </div>
          <div className="memorize-dp-page__signal">
            <SparklesIcon size={17} aria-hidden="true" />
            <span>16 canonical patterns · {state.notes.length} yours</span>
          </div>
        </div>
      </header>

      <section className="dp-primer" aria-label="Dynamic programming recall sequence">
        <div className="dp-primer__intro">
          <BookOpenCheckIcon size={20} aria-hidden="true" />
          <div>
            <span>One rule for every card</span>
            <strong>State → transition → base → order</strong>
          </div>
        </div>
        <ol>
          <li>
            <b>01</b>
            <span>Name the smallest subproblem.</span>
          </li>
          <li>
            <b>02</b>
            <span>Reuse smaller solved answers.</span>
          </li>
          <li>
            <b>03</b>
            <span>Seed the truth you already know.</span>
          </li>
          <li>
            <b>04</b>
            <span>Fill only after dependencies exist.</span>
          </li>
        </ol>
      </section>

      <nav className="dp-family-nav" aria-label="Jump to DP memory district">
        {DP_MEMORY_FAMILIES.map((family, index) => {
          const active = activeCard.kind === 'problem' && activeCard.problem.family === family.id;
          return (
            <button
              tabIndex={0}
              key={family.id}
              type="button"
              data-active={active || undefined}
              data-accent={family.accent}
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
        aria-label="Dynamic programming memory deck"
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
          <span>{activeCard.kind === 'problem' ? 'Algorithm memory' : 'Your memory'}</span>
          <strong aria-live="polite">
            Card {activeIndex + 1} of {deck.length}
          </strong>
        </div>
        {activeCard.kind === 'problem' ? (
          <ProblemCard card={activeCard} position={activeIndex + 1} total={deck.length} />
        ) : (
          <PersonalCard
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
            aria-label="Previous DP memory card"
            onClick={() => move(-1)}
          >
            <ChevronLeftIcon size={19} />
          </button>
          <div className="dp-memory-deck__progress" aria-hidden="true">
            <span style={{ width: `${((activeIndex + 1) / deck.length) * 100}%` }} />
          </div>
          <button
            tabIndex={0}
            type="button"
            aria-label="Next DP memory card"
            onClick={() => move(1)}
          >
            <ChevronRightIcon size={19} />
          </button>
        </div>
        <p className="dp-memory-deck__gesture">
          <ArrowLeftIcon size={14} /> Swipe, tap, or use arrow keys <ArrowRightIcon size={14} />
        </p>
      </section>

      <DpCharacterScene
        problemId={activeCard.kind === 'problem' ? activeCard.problem.id : null}
        title={activeCard.kind === 'problem' ? activeCard.problem.title : activeCard.note.title}
      />

      <form className="dp-memory-composer" onSubmit={addNote}>
        <div className="dp-memory-composer__heading">
          <PlusIcon size={21} aria-hidden="true" />
          <div>
            <p>Make the canvas yours</p>
            <h2>Add a personal DP card</h2>
          </div>
          <span>Saved on this device</span>
        </div>
        <div className="dp-memory-composer__fields">
          <label>
            <span>Anchor name</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={72}
              placeholder="e.g. My bug detector"
              required
            />
          </label>
          <label>
            <span>What should future-you remember?</span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={720}
              placeholder="A phrase, tiny example, visual cue, or a mistake worth never repeating."
              rows={3}
              required
            />
          </label>
        </div>
        <footer>
          <span aria-live="polite">{saveMessage}</span>
          <button tabIndex={0} type="submit">
            <PlusIcon size={16} /> Add to my deck
          </button>
        </footer>
      </form>
    </div>
  );
}
