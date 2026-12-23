import {
  ArrowRightIcon,
  CircleAlertIcon,
  Clock3Icon,
  PlayIcon,
  SparklesIcon,
  TargetIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { ARRAY_MEMORY_FAMILIES, getArrayMemoryProblemsByFamily } from '@/content/memorizeArrayData';
import { CanvasIntro, type MemorizeArrayCanvasesProps } from './MemorizeArrayCanvasShared';
import { landmarkReviewState, reviewSummaryFor } from './memorizeArrayCanvasModel';

export function ReviewCanvas(props: MemorizeArrayCanvasesProps) {
  const { srsCards, proficiencyFor, bandFor, onStartReview } = props;
  const now = Date.now();
  const { rows, totals: all } = reviewSummaryFor(srsCards, proficiencyFor, bandFor, now);

  return (
    <div className="memory-canvas memory-canvas--review">
      <CanvasIntro
        eyebrow="Canvas 09 · mastery control room"
        title="Review what is due, weak, or unseen"
        description="This is a view over your existing mastery and FSRS data, not a second progress system."
        action={
          <button
            tabIndex={0}
            type="button"
            className="memory-primary-action"
            onClick={() => onStartReview()}
          >
            <PlayIcon size={16} /> Start focused review
          </button>
        }
      />
      <div className="memory-review-summary">
        <article>
          <Clock3Icon size={18} />
          <span>Due now</span>
          <strong>{all.due}</strong>
        </article>
        <article>
          <CircleAlertIcon size={18} />
          <span>Weak</span>
          <strong>{all.weak}</strong>
        </article>
        <article>
          <SparklesIcon size={18} />
          <span>Unseen</span>
          <strong>{all.unseen}</strong>
        </article>
        <article>
          <TargetIcon size={18} />
          <span>Strong</span>
          <strong>{all.strong}</strong>
        </article>
      </div>
      <div className="memory-review-matrix" role="table" aria-label="Array mastery by family">
        <div role="row" className="memory-review-matrix__head">
          <span role="columnheader">Memory district</span>
          <span role="columnheader">Due</span>
          <span role="columnheader">Weak</span>
          <span role="columnheader">Unseen</span>
          <span role="columnheader">Strong</span>
          <span role="columnheader">Session</span>
        </div>
        {rows.map((row) => (
          <div key={row.family.id} role="row">
            <span role="cell">
              <strong>{row.family.title}</strong>
              <small>{countLabel(row.entries.length, 'problem')}</small>
            </span>
            <span role="cell" data-label="Due">
              {row.due}
            </span>
            <span role="cell" data-label="Weak">
              {row.weak}
            </span>
            <span role="cell" data-label="Unseen">
              {row.unseen}
            </span>
            <span role="cell" data-label="Strong">
              {row.strong}
            </span>
            <span role="cell" data-label="Session">
              <button
                tabIndex={0}
                type="button"
                onClick={() => onStartReview(row.entries.map(({ id }) => id))}
              >
                Focus <ArrowRightIcon size={14} />
              </button>
            </span>
          </div>
        ))}
      </div>
      <div className="memory-review-landmarks">
        {ARRAY_MEMORY_FAMILIES.map((family) => (
          <section key={family.id}>
            <h3>{family.title}</h3>
            <div>
              {getArrayMemoryProblemsByFamily(family.id).map((problem) => {
                const card = srsCards[problem.id];
                const rawProficiency = proficiencyFor(problem.id);
                const proficiency = Math.round(rawProficiency * 100);
                const state = landmarkReviewState(card, rawProficiency, now);
                return (
                  <button
                    tabIndex={0}
                    key={problem.id}
                    type="button"
                    data-state={state}
                    onClick={() => onStartReview([problem.id])}
                  >
                    <span>{problem.title}</span>
                    <small>
                      {state} · {proficiency}%
                    </small>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
