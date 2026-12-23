import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquarePlusIcon, SparklesIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  listMyFeedback,
  onFeedbackSubmitted,
  openFeedbackDialog,
  type FeedbackRecord,
  type FeedbackReply,
} from '@linearbits/shared/feedback';
import { cn } from '@/lib/utils/cn';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { FeatureGate } from '@/shell/config/FeatureGate';
import { TicketCard } from './TicketCard';

/**
 * "Your support requests" — the reporter's half of the conversation.
 *
 * GET /api/feedback/mine has existed since migration 103 and nothing in the app
 * ever called it: you could file a report and then had no way to see it again,
 * let alone read a reply. That asymmetry is what pushes people to email, or to
 * their bank. This section closes it: every ticket you filed, its current
 * state, the whole thread, and a box to answer in.
 */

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
                closed={isClosed(record.status)}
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
