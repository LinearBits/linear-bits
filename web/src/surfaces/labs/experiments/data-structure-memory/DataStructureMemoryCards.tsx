import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRightIcon, BookOpenCheckIcon, PenLineIcon, PlusIcon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import type { DataStructureMemoryFamilySpec } from '@/content/dataStructureMemoryHubSpecs';
import type { MasteryBand } from '@/lib/mastery/proficiency';
import type { DataStructureMemoryHubCard } from '@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub';
import { DataStructureMemoryScene } from '@/surfaces/learning/learn/memory-scenes/DataStructureMemoryScene';
import type { DataStructureMemorySceneModel } from '@/surfaces/learning/learn/memory-scenes/dataStructureMemoryVisualRegistry';
import {
  PersonalMemoryCard as SharedPersonalMemoryCard,
  paddedIndex,
} from '../hub/PersonalMemoryCard';
import type {
  DataStructureMemoryHubNote,
  DataStructureMemoryRecallLevel,
  DataStructureMemoryRecallMark,
} from './dataStructureMemoryHubState';
import type { MemoryGuideStepId } from './MemoryGuideRail';
import { PencilRing } from './PencilRing';

export type MemoryDeckCard =
  | { kind: 'problem'; id: string; problem: DataStructureMemoryHubCard }
  | { kind: 'note'; id: string; note: DataStructureMemoryHubNote };

export function problemCard(problem: DataStructureMemoryHubCard): MemoryDeckCard {
  return { kind: 'problem', id: problem.id, problem };
}

export function noteCard(note: DataStructureMemoryHubNote): MemoryDeckCard {
  return { kind: 'note', id: `note:${note.id}`, note };
}

const RECALL_LABELS: Record<DataStructureMemoryRecallLevel, string> = {
  'needs-work': 'Needs work',
  learning: 'Learning',
  solid: 'Solid',
};

function recallLabel(mark: DataStructureMemoryRecallMark | undefined): string {
  return mark ? RECALL_LABELS[mark.level] : 'Not checked';
}

