import { useMemo } from 'react';
import {
  ArrowRightIcon,
  BrainCircuitIcon,
  BookOpenCheckIcon,
  CheckIcon,
  Clock3Icon,
  SparklesIcon,
} from 'lucide-react';
import { Rating } from 'ts-fsrs';
import { problemMemoryCardFor } from '@/content/problemMemoryCards';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import type { Item } from '@/content/types';
import { countLabel } from '@/lib/utils/plural';
import { useMasteryPort } from '@/store/study';
import { useSrsCards } from '@/store/persistence/srs';
import { BriefGuidedHint } from '@/surfaces/learning/panels/problem/BriefGuidedHint';
import { BriefGuidedToggle } from '@/surfaces/learning/panels/problem/BriefGuidedToggle';
import {
  AlgorithmMemoryScene,
  ALGORITHM_MEMORY_SCENE_META,
  type AlgorithmMemoryPhase,
} from '@/surfaces/learning/learn/memory-scenes/AlgorithmMemoryScene';
import { algorithmMemoryCardContent } from '@/surfaces/learning/learn/memory-scenes/algorithmMemoryCards';
import type {
  AlgorithmMemoryDistrict,
  AlgorithmMemoryFamily,
} from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import {
  PersonalMemoryCard as SharedPersonalMemoryCard,
  paddedIndex,
} from '../hub/PersonalMemoryCard';
import {
  AlgorithmMemoryGuidedText,
  AlgorithmMemoryGuideProvider,
  ALGORITHM_MEMORY_GUIDE_POINTS,
} from './AlgorithmMemoryGuidedText';
import type { AlgorithmMemoryNote } from './memoryHubState';

export type ProblemCard = {
  kind: 'problem';
  id: string;
  item: Item;
  district: AlgorithmMemoryDistrict;
};

export type NoteCard = {
  kind: 'note';
  id: string;
  note: AlgorithmMemoryNote;
};

export type MemoryCard = ProblemCard | NoteCard;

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

export function PersonalMemoryCard({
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

export function ProblemMemoryCard({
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
