import { useCallback, useId, useState } from 'react';
import { LayersIcon } from 'lucide-react';
import {
  usePlatformHost,
  type CourseStudyEncyclopediaCard,
  type CourseStudyFlashcard,
  type CourseStudyKitInfo,
} from '@linearbits/sdk';
import { Badge, Button, cn, EmptyState, useModuleScreen } from '@linearbits/sdk/ui';
import { FieldSelect, PrefSwitch } from './controls';
import { countOf } from './format';
import { Toolbar, useHeadingLevel, usePref } from './layout';
import { ReviewSession, type StudyCard } from './ReviewSession';
import { NotReady } from './studyUi';
import { useLoad } from './useLoad';

type DeckChoice = 'course' | 'encyclopedia';

const SESSION_STATS_KEY = 'pref.session-stats';

const fromCourse = (cards: readonly CourseStudyFlashcard[]): readonly StudyCard[] =>
  cards.map((card) => ({
    id: card.id,
    front: card.front,
    back: card.back,
    hint: card.hint,
    tags: [card.topicTitle, card.category],
  }));

const fromEncyclopedia = (cards: readonly CourseStudyEncyclopediaCard[]): readonly StudyCard[] =>
  cards.map((card) => ({
    id: card.id,
    front: card.front,
    back: card.back,
    tags: [card.entryName, card.cardType],
    link: { path: card.path, label: `${card.entryName} in the Tech Encyclopedia` },
  }));

export function FlashcardsView({ kit }: { readonly kit: CourseStudyKitInfo }) {
  const { courseStudy } = usePlatformHost();
  const onModulePage = useModuleScreen() !== null;
  const Heading = `h${useHeadingLevel(3)}` as const;
  const [deck, setDeck] = useState<DeckChoice>('course');
  const [showStats, setShowStats] = usePref(SESSION_STATS_KEY, true);
  const deckId = useId();
  const loadCourse = useCallback(
    () => courseStudy.load(kit.id, 'flashcards').then(fromCourse),
    [courseStudy, kit.id],
  );
  const loadEncyclopedia = useCallback(
    () => courseStudy.loadEncyclopediaDeck().then(fromEncyclopedia),
    [courseStudy],
  );
  const [cards, retry] = useLoad(deck === 'course' ? loadCourse : loadEncyclopedia);

  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden border border-edge bg-panel text-ink',
        onModulePage ? 'rounded-2xl shadow-xs' : 'rounded-xl',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge/80 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 space-y-0.5">
          <Heading
            className={cn(
              'font-semibold leading-snug tracking-[-0.015em] text-ink',
              onModulePage ? 'text-[17px]' : 'text-[15px]',
            )}
          >
            Flashcards
          </Heading>
          <p className="max-w-[74ch] text-xs leading-relaxed text-ink3">
            Spaced repetition: a card you know comes back after a longer gap each time, up to a
            month; a card you miss comes back this session.
          </p>
        </div>
        {cards.status === 'ready' ? (
          <Badge className="tabular-nums">{countOf(cards.data.length, 'card')}</Badge>
        ) : null}
      </header>

      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <Toolbar
          label="Flashcard options"
          start={
            <FieldSelect
              id={deckId}
              label="Deck"
              value={deck}
              options={[
                { value: 'course', label: `${kit.title} flashcards` },
                { value: 'encyclopedia', label: 'Tech Encyclopedia flashcards' },
              ]}
              onChange={(event) =>
                setDeck(event.target.value === 'encyclopedia' ? 'encyclopedia' : 'course')
              }
              wrapperClassName="w-full max-w-xs"
            />
          }
          end={<PrefSwitch label="Session stats" checked={showStats} onChange={setShowStats} />}
        />

        {cards.status !== 'ready' ? (
          <NotReady loaded={cards} what="flashcards" onRetry={retry} />
        ) : cards.data.length === 0 ? (
          <EmptyState
            icon={<LayersIcon />}
            title="This deck has no cards"
            hint={
              deck === 'course'
                ? 'This course pack exports no flashcards yet. Try the Tech Encyclopedia deck.'
                : 'The Tech Encyclopedia has no flashcards yet. Try the course deck.'
            }
            action={
              <Button
                size="sm"
                onClick={() => {
                  setDeck(deck === 'course' ? 'encyclopedia' : 'course');
                  document.getElementById(deckId)?.focus();
                }}
              >
                {deck === 'course' ? 'Open the Tech Encyclopedia deck' : 'Open the course deck'}
              </Button>
            }
          />
        ) : (
          <ReviewSession
            key={deck}
            storageKey={deck === 'course' ? `srs.kit.${kit.id}` : 'srs.encyclopedia'}
            cards={cards.data}
            showStats={showStats}
            keys={onModulePage}
          />
        )}
      </div>
    </section>
  );
}
