import {
  CheckCircle2Icon,
  FlagIcon,
  MessageSquareQuoteIcon,
  MicroscopeIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import type { SolutionReview } from '@/lib/codeanalysis';
import { approachesDiffer } from '@/lib/codeanalysis';
import { setProblemConfidence } from '@/store/persistence/problemConfidence';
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
  /** Problem item id, used to flag suboptimal solutions for revisit triage. */
  itemId?: string | undefined;
  onRefresh?: (() => void) | undefined;
  onShowAccepted?: (() => void) | undefined;
}

const TARGET_NOTES = {
  matches: 'The estimate matches the target.',
  above: 'The estimate grows faster than the target.',
  below: 'The estimate grows more slowly than the target.',
  unknown: 'No estimate available for comparison.',
};

function buildInterviewDefenseScript(review: SolutionReview): string | null {
  const time = review.complexity.label;
  const space = review.spaceComplexity;
  if (!time && !space && review.approach.kind === 'unclassified') return null;
  const parts: string[] = [];
  if (review.approach.kind !== 'unclassified') {
    const structPart =
      review.approach.structures.length > 0
        ? ` using ${review.approach.structures.join(' and ')}`
        : '';
    parts.push(
      `I solved this with a ${review.approach.label.toLowerCase()} approach${structPart}.`,
    );
  }
  if (time && space) {
    parts.push(
      `Time complexity is ${time} (${review.complexity.basis.toLowerCase()}) and auxiliary space is ${space}.`,
    );
  } else if (time) {
    parts.push(`Time complexity is ${time} because of ${review.complexity.basis.toLowerCase()}.`);
  } else if (space) {
    parts.push(`Auxiliary space complexity is ${space}.`);
  }
  return parts.join(' ');
}

function reviewSummary(review: SolutionReview): string {
  const lines = [
    `Estimated time: ${review.complexity.label ?? 'Not estimated'}`,
    ...(review.spaceComplexity ? [`Estimated space: ${review.spaceComplexity}`] : []),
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
  itemId,
  onRefresh,
  onShowAccepted,
}: SolutionReviewCardProps) {
  // The card is mountable more than once per page (Reflect stage and the run
  // results pane), so the heading it is labelled by cannot own a fixed DOM id.
  const titleId = useId();
  const { copied, copy, reset } = useCopyFeedback();
  const { copied: scriptCopied, copy: copyScript } = useCopyFeedback();
  const [flaggedRevisit, setFlaggedRevisit] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyReview = async () => {
    reset();
    setCopyFailed(!(await copy(reviewSummary(review))));
  };
  const {
    complexity,
    spaceComplexity,
    approach,
    referenceApproach,
    referenceApproachLabel,
    target,
  } = review;
  const defenseScript = buildInterviewDefenseScript(review);
  const suboptimal = target?.verdict === 'above';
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
        {spaceComplexity ? (
          <Read
            term="Estimated space"
            value={`${spaceComplexity} auxiliary`}
            note="Memory from allocations, structures, or recursion stack."
          />
        ) : null}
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

      {suboptimal ? (
        <div
          data-testid="solution-optimize-nudge"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn/35 bg-warnbg px-3 py-2 text-xs text-ink"
        >
          <span>
            <strong className="text-warn">Interview follow-up:</strong>{' '}
            {`Can you optimize this ${complexity.label ?? 'current'} solution down to ${target.raw}?`}
          </span>
          {itemId ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setProblemConfidence(
                  itemId,
                  'revisit',
                  `Optimize from ${complexity.label ?? 'current'} toward ${target.raw}`,
                );
                setFlaggedRevisit(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-warn/40 bg-panel px-2 py-1 text-xs font-semibold text-warn transition-transform active:scale-[0.98]"
            >
              <FlagIcon className="size-3.5" aria-hidden="true" />
              <span>{flaggedRevisit ? 'Flagged to revisit' : 'Flag to optimize'}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {defenseScript ? (
        <div
          data-testid="solution-defense-script"
          className="mt-2.5 flex flex-wrap items-start justify-between gap-2 rounded-md border border-edge bg-panel2/50 px-3 py-2 text-xs"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <MessageSquareQuoteIcon className="size-3.5 text-accent" aria-hidden="true" />
              How to explain complexity aloud
            </span>
            <p className="m-0 text-ink2">{defenseScript}</p>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copyScript(defenseScript)}
            className="shrink-0 rounded-md border border-edge bg-panel px-2 py-1 text-xs font-medium text-ink2 hover:text-ink"
          >
            {scriptCopied ? 'Copied script' : 'Copy talk-track'}
          </button>
        </div>
      ) : null}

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