export function ProblemMemoryCard({
  card,
  family,
  familyPosition,
  sceneKind,
  sceneModel,
  guideEnabled,
  guideStep,
  masteryBand,
  proficiency,
  recallMark,
  position,
  total,
  onRate,
  onOpenProblem,
}: {
  card: Extract<MemoryDeckCard, { kind: 'problem' }>;
  family: DataStructureMemoryFamilySpec;
  familyPosition: number;
  sceneKind: Parameters<typeof DataStructureMemoryScene>[0]['kind'];
  sceneModel: DataStructureMemorySceneModel;
  guideEnabled: boolean;
  guideStep: MemoryGuideStepId;
  masteryBand: MasteryBand;
  proficiency: number;
  recallMark: DataStructureMemoryRecallMark | undefined;
  position: number;
  total: number;
  onRate: (level: DataStructureMemoryRecallLevel) => void;
  onOpenProblem: (itemId: string) => void;
}) {
  const { problem } = card;
  const sceneAccent = `var(--dp-${family.accent})`;

  return (
    <article
      className="dp-hub-card dp-hub-card--problem"
      data-data-structure-memory-card={problem.id}
    >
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
          {familyPosition}
        </div>
      </header>

      <div className="dp-hub-card__hero">
        <figure className="dp-hub-card__scene">
          <DataStructureMemoryScene
            kind={sceneKind}
            title={problem.title}
            accent={sceneAccent}
            model={sceneModel}
            guided={guideEnabled && guideStep === 'anchor'}
          />
          <figcaption>{problem.anchor}</figcaption>
        </figure>
        <div className="dp-hub-card__recognition">
          <div
            className="data-memory-guide-target data-memory-guide-target--cue"
            data-guide-active={guideEnabled && guideStep === 'cue' ? 'true' : undefined}
            data-guide-target="cue"
          >
            <PencilRing active={guideEnabled && guideStep === 'cue'} accent={sceneAccent} />
            <span>See this</span>
            <h2>{problem.title}</h2>
            <p>{problem.recognitionCue}</p>
          </div>
          <div className="data-memory-card-signals" aria-label={`${problem.title} memory status`}>
            <span data-recall={recallMark?.level ?? 'new'}>Canvas · {recallLabel(recallMark)}</span>
            <span>
              Learn · {masteryBand} · {Math.round(proficiency * 100)}%
            </span>
            <span>
              {recallMark ? countLabel(recallMark.attempts, 'check') : 'No self-check yet'}
            </span>
          </div>
          <div
            className="dp-hub-card__signature data-memory-guide-target"
            data-guide-active={guideEnabled && guideStep === 'invariant' ? 'true' : undefined}
            data-guide-target="invariant"
          >
            <PencilRing active={guideEnabled && guideStep === 'invariant'} accent={sceneAccent} />
            <BookOpenCheckIcon size={16} aria-hidden="true" />
            <div>
              <strong>Invariant</strong>
              <span>{problem.invariant}</span>
            </div>
          </div>
        </div>
      </div>

      <section
        className="dp-hub-card__recipe data-memory-guide-target data-memory-guide-target--moves"
        aria-label={`${problem.title} recall recipe`}
        data-guide-active={guideEnabled && guideStep === 'moves' ? 'true' : undefined}
        data-guide-target="moves"
      >
        {problem.moves.map((move, index) => (
          <div
            className={`dp-hub-card__recipe-step dp-hub-card__recipe-step--${['state', 'transition', 'base'][index]}`}
            key={move}
          >
            <span>{paddedIndex(index + 1)} · Move</span>
            <p>{move}</p>
          </div>
        ))}
        <div className="dp-hub-card__recipe-step dp-hub-card__recipe-step--order">
          <span>04 · Anchor</span>
          <div
            className="data-memory-guide-target data-memory-guide-target--anchor"
            data-guide-active={guideEnabled && guideStep === 'anchor' ? 'true' : undefined}
            data-guide-target="anchor"
          >
            <PencilRing active={guideEnabled && guideStep === 'anchor'} accent={sceneAccent} />
            <p>{problem.anchor}</p>
          </div>
        </div>
        <PencilRing active={guideEnabled && guideStep === 'moves'} accent={sceneAccent} />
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
        <div className="data-memory-card-actions">
          <div className="dp-hub-card__complexity">{problem.complexity}</div>
          <button tabIndex={0} type="button" onClick={() => onOpenProblem(problem.id)}>
            Open in Studio <ArrowRightIcon size={15} />
          </button>
          <div
            className="data-memory-card-actions__recall"
            role="group"
            aria-label="Canvas recall signal"
          >
            {(
              [
                ['needs-work', 'Needs work'],
                ['learning', 'Learning'],
                ['solid', 'Solid'],
              ] as const
            ).map(([level, label]) => (
              <button
                tabIndex={0}
                key={level}
                type="button"
                data-level={level}
                aria-label={`${label} recall`}
                aria-pressed={recallMark?.level === level}
                onClick={() => onRate(level)}
              >
                {label}
              </button>
            ))}
          </div>
          <small aria-live="polite">
            {recallMark
              ? `${recallLabel(recallMark)} · ${recallMark.attempts} ${
                  recallMark.attempts === 1 ? 'check' : 'checks'
                }`
              : 'Self-check this card'}
          </small>
        </div>
      </footer>
    </article>
  );
}

export function PersonalMemoryCard({
  card,
  contextTitle,
  familyTitle,
  position,
  total,
  onEdit,
  onRemove,
}: {
  card: Extract<MemoryDeckCard, { kind: 'note' }>;
  contextTitle: string | undefined;
  familyTitle: string | undefined;
  position: number;
  total: number;
  onEdit: (note: DataStructureMemoryHubNote) => void;
  onRemove: (noteId: string) => void;
}) {
  const linked = [contextTitle, familyTitle].filter(Boolean).join(' · ');
  return (
    <SharedPersonalMemoryCard
      noteId={card.note.id}
      title={card.note.title}
      body={card.note.body}
      position={position}
      total={total}
      cardAttr="data-data-structure-memory-card"
      cardId={card.id}
      hint="Use this as a bridge: a phrase, a bug you once hit, or a visual that makes the pattern click."
      {...(linked ? { subline: `Linked to ${linked}` } : {})}
      onEdit={() => onEdit(card.note)}
      onRemove={onRemove}
    />
  );
}

