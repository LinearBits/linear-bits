import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangleIcon, MailCheckIcon, SendIcon } from 'lucide-react';
import { getAdminFeedback, replyToAdminFeedback } from './supportThreadApi';
import { type AdminFeedbackRecord, type FeedbackReply } from '@linearbits/shared/feedback/types';
import {
  btnCls,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import { SavedReplyPicker } from './SavedReplies';
import { savedReplyBlank } from './savedReplyTemplates';

/** So the `r` shortcut can land in the composer. */
export const REPLY_COMPOSER_ID = 'feedback-reply-composer';

/**
 * The operator side of a support thread.
 *
 * The list query does not carry replies (it would be an N+1 across the inbox),
 * so the thread is fetched from the detail endpoint when a report is selected.
 */

function replyRecipientLabel(record: AdminFeedbackRecord): string | null {
  if (record.allowContact && record.contactEmail?.trim()) return record.contactEmail.trim();
  if (record.profileId && record.profileEmail?.trim()) return record.profileEmail.trim();
  return null;
}

function ReplyBubble({ reply }: { reply: FeedbackReply }) {
  const fromUs = reply.authorRole === 'operator';
  return (
    <li
      className={cn(
        'rounded-lg border px-3 py-2 text-sm leading-relaxed',
        fromUs
          ? 'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_5%,transparent)] text-ink2'
          : 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] text-ink2',
      )}
    >
      <p className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ink3">
        {fromUs ? reply.authorName || 'Support' : reply.authorName || 'Reporter'}
        <span className="font-normal">· {formatDateTime(reply.createdAt)}</span>
        {fromUs && reply.emailSent ? (
          <MailCheckIcon className="h-3 w-3 text-good" aria-label="Delivered by email" />
        ) : null}
        {fromUs && reply.emailError ? (
          <span className="inline-flex items-center gap-1 text-bad">
            <AlertTriangleIcon className="h-3 w-3" aria-hidden="true" /> not delivered
          </span>
        ) : null}
      </p>
      {fromUs && reply.emailError ? (
        <p className="mb-1 break-words text-[11px] text-bad">
          Email delivery failed: {reply.emailError}
        </p>
      ) : null}
      <p className="whitespace-pre-wrap break-words">{reply.body}</p>
    </li>
  );
}

