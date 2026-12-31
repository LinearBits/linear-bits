import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquareIcon, Trash2Icon, Undo2Icon } from 'lucide-react';
import { DialogShortcutHint, QuickFillChips } from '@linearbits/design/ui/DialogStudio';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { Dialog, Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  deleteComment,
  fetchComment,
  restoreComment,
  type CommunityComment,
  type CommunityCommentDetail,
} from './communityApi';
import { entityLabel } from './communityEntities';
import { EntityCell } from './communityUi';

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; comment: CommunityCommentDetail }
  | { status: 'error'; error: string };

export function commentAuthor(comment: Pick<CommunityComment, 'authorName' | 'authorEmail'>) {
  return comment.authorName?.trim() || comment.authorEmail?.trim() || 'Anonymous learner';
}

/**
 * Delete and Restore both take a reason; the dialog owns the spinner and keeps
 * a thrown message beside the button that caused it. The action resolves once
 * the server has answered; the sheet then re-reads the comment.
 */
function ReasonDialog({
  open,
  mode,
  onClose,
  onConfirm,
}: {
  open: boolean;
  mode: 'delete' | 'restore';
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setReason('');
      setBusy(false);
      setError('');
    }
  }, [open]);
  const trimmed = reason.trim();
  const destructive = mode === 'delete';
  const submit = () => {
    if (busy || trimmed.length === 0) return;
    setBusy(true);
    setError('');
    void onConfirm(trimmed)
      .then(() => {
        setBusy(false);
        onClose();
      })
      .catch((err: unknown) => {
        setBusy(false);
        setError(err instanceof Error ? err.message : 'Action failed');
      });
  };
  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={destructive ? 'Remove this comment?' : 'Restore this comment?'}
      description={
        destructive
          ? 'The comment is hidden from learners and kept in the record. The reason is audited with your name.'
          : 'The comment becomes visible to learners again. The reason is audited with your name.'
      }
      onSubmitShortcut={busy || trimmed.length === 0 ? undefined : submit}
      shortcutHint={<DialogShortcutHint label={destructive ? 'to remove' : 'to restore'} />}
      footer={
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={0}
            type="button"
            className={destructive ? dangerCls : primaryBtnCls}
            disabled={busy || trimmed.length === 0}
            onClick={submit}
          >
            {destructive ? 'Remove comment' : 'Restore comment'}
          </button>
        </>
      }
    >
      <Field label="Reason" required hint="Shown in the audit log, never to the learner.">
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={500}
          placeholder={destructive ? 'Why it is being removed' : 'Why it is coming back'}
          className={cn(inputCls, 'resize-y')}
        />
      </Field>
      <QuickFillChips
        className="mt-1.5"
        label="Quick moderation reasons"
        activeValue={reason}
        disabled={busy}
        onPick={setReason}
        options={(destructive
          ? [
              'Off-topic or unhelpful',
              'Spam or self-promotion',
              'Harassment or abuse',
              'Removed at author request',
            ]
          : ['Reviewed and cleared', 'Removed in error', 'Edited by author']
        ).map((text) => ({ label: text, value: text }))}
      />
      {error ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 border-b border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] py-1 last:border-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink3">{label}</dt>
      <dd className="min-w-0 break-words text-xs text-ink">{children}</dd>
    </div>
  );
}

function ThreadRow({ comment, current }: { comment: CommunityComment; current: boolean }) {
  return (
    <li
      className={cn(
        'rounded-lg border px-2.5 py-1.5',
        current
          ? 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
          : 'border-edge',
        comment.deletedAt && 'opacity-70',
      )}
      aria-current={current ? 'true' : undefined}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink3">
        <span className="font-semibold text-ink">{commentAuthor(comment)}</span>
        <span title={formatDateTime(comment.createdAt, READABLE_DATE_TIME)}>
          {relativeTime(comment.createdAt)}
        </span>
        {comment.reaction ? <span className={consoleChrome.badge}>{comment.reaction}</span> : null}
        {comment.deletedAt ? (
          <span className={cn(consoleChrome.badge, 'text-bad')}>
            {comment.deletedBySelf ? 'removed by author' : 'removed'}
          </span>
        ) : null}
      </div>
      <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-ink2">{comment.body}</p>
    </li>
  );
}

