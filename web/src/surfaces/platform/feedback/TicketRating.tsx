import { useId, useState } from 'react';
import { Loader2Icon, StarIcon } from 'lucide-react';
import { rateMyFeedback, type FeedbackRecord } from '@linearbits/shared/feedback';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

const CSAT_LABELS = ['Very poor', 'Poor', 'Okay', 'Good', 'Great'] as const;

function csatLabel(score: number): string {
  return CSAT_LABELS[score - 1] ?? '';
}

/**
 * "How did we handle this?" on a closed ticket. A score alone is a complete
 * answer; the comment is there for the people who have more to say.
 */
export function TicketRating({
  record,
  onRated,
}: {
  record: FeedbackRecord;
  onRated: (patch: Pick<FeedbackRecord, 'csat' | 'csatComment' | 'csatAt'>) => void;
}) {
  const rated = typeof record.csat === 'number' && record.csat >= 1;
  const [editing, setEditing] = useState(!rated);
  const [score, setScore] = useState(rated ? (record.csat ?? 0) : 0);
  const [comment, setComment] = useState(record.csatComment ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const labelId = useId();

  const submit = async () => {
    if (score < 1 || sending) return;
    setSending(true);
    setError('');
    const res = await rateMyFeedback(record.id, score, comment);
    setSending(false);
    if (!res.ok) {
      setError(
        res.status === 404
          ? 'This request can no longer be rated — it may have been reopened.'
          : humanizeRequestError(res, 'Could not save your rating — please try again'),
      );
      return;
    }
    const trimmed = comment.trim();
    onRated({
      csat: res.data?.csat ?? score,
      ...(res.data?.csatComment !== undefined
        ? { csatComment: res.data.csatComment }
        : trimmed
          ? { csatComment: trimmed }
          : {}),
      csatAt: res.data?.csatAt ?? new Date().toISOString(),
    });
    setEditing(false);
  };

  if (!editing && rated) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-border-muted bg-surface-75 px-3.5 py-2.5 text-sm text-foreground-light shadow-xs">
        <span className="font-semibold text-ink">You rated this</span>
        <span
          className="inline-flex items-center gap-0.5 text-accent"
          role="img"
          aria-label={`${record.csat} out of 5 — ${csatLabel(record.csat ?? 0)}`}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <StarIcon
              key={n}
              className="h-3.5 w-3.5 transition-transform"
              aria-hidden="true"
              fill={n <= (record.csat ?? 0) ? 'currentColor' : 'none'}
            />
          ))}
        </span>
        {record.csatComment?.trim() ? (
          <span className="basis-full whitespace-pre-wrap text-xs text-ink3">
            “{record.csatComment.trim()}”
          </span>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="ml-auto text-xs font-semibold text-ink3 underline underline-offset-2 transition-all hover:text-accent active:scale-95"
          onClick={() => {
            setScore(record.csat ?? 0);
            setComment(record.csatComment ?? '');
            setEditing(true);
          }}
        >
          Change rating
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2.5 rounded-md border border-border-muted bg-surface-75 px-3.5 py-3 shadow-xs">
      <p id={labelId} className="text-sm font-semibold text-ink">
        How did we handle this?
      </p>
      <div
        className="flex flex-wrap items-center gap-1"
        role="radiogroup"
        aria-labelledby={labelId}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={score === n}
            aria-label={`${n} out of 5 — ${csatLabel(n)}`}
            title={csatLabel(n)}
            tabIndex={score === n || (score === 0 && n === 1) ? 0 : -1}
            className={cn(
              'grid size-8 place-items-center rounded-md transition-colors hover:bg-panel2 hover:text-accent pointer-coarse:size-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
              n <= score ? 'text-accent' : 'text-ink3',
            )}
            onClick={() => setScore(n)}
            onKeyDown={(event) => {
              const delta =
                event.key === 'ArrowRight' || event.key === 'ArrowUp'
                  ? 1
                  : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
                    ? -1
                    : 0;
              if (!delta) return;
              event.preventDefault();
              const next = Math.min(5, Math.max(1, (score || n) + delta));
              setScore(next);
              const group = event.currentTarget.parentElement;
              group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next - 1]?.focus();
            }}
          >
            <StarIcon
              className="h-5 w-5 transition-transform"
              aria-hidden="true"
              fill={n <= score ? 'currentColor' : 'none'}
            />
          </button>
        ))}
        {score > 0 ? (
          <span className={cn('ml-1 text-ink3', chromeText.tight)} aria-live="polite">
            {csatLabel(score)}
          </span>
        ) : null}
      </div>
      {score > 0 ? (
        <>
          <textarea
            aria-label="Anything we could have done better? (optional)"
            className="min-h-12 w-full resize-y rounded-md border border-border-control bg-field px-3 py-2 text-sm text-ink outline-none transition-all duration-150 focus:border-border-brand focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
            value={comment}
            disabled={sending}
            maxLength={1000}
            placeholder="Anything we could have done better? (optional)"
            onChange={(e) => setComment(e.target.value)}
          />
          {error ? (
            <p className="text-xs text-bad" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            {rated ? (
              <button
                tabIndex={sending ? -1 : 0}
                type="button"
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-foreground-lighter transition-all hover:text-ink active:scale-[0.97]"
                disabled={sending}
                onClick={() => {
                  setError('');
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            ) : null}
            <button
              tabIndex={sending ? -1 : 0}
              type="button"
              className="inline-flex items-center gap-1.5 rounded-md border border-border-control bg-control px-3 py-1.5 text-xs font-semibold text-ink transition-all hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.97] disabled:opacity-50"
              disabled={sending}
              onClick={() => void submit()}
            >
              {sending ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              {rated ? 'Update rating' : 'Send rating'}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
