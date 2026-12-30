import { CheckCircle2Icon, MicroscopeIcon, TriangleAlertIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import type { SolutionReview } from '@/lib/codeanalysis';
import { approachesDiffer } from '@/lib/codeanalysis';
import {
  APPROACH_COMPARISON,
  BLOCKER_NOTE,
  CONFIDENCE_NOTE,
  NO_OBSERVATIONS,
  REVIEW_SUBTITLE,
  REVIEW_TITLE,
  UNVERIFIED_RUN_NOTE,
} from './reviewCopy';
import './solution-review.css';

/** Renders `\`x\`` spans in a detail string as inline code without dangerouslySetInnerHTML. */
function withInlineCode(detail: string): ReactNode[] {
  return detail
    .split(/(`[^`]+`)/)
    .map((part, index) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
        <code key={index}>{part.slice(1, -1)}</code>
      ) : (
        <span key={index}>{part}</span>
      ),
    );
}

function Read({ term, value, note }: { term: string; value: string; note?: string | undefined }) {
  return (
    <div className="solution-review__read">
      <dt>{term}</dt>
      <dd>{value}</dd>
      {note ? <small>{note}</small> : null}
    </div>
  );
}

export interface SolutionReviewCardProps {
  review: SolutionReview;
  /** Whether the canonical suite passed against the source being reviewed. */
  runPassed: boolean;
  onRefresh?: (() => void) | undefined;
  onShowAccepted?: (() => void) | undefined;
}

const TARGET_NOTES = {
  matches: 'The estimate matches the target.',
  above: 'The estimate grows faster than the target.',
  below: 'The estimate grows more slowly than the target.',
  unknown: 'No estimate available for comparison.',
};

function reviewSummary(review: SolutionReview): string {
  const lines = [
    `Estimated time: ${review.complexity.label ?? 'Not estimated'}`,
    `Approach: ${review.approach.label}`,
  ];
  if (review.target) lines.push(`Published target: ${review.target.raw}`);
  for (const note of review.observations) {
    const location = note.line === undefined ? '' : `Line ${note.line} · `;
    lines.push(`${location}${note.title} — ${note.detail}`);
  }
  return lines.join('\n');
}

/**
 * Post-accept review of the learner's own solution.
 *
 * Presentational and pure: everything shown is derived by `@/lib/codeanalysis`
 * from the source text, so this component's whole job is to keep the framing
 * honest — the estimate is labelled an estimate, a refusal explains itself, and
 * an empty note list is rendered as a real answer rather than padded out.
 */
export function SolutionReviewCard({
  review,
  runPassed,
  onRefresh,
  onShowAccepted,
}: SolutionReviewCardProps) {
  // The card is mountable more than once per page (Reflect stage and the run
  // results pane), so the heading it is labelled by cannot own a fixed DOM id.
  const titleId = useId();
  const { copied, copy, reset } = useCopyFeedback();
  const [copyFailed, setCopyFailed] = useState(false);
  const copyReview = async () => {
    reset();
    setCopyFailed(!(await copy(reviewSummary(review))));
  };
  const { complexity, approach, referenceApproach, referenceApproachLabel, target } = review;
  const differs = approachesDiffer(approach, referenceApproach);
  // "Same family as yours" is a claim, so it needs both sides classified. An
  // unclassified reference gets no comparison note rather than a guess.
  const comparable =
    referenceApproach !== null &&
    referenceApproach.kind !== 'unclassified' &&
    approach.kind !== 'unclassified';
  const referenceName =
    referenceApproachLabel ??
    (referenceApproach && referenceApproach.kind !== 'unclassified'
      ? referenceApproach.label
      : null);
  const comparisonNote = !comparable
    ? undefined
    : differs && APPROACH_COMPARISON[approach.kind]
      ? `Different from yours — ${APPROACH_COMPARISON[approach.kind]}.`
      : 'The same family as yours.';

  return (
    <section className="solution-review" aria-labelledby={titleId}>
      <div className="solution-review__head">
        <h3 id={titleId}>
          <MicroscopeIcon aria-hidden="true" />
          {REVIEW_TITLE}
        </h3>
        <p>{REVIEW_SUBTITLE}</p>
      </div>

      <dl className="solution-review__reads">
        <Read
          term="Estimated time"
          value={complexity.label ?? 'Not estimated'}
          note={
            complexity.label
              ? `${complexity.basis}. ${CONFIDENCE_NOTE[complexity.confidence]}`
              : complexity.blockedBy
                ? BLOCKER_NOTE[complexity.blockedBy]
                : undefined
          }
        />
        {target ? (
          <Read term="Published target" value={target.raw} note={TARGET_NOTES[target.verdict]} />
        ) : null}
        <Read
          term="Your approach"
          value={approach.label}
          note={
            approach.structures.length > 0 ? `Using ${approach.structures.join(', ')}.` : undefined
          }
        />
        {referenceName ? (
          <Read term="Reference approach" value={referenceName} note={comparisonNote} />
        ) : null}
      </dl>

      {review.observations.length > 0 ? (
        <ul className="solution-review__notes">
          {review.observations.map((observation) => (
            <li
              key={observation.id}
              className="solution-review__note"
              data-severity={observation.severity}
            >
              <strong>
                {observation.severity === 'good' ? (
                  <CheckCircle2Icon aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <TriangleAlertIcon aria-hidden="true" className="h-4 w-4" />
                )}{' '}
                {withInlineCode(observation.title)}
              </strong>
              <p>{withInlineCode(observation.detail)}</p>
              {observation.line !== undefined ? (
                <span className="solution-review__line">Line {observation.line}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="solution-review__quiet">{NO_OBSERVATIONS}</p>
      )}

      <div className="solution-review__footer">
        <small>{runPassed ? 'This source passed the full test suite.' : UNVERIFIED_RUN_NOTE}</small>
        {onShowAccepted ? (
          <button
            tabIndex={0}
            type="button"
            className="solution-review__refresh"
            onClick={onShowAccepted}
          >
            Review accepted code
          </button>
        ) : null}
        {onRefresh ? (
          <button
            tabIndex={0}
            type="button"
            className="solution-review__refresh"
            onClick={onRefresh}
          >
            Re-read my code
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="solution-review__refresh"
          onClick={() => void copyReview()}
        >
          {copied ? 'Copied' : 'Copy review'}
        </button>
        {copyFailed ? <small role="alert">Could not copy the review.</small> : null}
      </div>
    </section>
  );
}
