import { useState } from 'react';
import { CheckCircle2Icon, GitMergeIcon, Loader2Icon, SendIcon } from 'lucide-react';
import {
  feedbackScreenshotUrl,
  replyToMyFeedback,
  type FeedbackRecord,
  type FeedbackReply,
} from '@linearbits/shared/feedback';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { TicketProgress } from './TicketProgress';
import { TicketRating } from './TicketRating';

const STATUS_COPY: Record<string, { label: string; tone: string }> = {
  new: { label: 'Received', tone: 'text-ink2' },
  triaged: { label: 'Being looked at', tone: 'text-ink2' },
  planned: { label: 'Planned', tone: 'text-accent' },
  in_progress: { label: 'In progress', tone: 'text-accent' },
  resolved: { label: 'Resolved', tone: 'text-good' },
  declined: { label: 'Not planned', tone: 'text-ink3' },
  duplicate: { label: 'Merged with another report', tone: 'text-ink3' },
};

const TARGET_TYPE_LABELS: Record<string, string> = {
  problem: 'Problem',
  lesson: 'Lesson',
  article: 'Article',
  course: 'Course',
};

function targetTypeLabel(type: string): string {
  return (
    TARGET_TYPE_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1).replace(/[-_]/g, ' ')
  );
}

function statusCopy(status: string) {
  return STATUS_COPY[status] ?? { label: status, tone: 'text-ink2' };
}

