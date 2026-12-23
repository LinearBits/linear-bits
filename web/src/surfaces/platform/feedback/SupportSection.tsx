import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2Icon,
  GitMergeIcon,
  Loader2Icon,
  MessageSquarePlusIcon,
  SendIcon,
  SparklesIcon,
  StarIcon,
} from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  feedbackScreenshotUrl,
  listMyFeedback,
  onFeedbackSubmitted,
  openFeedbackDialog,
  rateMyFeedback,
  replyToMyFeedback,
  type FeedbackRecord,
  type FeedbackReply,
} from '@linearbits/shared/feedback';
import { cn } from '@/lib/utils/cn';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { chromeText } from '@/shell/chromeUi';
import { FeatureGate } from '@/shell/config/FeatureGate';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { TicketProgress } from './TicketProgress';

/**
 * "Your support requests" — the reporter's half of the conversation.
 *
 * GET /api/feedback/mine has existed since migration 103 and nothing in the app
 * ever called it: you could file a report and then had no way to see it again,
 * let alone read a reply. That asymmetry is what pushes people to email, or to
 * their bank. This section closes it: every ticket you filed, its current
 * state, the whole thread, and a box to answer in.
 */

const STATUS_COPY: Record<string, { label: string; tone: string }> = {
  new: { label: 'Received', tone: 'text-ink2' },
  triaged: { label: 'Being looked at', tone: 'text-ink2' },
  planned: { label: 'Planned', tone: 'text-accent' },
  in_progress: { label: 'In progress', tone: 'text-accent' },
  resolved: { label: 'Resolved', tone: 'text-good' },
  declined: { label: 'Not planned', tone: 'text-ink3' },
  duplicate: { label: 'Merged with another report', tone: 'text-ink3' },
};

/** Statuses the server flips back to `in_progress` when the reporter replies. */
const REOPENED_BY_REPLY = new Set(['resolved', 'declined', 'duplicate']);

/** Also the statuses a reporter may rate (POST /api/feedback/{id}/rating). */
function isClosed(status: string): boolean {
  return REOPENED_BY_REPLY.has(status);
}

type Scope = 'all' | 'open' | 'closed';

const SCOPES: readonly { value: Scope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
];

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

const CSAT_LABELS = ['Very poor', 'Poor', 'Okay', 'Good', 'Great'] as const;

function csatLabel(score: number): string {
  return CSAT_LABELS[score - 1] ?? '';
}

/**
 * "How did we handle this?" on a closed ticket. A score alone is a complete
 * answer; the comment is there for the people who have more to say.
 */
