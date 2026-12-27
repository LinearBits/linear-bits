/**
 * Saved replies for the support composer: a filterable picker that drops a
 * canned answer into the draft with `{{name}}` and `{{reference}}` filled in,
 * and a small manager to write, edit and delete them.
 *
 * The list is shared across the team and fetched when the picker first opens,
 * not on every report: it changes when someone edits it, not as you triage.
 */
import { isImeComposing } from '@/lib/utils/keyboard';
import { useCallback, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useZodForm } from '@/lib/forms/useZodForm';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import { BookmarkPlusIcon, MessageSquareQuoteIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import {
  deleteFeedbackSavedReply,
  listFeedbackSavedReplies,
  markFeedbackSavedReplyUsed,
  saveFeedbackSavedReply,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import {
  type AdminFeedbackRecord,
  type FeedbackSavedReply,
} from '@linearbits/shared/feedback/types';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { Dialog, Popover } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { fillSavedReply } from './feedbackPresentation';

function useSavedReplies() {
  const [rows, setRows] = useState<FeedbackSavedReply[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    const res = await listFeedbackSavedReplies();
    if (res.ok) setRows(res.data.rows ?? []);
    else setError(res.error);
  }, []);
  return { rows, setRows, error, load };
}

export function SavedReplyPicker({
  record,
  disabled,
  canManage,
  onInsert,
}: {
  record: AdminFeedbackRecord;
  disabled: boolean;
  canManage: boolean;
  onInsert: (text: string) => void;
}) {
  const { rows, setRows, error, load } = useSavedReplies();
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [query, setQuery] = useState('');
  const buttonRef = useRef<HTMLButtonElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...(rows ?? [])].sort((a, b) => b.useCount - a.useCount);
    if (!q) return list;
    return list.filter(
      (row) => row.title.toLowerCase().includes(q) || row.body.toLowerCase().includes(q),
    );
  }, [query, rows]);

  const openPicker = () => {
    setOpen((v) => !v);
    setQuery('');
    if (rows === null) void load();
  };

  const pick = (reply: FeedbackSavedReply) => {
    onInsert(fillSavedReply(reply.body, record));
    markFeedbackSavedReplyUsed(reply.id);
    setRows(
      (current) =>
        current?.map((row) =>
          row.id === reply.id ? { ...row, useCount: row.useCount + 1 } : row,
        ) ?? null,
    );
    setOpen(false);
  };

  return (
    <>
      <button
        tabIndex={disabled ? -1 : 0}
        ref={buttonRef}
        type="button"
        className={btnCls}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openPicker}
      >
        <MessageSquareQuoteIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Saved replies
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={buttonRef}
        label="Saved replies"
        align="start"
        className="w-[min(24rem,calc(100vw-1rem))] p-2"
      >
        <div className="space-y-2">
          <input
            data-popover-autofocus
            type="search"
            className={inputCls}
            value={query}
            placeholder="Filter saved replies"
            aria-label="Filter saved replies"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e) && filtered[0]) {
                e.preventDefault();
                pick(filtered[0]);
              }
            }}
          />
          {error ? (
            <ErrorRetry message={error} onRetry={() => void load()} />
          ) : rows === null ? (
            <LoadingLine as="p">Loading saved replies…</LoadingLine>
          ) : filtered.length === 0 ? (
            <p className="px-1 text-[11px] text-ink3">
              {rows.length === 0 ? 'No saved replies yet.' : 'Nothing matches.'}
            </p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Saved replies">
              {filtered.map((reply) => (
                <li key={reply.id}>
                  <button
                    tabIndex={0}
                    type="button"
                    className="block w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                    onClick={() => pick(reply)}
                  >
                    <span className="block truncate text-xs font-semibold text-ink">
                      {reply.title}
                    </span>
                    <span className="block truncate text-[11px] text-ink3">{reply.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {canManage ? (
            <div className="flex justify-end border-t border-edge pt-2">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => {
                  setOpen(false);
                  setManaging(true);
                }}
              >
                <BookmarkPlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Manage…
              </button>
            </div>
          ) : null}
        </div>
      </Popover>
      {managing ? (
        <SavedRepliesManager
          rows={rows}
          error={error}
          onReload={load}
          onRowsChange={setRows}
          onClose={() => {
            setManaging(false);
            requestAnimationFrame(() => buttonRef.current?.focus());
          }}
        />
      ) : null}
    </>
  );
}

const savedReplySchema = z.object({
  title: z.string().trim().min(1, 'A title and a body are both required.').max(80),
  body: z.string().trim().min(1, 'A title and a body are both required.').max(4000),
});

function SavedRepliesManager({
  rows,
  error,
  onReload,
  onRowsChange,
  onClose,
}: {
  rows: FeedbackSavedReply[] | null;
  error: string;
  onReload: () => Promise<void>;
  onRowsChange: (
    update: (rows: FeedbackSavedReply[] | null) => FeedbackSavedReply[] | null,
  ) => void;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<FeedbackSavedReply | null>(null);
  const [serverError, setServerError] = useState('');
  // Inline confirm: a second modal stacked on this one would fight its focus trap.
  const [deleting, setDeleting] = useState<string | null>(null);
  const form = useZodForm(savedReplySchema, {
    defaultValues: { title: '', body: '' },
  });
  const dirty = form.formState.isDirty;
  const saving = form.formState.isSubmitting;
  const formError =
    form.formState.errors.title?.message ?? form.formState.errors.body?.message ?? serverError;

  const edit = (reply: FeedbackSavedReply | null) => {
    setEditing(reply);
    form.reset({ title: reply?.title ?? '', body: reply?.body ?? '' });
    setServerError('');
  };

  const save = form.handleSubmit(async (values) => {
    setServerError('');
    const res = await saveFeedbackSavedReply({
      ...(editing ? { id: editing.id } : {}),
      title: values.title,
      body: values.body,
    });
    if (!res.ok) {
      setServerError(res.error);
      return;
    }
    onRowsChange((current) => {
      const list = current ?? [];
      return editing
        ? list.map((row) => (row.id === res.data.id ? res.data : row))
        : [...list, res.data];
    });
    toast(editing ? 'Saved reply updated' : 'Saved reply added', 'good');
    edit(null);
  });

  const remove = async (reply: FeedbackSavedReply) => {
    setDeleting(null);
    const res = await deleteFeedbackSavedReply(reply.id);
    if (!res.ok) {
      toast(res.error, 'bad');
      return;
    }
    onRowsChange((current) => current?.filter((row) => row.id !== reply.id) ?? null);
    if (editing?.id === reply.id) edit(null);
    toast('Saved reply deleted', 'good');
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Saved replies"
      description="Shared with every operator. {{name}} becomes the reporter's first name (or “there”), {{reference}} the ticket reference."
      width="max-w-xl"
      confirmDismiss={() =>
        !dirty ||
        requestConfirm({
          title: 'Discard unsaved reply?',
          body: 'Discard the unsaved reply?',
          confirmLabel: 'Discard',
          tone: 'danger',
        })
      }
    >
      <div className="space-y-3">
        {error ? (
          <ErrorRetry message={error} onRetry={() => void onReload()} />
        ) : rows === null ? (
          <LoadingLine as="p">Loading saved replies…</LoadingLine>
        ) : rows.length === 0 ? (
          <EmptyState
            layout="inline"
            icon={<MessageSquareQuoteIcon aria-hidden="true" />}
            title="No saved replies yet"
            hint="Write the first one below."
          />
        ) : (
          <ul className="space-y-1" aria-label="Saved replies">
            {rows.map((reply) => (
              <li
                key={reply.id}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-2 py-1.5',
                  editing?.id === reply.id
                    ? 'border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]'
                    : 'border-edge',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ink">
                    {reply.title}
                  </span>
                  <span className="block text-[10px] text-ink3">Used {reply.useCount}×</span>
                </span>
                {deleting === reply.id ? (
                  <>
                    <button
                      tabIndex={0}
                      type="button"
                      className={dangerCls}
                      onClick={() => void remove(reply)}
                    >
                      Delete “{reply.title}”
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      className={btnCls}
                      onClick={() => setDeleting(null)}
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      tabIndex={0}
                      type="button"
                      className={btnCls}
                      aria-label={`Edit ${reply.title}`}
                      onClick={() => edit(reply)}
                    >
                      <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      className={dangerCls}
                      aria-label={`Delete ${reply.title}`}
                      onClick={() => setDeleting(reply.id)}
                    >
                      <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <form
          className="space-y-2 border-t border-edge pt-3"
          aria-label={editing ? `Edit ${editing.title}` : 'New saved reply'}
          onSubmit={(e) => void save(e)}
        >
          <p className="text-[11px] font-semibold text-ink2">
            {editing ? `Editing “${editing.title}”` : 'New saved reply'}
          </p>
          <Field label="Title">
            <input className={inputCls} maxLength={80} {...form.register('title')} />
          </Field>
          <Field label="Body">
            <textarea
              className={cn(inputCls, 'min-h-24 resize-y')}
              maxLength={4000}
              placeholder="Hi {{name}}, thanks for reporting {{reference}}…"
              {...form.register('body')}
            />
          </Field>
          {formError ? (
            <p role="alert" className="text-[11px] text-bad">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            {editing ? (
              <button tabIndex={0} type="button" className={btnCls} onClick={() => edit(null)}>
                Cancel edit
              </button>
            ) : null}
            <button
              tabIndex={saving || !dirty ? -1 : 0}
              type="submit"
              className={primaryBtnCls}
              disabled={saving || !dirty}
            >
              {editing ? 'Save changes' : 'Add reply'}
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