function whenLabel(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function ThreadMessage({ reply }: { reply: FeedbackReply }) {
  const fromUs = reply.authorRole === 'operator';
  return (
    <li
      className={cn(
        'rounded-md border px-3.5 py-2.5 text-sm leading-relaxed',
        fromUs ? 'border-border-brand bg-brand-200/30' : 'border-border-muted bg-surface-75',
      )}
    >
      <p className={cn('mb-1 font-semibold text-ink3', chromeText.tight)}>
        {fromUs ? reply.authorName || 'LinearBits' : 'You'} · {whenLabel(reply.createdAt)}
      </p>
      <p className="whitespace-pre-wrap text-ink2">{reply.body}</p>
    </li>
  );
}

/**
 * The capture the reporter attached, shown back to them.
 */
function TicketCapture({ record }: { record: FeedbackRecord }) {
  const [failed, setFailed] = useState(false);
  const url = feedbackScreenshotUrl(record.id);
  if (failed) {
    return <p className={cn('mt-2 text-ink3', chromeText.tight)}>Screenshot could not be loaded</p>;
  }
  return (
    <button
      tabIndex={0}
      type="button"
      className="group mt-2 flex items-center gap-2.5 rounded-md border border-edge bg-panel2/50 p-1.5 pr-3.5 text-left transition-all hover:border-accent/50 active:scale-[0.99]"
      title="Open the screenshot you attached"
      onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
    >
      <img
        src={url}
        alt={`The screenshot you attached to ${record.reference}`}
        loading="lazy"
        className="h-10 w-16 rounded-lg border border-edge/80 object-cover object-top transition-transform duration-150 group-hover:scale-105"
        onError={() => setFailed(true)}
      />
      <span className={cn('text-ink3 transition-colors group-hover:text-ink2', chromeText.tight)}>
        Screenshot you attached
      </span>
    </button>
  );
}

export function TicketCard({
  visible,
  record,
  closed,
  onReplied,
  onRated,
}: {
  record: FeedbackRecord;
  visible: boolean;
  closed: boolean;
  onReplied: (reply: FeedbackReply) => void;
  onRated: (patch: Pick<FeedbackRecord, 'csat' | 'csatComment' | 'csatAt'>) => void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  if (!visible) return null;
  const status = statusCopy(record.status);
  const replies = record.replies ?? [];
  const closedSilently =
    replies.length === 0 && !record.resolution?.trim() && Boolean(record.resolvedAt);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    const res = await replyToMyFeedback(record.id, body);
    setSending(false);
    if (!res.ok) {
      setError(humanizeRequestError(res, 'Could not send — please try again'));
      return;
    }
    setDraft('');
    if (res.data) onReplied(res.data);
  };

  return (
    <li className="min-w-0 rounded-lg border border-border-default bg-surface-100 p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          {record.subject?.trim() || 'Your report'}
        </h3>
        <span
          className={cn(
            'rounded-md border border-border-muted bg-surface-75 px-1.5 py-0.5 font-mono text-[0.6875rem] text-foreground-lighter tracking-tight',
            chromeText.tight,
          )}
        >
          {record.reference}
        </span>
      </header>
      <p className={cn('mt-0.5 text-foreground-lighter', chromeText.tight)}>
        <span className={status.tone}>{status.label}</span> · sent {whenLabel(record.createdAt)}
      </p>
      {record.targetType && record.targetId ? (
        <p className={cn('mt-0.5 text-foreground-lighter', chromeText.tight)}>
          About {targetTypeLabel(record.targetType).toLowerCase()}:{' '}
          <span className="font-semibold text-foreground-light">
            {record.targetLabel?.trim() || record.targetId}
          </span>
        </p>
      ) : null}

      <TicketProgress status={record.status} />

      {record.status === 'duplicate' && record.duplicateOfReference ? (
        <p className="mt-2 flex gap-1.5 rounded-md border border-border-muted bg-surface-75 px-3.5 py-2.5 text-sm text-foreground-light">
          <GitMergeIcon
            className="mt-0.5 h-4 w-4 shrink-0 text-foreground-lighter"
            aria-hidden="true"
          />
          <span>
            Merged into <span className="font-mono">{record.duplicateOfReference}</span> — someone
            reported the same thing, and updates continue there.
          </span>
        </p>
      ) : null}

      <p className="mt-2 whitespace-pre-wrap rounded-md border border-border-muted bg-surface-75 px-3.5 py-2.5 text-sm text-foreground-light">
        {record.message?.trim() || 'No details — page context only.'}
      </p>

      {record.hasScreenshot ? <TicketCapture record={record} /> : null}

      {record.resolution?.trim() ? (
        <p className="mt-2 flex gap-1.5 rounded-md border border-border-brand bg-brand-200/30 px-3.5 py-2.5 text-sm text-foreground-light">
          <CheckCircle2Icon className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden="true" />
          <span className="whitespace-pre-wrap">{record.resolution}</span>
        </p>
      ) : null}

      {replies.length > 0 ? (
        <ul className="mt-3 space-y-2 border-t border-border-muted pt-3">
          {replies.map((reply) => (
            <ThreadMessage key={reply.id} reply={reply} />
          ))}
        </ul>
      ) : closedSilently ? (
        <p className="mt-2 text-xs text-foreground-lighter">
          Closed without a written reply. If that was wrong, say so below — it reopens the thread.
        </p>
      ) : null}

      {closed ? <TicketRating record={record} onRated={onRated} /> : null}

      <div className="mt-3 space-y-2 border-t border-border-muted pt-3">
        <label className="block">
          <span className="sr-only">Add to this request</span>
          {/* readOnly, not disabled: a disabled field drops the keyboard
              focus to the page body mid-send. */}
          <textarea
            className="min-h-16 w-full resize-y rounded-md border border-border-control bg-field px-3 py-2 text-sm text-ink outline-none transition-all duration-150 focus:border-border-brand focus:ring-2 focus:ring-brand-500/20 aria-busy:opacity-60"
            value={draft}
            readOnly={sending}
            aria-busy={sending || undefined}
            maxLength={8000}
            placeholder="Add anything else — this reopens the request if it was closed"
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        {error ? (
          <p role="alert" className="text-xs text-bad">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-control bg-control px-3.5 py-1.5 text-xs font-semibold text-ink transition-all hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.97] disabled:opacity-50"
            disabled={sending || draft.trim().length === 0}
            onClick={() => void send()}
          >
            {sending ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SendIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Send
          </button>
        </div>
      </div>
    </li>
  );
}