/** One comment, loaded by id so a shared `?open=` link works without the list. */
export function CommentSheet({
  id,
  preview,
  canModerate,
  canOpenAccounts,
  onClose,
  onChanged,
}: {
  id: string | null;
  /** The list row, shown while the full comment loads. */
  preview: CommunityComment | null;
  /** Remove and Restore together: the server gates both on one level. */
  canModerate: boolean;
  canOpenAccounts: boolean;
  onClose: () => void;
  /** The list re-reads after a moderation so its status column agrees. */
  onChanged: (item: CommunityComment) => void;
}) {
  const { toast } = useToast();
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<'delete' | 'restore' | null>(null);
  const commentQuery = useAccountQuery(
    id
      ? accountQuery(
          ['admin', 'community', 'comment', id, attempt],
          async () => {
            const res = await fetchComment(id);
            if (!res.ok) throw new Error(res.error);
            return res.data;
          },
          { staleTime: 0 },
        )
      : null,
  );
  const state: DetailState =
    commentQuery.isFetching || (commentQuery.isPending && !commentQuery.error)
      ? { status: 'loading' }
      : commentQuery.error
        ? { status: 'error', error: commentQuery.error.message }
        : commentQuery.data
          ? { status: 'ready', comment: commentQuery.data }
          : { status: 'loading' };

  if (!id) return null;
  const detail = state.status === 'ready' ? state.comment : null;
  const row: CommunityComment | null = detail ?? preview;
  const removed = Boolean(row?.deletedAt);
  // The author took it down: the server refuses a Restore (409), so none is offered.
  const removedBySelf = removed && Boolean(row?.deletedBySelf);

  const applyModeration = async (mode: 'delete' | 'restore', reason: string) => {
    const res =
      mode === 'delete' ? await deleteComment(id, reason) : await restoreComment(id, reason);
    if (!res.ok) throw new Error(res.error);
    const item = res.data;
    // The list row carries the new status at once; the detail is re-read so
    // the thread agrees too (a removed comment leaves it, a restored one is back).
    onChanged(item);
    setAttempt((n) => n + 1);
    toast(mode === 'delete' ? 'Comment removed' : 'Comment restored', 'good');
  };

  return (
    <Sheet
      open
      onClose={onClose}
      icon={MessagesSquareIcon}
      title={row ? `Comment by ${commentAuthor(row)}` : 'Comment'}
      description={row ? `${entityLabel(row.entityType)} · ${row.entityId}` : `#${id}`}
      width="w-[min(96vw,38rem)]"
      footer={
        row && canModerate ? (
          removed ? (
            !removedBySelf ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => setDialog('restore')}
              >
                <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                Restore
              </button>
            ) : null
          ) : (
            <button
              tabIndex={0}
              type="button"
              className={dangerCls}
              onClick={() => setDialog('delete')}
            >
              <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
              Remove comment
            </button>
          )
        ) : null
      }
    >
      <div className="space-y-3">
        {row ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  consoleChrome.badge,
                  removed
                    ? 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad'
                    : 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
                )}
              >
                {removed ? 'removed' : 'live'}
              </span>
              {removedBySelf ? (
                <span
                  className={consoleChrome.badge}
                  title="The author removed this comment; it cannot be restored."
                >
                  Removed by author
                </span>
              ) : null}
              {row.reaction ? <span className={consoleChrome.badge}>{row.reaction}</span> : null}
              <span className="font-mono text-[11px] text-ink3">{row.id}</span>
            </div>
            <blockquote className="whitespace-pre-wrap break-words rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] p-2.5 text-xs leading-relaxed text-ink">
              {row.body}
            </blockquote>
            <dl>
              <MetaRow label="Author">
                {row.profileId && canOpenAccounts ? (
                  <Link
                    to={`/admin/users?open=${encodeURIComponent(row.profileId)}`}
                    className="text-accent hover:underline"
                  >
                    {commentAuthor(row)}
                  </Link>
                ) : (
                  commentAuthor(row)
                )}
                {row.authorEmail && row.authorName ? (
                  <span className="ms-1 text-ink3">{row.authorEmail}</span>
                ) : null}
              </MetaRow>
              <MetaRow label="Entity">
                <EntityCell entityType={row.entityType} entityId={row.entityId} stop={false} />
              </MetaRow>
              <MetaRow label="Posted">
                {formatDateTime(row.createdAt, READABLE_DATE_TIME)} ({relativeTime(row.createdAt)})
              </MetaRow>
              {row.editedAt ? (
                <MetaRow label="Edited">{formatDateTime(row.editedAt, READABLE_DATE_TIME)}</MetaRow>
              ) : null}
              {row.deletedAt ? (
                <MetaRow label="Removed">
                  {formatDateTime(row.deletedAt, READABLE_DATE_TIME)}
                  {removedBySelf ? (
                    <span className="ms-1 text-ink3">by the author</span>
                  ) : row.deletedByProfileId ? (
                    <span className="ms-1 text-ink3">
                      by{' '}
                      {canOpenAccounts ? (
                        <Link
                          to={`/admin/users?open=${encodeURIComponent(row.deletedByProfileId)}`}
                          className="font-mono text-accent hover:underline"
                        >
                          {row.deletedByProfileId}
                        </Link>
                      ) : (
                        <span className="font-mono">{row.deletedByProfileId}</span>
                      )}
                    </span>
                  ) : null}
                </MetaRow>
              ) : null}
            </dl>
          </>
        ) : null}
        <section className="space-y-1.5">
          <h3 className={consoleChrome.metaLabel}>Thread</h3>
          {state.status === 'loading' ? (
            <LoadingLine>Loading thread…</LoadingLine>
          ) : state.status === 'error' ? (
            <ErrorRetry
              message={state.error}
              onRetry={() => setAttempt((n) => n + 1)}
              layout="banner"
            />
          ) : state.comment.thread.length === 0 ? (
            <div className={consoleChrome.empty}>No other comments on this entity.</div>
          ) : (
            <ul className="space-y-1.5">
              {state.comment.thread.map((item) => (
                <ThreadRow key={item.id} comment={item} current={item.id === id} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <ReasonDialog
        open={dialog !== null}
        mode={dialog ?? 'delete'}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => applyModeration(dialog ?? 'delete', reason)}
      />
    </Sheet>
  );
}