function TicketRating({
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
 *
 * They took this picture of their own screen and have every reason to want to
 * check what they actually sent us — and to notice if it caught something they
 * would rather we did not have. The bytes come from the reporter route, which
 * answers 404 for a report that is not theirs.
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

function TicketCard({
  visible,
  record,
  onReplied,
  onRated,
}: {
  record: FeedbackRecord;
  visible: boolean;
  onReplied: (reply: FeedbackReply) => void;
  onRated: (patch: Pick<FeedbackRecord, 'csat' | 'csatComment' | 'csatAt'>) => void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  if (!visible) return null;
  const status = statusCopy(record.status);
  const replies = record.replies ?? [];
  // A resolved ticket with nothing written back is the case that reads as
  // being ignored, so the card says explicitly that it was closed.
  // A written RESOLUTION counts as a written reply: it renders a few lines
  // above this notice, which used to sit directly beneath the operator's own
  // words and tell the reporter nobody had written back.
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

      {isClosed(record.status) ? <TicketRating record={record} onRated={onRated} /> : null}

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

export function SupportSection() {
  const entitlements = useOptionalEntitlements();
  const hasPrioritySupport = Boolean(entitlements?.can('priority_support'));
  const { userId, isAnonymous, loading: authLoading } = useAuth();
  const hasAccount = !authLoading && !!userId && !isAnonymous;
  // Another tab can swap the account under this page without `hasAccount`
  // changing; the previous account's tickets must not stay on screen.
  const audienceKey = hasAccount ? userId : null;
  const [rows, setRows] = useState<FeedbackRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [scope, setScope] = useState<Scope>('all');
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const clearFilters = () => {
    setScope('all');
    setSearch('');
    searchRef.current?.focus();
  };
  const mountedRef = useRef(false);
  const loadSeq = useRef(0);
  /** A full (blanking) read is out; a refresh that lands meanwhile becomes one. */
  const fullLoadPending = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (!hasAccount) {
      setRows([]);
      setLoadError({
        status: 401,
        message: 'Sign in free to see your support requests.',
      });
      setLoading(false);
      return;
    }
    fullLoadPending.current = true;
    setRows([]);
    setLoading(true);
    setLoadError(null);
    const res = await listMyFeedback();
    if (!mountedRef.current || seq !== loadSeq.current) return;
    fullLoadPending.current = false;
    if (!res.ok) {
      setRows([]);
      setLoadError({
        status: res.status,
        message:
          res.status === 401
            ? 'Sign in free to see your support requests.'
            : res.error || 'Could not load your requests.',
      });
      setLoading(false);
      return;
    }
    setRows(res.data.rows ?? []);
    setLoadError(null);
    setLoading(false);
    // `audienceKey` re-runs the load for a different account in the same tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAccount, audienceKey]);

  useEffect(() => {
    if (authLoading) return;
    setSearch('');
    setScope('all');
    void load();
  }, [authLoading, load]);

  // A request filed through "New request" joins the list in place: no blank
  // list while it reads, and a failed read leaves what is already shown. While
  // the first read is still out, that read is simply redone.
  const refresh = useCallback(async () => {
    if (!hasAccount || fullLoadPending.current) return load();
    const seq = ++loadSeq.current;
    const res = await listMyFeedback();
    if (!mountedRef.current || seq !== loadSeq.current || !res.ok) return;
    setRows(res.data.rows ?? []);
    setLoadError(null);
  }, [hasAccount, load]);

  // The shared dialog files the request; without this the list kept saying
  // nothing was filed until a reload.
  useEffect(
    () =>
      onFeedbackSubmitted(() => {
        setSearch('');
        setScope('all');
        if (!authLoading) void refresh();
      }),
    [authLoading, refresh],
  );

  // Append locally instead of refetching: the reply is already authoritative
  // and a refetch would visibly blank the list mid-conversation.
  // The server reopens a closed ticket on a reporter reply; mirror that here so
  // the card stops reading "Resolved" above the message that reopened it.
  const appendReply = (ticketId: string, reply: FeedbackReply) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== ticketId) return row;
        const replies = [...(row.replies ?? []), reply];
        if (!REOPENED_BY_REPLY.has(row.status)) return { ...row, replies };
        const { resolvedAt: _closedAt, ...open } = row;
        return { ...open, replies, status: 'in_progress' as const };
      }),
    );
  };

  const rateRow = (
    ticketId: string,
    patch: Pick<FeedbackRecord, 'csat' | 'csatComment' | 'csatAt'>,
  ) => {
    setRows((prev) => prev.map((row) => (row.id === ticketId ? { ...row, ...patch } : row)));
  };

  const counts = useMemo(() => {
    const closed = rows.filter((row) => isClosed(row.status)).length;
    return { all: rows.length, open: rows.length - closed, closed };
  }, [rows]);

  const query = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (scope !== 'all' && isClosed(row.status) !== (scope === 'closed')) continue;
      if (
        !query ||
        [
          row.reference,
          row.subject,
          row.message,
          row.targetLabel,
          row.resolution,
          ...(row.replies ?? []).map((reply) => reply.body),
        ].some((value) => value?.toLowerCase().includes(query))
      ) {
        ids.add(row.id);
      }
    }
    return ids;
  }, [rows, scope, query]);

  return (
    <section
      className="min-w-0 space-y-3 [overflow-wrap:anywhere]"
      aria-label="Your support requests"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="heading-subSection text-ink">Your support requests</h2>
            {hasPrioritySupport ? (
              <span
                data-testid="priority-support-badge"
                className="inline-flex items-center gap-1 rounded-md border border-border-brand bg-brand-200/35 px-2 py-0.5 text-xs font-semibold text-good"
              >
                <SparklesIcon className="h-3 w-3" aria-hidden="true" /> Priority Support
              </span>
            ) : null}
          </div>
          <p className="text-xs text-foreground-light">
            {hasPrioritySupport
              ? 'Pro Priority Support is active on your account. Everything you have sent us and our replies arrive here and by email.'
              : 'Everything you have sent us, with our replies. Answers also arrive by email.'}
          </p>
        </div>
        {/* Filing closes with the flag; reading does not. POST /api/feedback
            answers 503 while `feedback` is off and App.tsx mounts no
            FeedbackHost, so this button would push into a bus with zero
            listeners — but GET /api/feedback/mine stays open, so the thread
            below is still readable and answerable. */}
        <FeatureGate flags={['feedback']}>
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-control bg-control px-3 py-1.5 text-xs font-semibold text-ink transition-all hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.97]"
            onClick={() => openFeedbackDialog({ kind: 'question' })}
          >
            <MessageSquarePlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> New request
          </button>
        </FeatureGate>
      </header>

      {loading ? (
        <p role="status" className="text-sm text-foreground-lighter">
          Loading your requests…
        </p>
      ) : loadError ? (
        <div
          className="min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 text-sm text-foreground-light"
          role="alert"
        >
          <p>{loadError.message}</p>
          {loadError.status === 401 ? (
            <>
              <button
                tabIndex={0}
                type="button"
                className="mt-3 inline-flex items-center rounded-md border border-border-brand bg-primary-solid px-3 py-1.5 text-xs font-semibold text-primary-solid-foreground transition-all hover:bg-primary-solid-hover active:scale-[0.97]"
                onClick={() => openAuthDialog({ tab: 'signup', source: 'support' })}
              >
                Sign in free
              </button>
              <div
                aria-hidden="true"
                className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2 border-t border-border-muted pt-3"
              >
                {[
                  {
                    title: 'Full ticket history',
                    detail: 'Every bug report & question in one thread',
                  },
                  { title: 'Operator replies', detail: 'Direct responses in-app and by email' },
                  { title: 'Attached captures', detail: 'Review any screenshot you submitted' },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-md border border-border-muted bg-surface-75 px-3 py-2"
                  >
                    <p className="text-xs font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[0.6875rem] text-foreground-lighter">{item.detail}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="mt-3 inline-flex items-center rounded-md border border-border-control bg-control px-3 py-1.5 text-xs font-semibold text-ink transition-all hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.97]"
              onClick={() => void load()}
            >
              Try again
            </button>
          )}
        </div>
      ) : rows.length === 0 ? (
        <p className="min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 text-sm text-foreground-light">
          You have not sent us anything yet. Questions about billing, a bug, or a problem that looks
          wrong — all of it lands here, and you will get an answer in the same place.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border-default py-2">
            <div className="inline-flex flex-wrap gap-1" role="group" aria-label="Show requests">
              {SCOPES.map((option) => (
                <button
                  tabIndex={0}
                  key={option.value}
                  type="button"
                  aria-pressed={scope === option.value}
                  className={cn(
                    'min-h-8 rounded-md border border-transparent px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11',
                    scope === option.value
                      ? 'border-border-default bg-surface-100 text-ink shadow-xs'
                      : 'text-foreground-lighter hover:text-ink',
                  )}
                  onClick={() => setScope(option.value)}
                >
                  {option.label}{' '}
                  <span className="tabular-nums text-foreground-lighter">
                    {counts[option.value]}
                  </span>
                </button>
              ))}
            </div>
            <input
              type="search"
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search support requests"
              placeholder="Search messages or reference"
              className="min-h-9 w-full min-w-0 flex-[1_1_14rem] rounded-md border border-border-control bg-field px-3 py-2 text-xs text-ink placeholder:text-foreground-lighter focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            />
          </div>
          {query ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-xs text-foreground-lighter">
                {visible.size === 0
                  ? 'No matching requests.'
                  : `${visible.size} of ${counts[scope]} requests`}
              </p>
              <button
                tabIndex={0}
                type="button"
                onClick={clearFilters}
                className="rounded-md px-2 py-1 text-xs font-medium text-foreground-light hover:bg-surface-200 pointer-coarse:min-h-11"
              >
                Clear filters
              </button>
            </div>
          ) : null}
          {!query && visible.size === 0 ? (
            <p className="min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 text-sm text-foreground-light">
              {scope === 'open'
                ? 'Nothing open — every request you sent has been closed out.'
                : 'Nothing closed yet — everything you sent is still with us.'}
            </p>
          ) : null}
          <ul className="space-y-2" hidden={visible.size === 0}>
            {rows.map((record) => (
              <TicketCard
                key={record.id}
                visible={visible.has(record.id)}
                record={record}
                onReplied={(reply) => appendReply(record.id, reply)}
                onRated={(patch) => rateRow(record.id, patch)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