export function DataStructureStoryCard({
  problem,
  family,
  sceneKind,
  sceneModel,
}: {
  problem: DataStructureMemoryHubCard;
  family: DataStructureMemoryFamilySpec;
  sceneKind: Parameters<typeof DataStructureMemoryScene>[0]['kind'];
  sceneModel: DataStructureMemorySceneModel;
}) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [problem.id]);

  return (
    <button
      tabIndex={0}
      type="button"
      className="dp-character-scene-card data-memory-story-card"
      data-accent={family.accent}
      data-beat={revealed ? 'twist' : 'setup'}
      aria-label={`${problem.title}: ${problem.story} Activate to reveal the visual memory anchor.`}
      aria-pressed={revealed}
      onClick={() => setRevealed((current) => !current)}
    >
      <span className="data-memory-story-card__copy">
        <span>Memory scene · {family.title}</span>
        <strong>{problem.story}</strong>
        <small>{revealed ? problem.anchor : 'Tap to reveal the anchor'}</small>
      </span>
      <DataStructureMemoryScene
        kind={sceneKind}
        title={problem.title}
        accent="#11151b"
        className="data-structure-memory-scene--paper"
        model={sceneModel}
        decorative
      />
      <span className="dp-character-scene-card__caption">
        {revealed ? 'Anchor revealed' : 'Reveal anchor'}
      </span>
      <span className="dp-character-scene-card__announcement" aria-live="polite">
        {revealed ? `Visual anchor: ${problem.anchor}` : 'Visual anchor hidden.'}
      </span>
    </button>
  );
}

export function DataStructureNoteComposer({
  structureName,
  editingNoteId,
  activeProblemTitle,
  title,
  body,
  saveMessage,
  onTitleChange,
  onBodyChange,
  onSubmit,
  onCancelEdit,
}: {
  structureName: string;
  editingNoteId: string | null;
  activeProblemTitle: string | undefined;
  title: string;
  body: string;
  saveMessage: string;
  onTitleChange: (value: string) => void;
  onBodyChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancelEdit: () => void;
}) {
  return (
    <form className="dp-memory-composer" onSubmit={onSubmit}>
      <div className="dp-memory-composer__heading">
        <PlusIcon size={21} aria-hidden="true" />
        <div>
          <p>{editingNoteId ? 'Refine your memory' : 'Make the canvas yours'}</p>
          <h2>
            {editingNoteId ? 'Edit personal memory card' : `Add a personal ${structureName} card`}
          </h2>
        </div>
        <span>
          {editingNoteId
            ? 'Changes stay on this device'
            : activeProblemTitle
              ? `Linked to ${activeProblemTitle}`
              : 'Saved on this device'}
        </span>
      </div>
      <div className="dp-memory-composer__fields">
        <label>
          <span>Card title</span>
          <input
            value={title}
            maxLength={72}
            placeholder={`e.g. My ${structureName.toLowerCase()} rule`}
            onChange={(event) => onTitleChange(event.target.value)}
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
            onChange={(event) => onBodyChange(event.target.value)}
            required
          />
        </label>
      </div>
      <footer>
        <span aria-live="polite">{saveMessage}</span>
        <div>
          {editingNoteId ? (
            <button
              tabIndex={0}
              type="button"
              className="data-memory-composer__cancel"
              onClick={onCancelEdit}
            >
              Cancel edit
            </button>
          ) : null}
          <button tabIndex={0} type="submit">
            {editingNoteId ? <PenLineIcon size={16} /> : <PlusIcon size={16} />}
            {editingNoteId ? 'Save changes' : 'Add to deck'}
          </button>
        </div>
      </footer>
    </form>
  );
}