export function SupportThread({
  record,
  onReplied,
  onDraftDirty,
}: {
  record: AdminFeedbackRecord;
  onReplied?: () => void;
  /** Lets the host guard a report switch the way a layout change is guarded. */
  onDraftDirty?: (dirty: boolean) => void;
}) {
  const { toast } = useToast();
  // Replying emails the reporter, which the server gates at `manage`.
  const canReply = useAdminModulePermission('feedback', 'manage');
  const [replies, setReplies] = useState<FeedbackReply[]>(record.replies ?? []);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const draftDirty = draft.trim().length > 0;
  const blank = savedReplyBlank(draft);
  // Joins the console's dirty registry, so collapsing or maximizing a panel
  // cannot unmount half a customer-facing reply without asking.
  useUnsavedChangesWarning(draftDirty);
  useEffect(() => {
    onDraftDirty?.(draftDirty);
    return () => onDraftDirty?.(false);
  }, [draftDirty, onDraftDirty]);

  const activeIdRef = useRef(record.id);
  activeIdRef.current = record.id;
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadThread = useCallback((target: string) => {
    setLoading(true);
    setLoadError(false);
    void getAdminFeedback(target)
      .then((full) => {
        if (!mountedRef.current || activeIdRef.current !== target) return;
        // getAdminFeedback returns null on any non-OK read. Showing "nothing
        // sent yet" there invites an operator to re-answer a ticket that
        // already has replies, so a failed read has to say so.
        if (!full) {
          setLoadError(true);
          return;
        }
        setReplies(full.replies ?? []);
      })
      .catch(() => {
        if (mountedRef.current && activeIdRef.current === target) setLoadError(true);
      })
      .finally(() => {
        if (mountedRef.current && activeIdRef.current === target) setLoading(false);
      });
  }, []);

  // The draft belongs to the report, not to the record object: a triage patch
  // replaces the record (and its replies array) and must not wipe a
  // half-written reply.
  useEffect(() => {
    setDraft('');
  }, [record.id]);

  useEffect(() => {
    setReplies(record.replies ?? []);
    setLoadError(false);
    // Only fetch when the list row did not already carry the thread. A read
    // still in flight for the previous report never clears `loading` once
    // the id moves on, so a report that needs no read has to clear it here.
    if (record.replies) {
      setLoading(false);
      return;
    }
    loadThread(record.id);
  }, [loadThread, record.id, record.replies]);

  const recipient = replyRecipientLabel(record);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const insertSavedReply = (text: string) => {
    setDraft((current) => (current.trim() ? `${current.trimEnd()}\n\n${text}` : text));
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sending || !canReply || blank) return;
    const target = record.id;
    const targetReference = record.reference;
    setSending(true);
    try {
      const res = await replyToAdminFeedback(target, body);
      if (!mountedRef.current || activeIdRef.current !== target) {
        // Switching reports mid-send discards the composer, not the request: a
        // reply that landed anyway must still say so, or the operator believes
        // the customer was never answered and writes to them a second time.
        if (res.ok) toast(`Reply sent on ${targetReference}`, 'good');
        return;
      }
      if (!res.ok) {
        toast(res.error || 'Could not send the reply', 'bad');
        return;
      }
      if (res.data) setReplies((prev) => [...prev, res.data]);
      // A reply on top of a failed read leaves the thread half-known; retrying
      // the read is what turns the error state back into a conversation.
      if (loadError) loadThread(target);
      setDraft('');
      const delivered = Boolean(res.data?.emailSent);
      const deliveryError = res.data?.emailError?.trim();
      if (!recipient) {
        toast('Reply saved (reporter unreachable by email)', 'good');
      } else if (delivered) {
        toast(`Replied — emailed to ${recipient}`, 'good');
      } else {
        toast(
          deliveryError
            ? `Reply saved; email delivery failed: ${deliveryError}`
            : `Reply saved; email delivery unavailable for ${recipient}`,
          'bad',
        );
      }
      onReplied?.();
    } catch (sendError) {
      if (mountedRef.current && activeIdRef.current === target) {
        toast(sendError instanceof Error ? sendError.message : 'Could not send the reply', 'bad');
      }
    } finally {
      // Not scoped to `target`: the composer is reused across reports, and a
      // reply still in flight when the operator switched would otherwise leave
      // the next report's composer disabled for good.
      if (mountedRef.current) setSending(false);
    }
  };

  return (
    <section className="space-y-2 border-t border-edge pt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink3">Conversation</h3>

      {loading ? (
        <LoadingLine as="p">Loading thread…</LoadingLine>
      ) : loadError ? (
        // The composer below stays enabled on purpose: replying posts to a
        // different endpoint, and blocking an urgent answer because a read
        // failed is the worse outcome.
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-xs text-bad">Could not load the conversation.</p>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => loadThread(record.id)}
          >
            Retry
          </button>
        </div>
      ) : replies.length === 0 ? (
        <p className="text-xs text-ink3">
          Nothing sent yet. The reporter has only seen the reference number.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {replies.map((reply) => (
            <ReplyBubble key={reply.id} reply={reply} />
          ))}
        </ul>
      )}

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink2">Reply to the reporter</span>
        <textarea
          ref={composerRef}
          id={REPLY_COMPOSER_ID}
          aria-describedby={`${REPLY_COMPOSER_ID}-recipient${blank ? ` ${REPLY_COMPOSER_ID}-blank` : ''}`}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          className={cn(inputCls, 'min-h-20 resize-y')}
          value={draft}
          disabled={sending || !canReply}
          maxLength={8000}
          placeholder={
            !canReply
              ? 'Replying needs Feedback manage access'
              : recipient
                ? `Write to ${recipient} — they get this by email and can reply in the app`
                : 'This reporter left no reachable address, so the reply is only visible in-app'
          }
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // ⌘/Ctrl+Enter sends: the composer sits inside a scrolling detail
            // pane where reaching for the button costs a scroll.
            if (
              !e.nativeEvent.isComposing &&
              !e.repeat &&
              (e.metaKey || e.ctrlKey) &&
              e.key === 'Enter'
            ) {
              e.preventDefault();
              void send();
            }
          }}
        />
      </label>
      {blank ? (
        <p id={`${REPLY_COMPOSER_ID}-blank`} role="status" className="text-xs text-warn">
          {`Fill in or remove “${blank}” before you send this. If it is code, put it between backticks.`}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {canReply ? (
          <SavedReplyPicker
            record={record}
            disabled={sending}
            canManage={canReply}
            onInsert={insertSavedReply}
          />
        ) : null}
        <p
          id={`${REPLY_COMPOSER_ID}-recipient`}
          className="min-w-0 flex-[1_1_10rem] text-[11px] text-ink3 [overflow-wrap:anywhere]"
        >
          {!canReply
            ? 'Read-only: replying requires Feedback manage'
            : recipient
              ? `Delivers to ${recipient}`
              : 'No reachable address on this report'}
        </p>
        {canReply && draft ? (
          <span className="text-[11px] tabular-nums text-ink3">{draft.length} / 8000</span>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          title="Send reply (⌘/Ctrl + Enter)"
          aria-busy={sending}
          className={primaryBtnCls}
          disabled={sending || !canReply || draft.trim().length === 0 || Boolean(blank)}
          onClick={() => void send()}
        >
          <SendIcon className="h-3.5 w-3.5" aria-hidden="true" /> Send reply
        </button>
      </div>
    </section>
  );
}
