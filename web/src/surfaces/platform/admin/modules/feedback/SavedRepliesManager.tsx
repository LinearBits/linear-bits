/**
 * The team's saved replies: write, edit and delete them, start from a ready one,
 * and read the result as the open report would fill it.
 */
import { useMemo, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useZodForm } from '@/lib/forms/useZodForm';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import { MessageSquareQuoteIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { renderTemplateSegments, templateProblems } from '@linearbits/shared/templates';
import { TemplateText } from '@linearbits/shared/templates/ui';
import {
  deleteFeedbackSavedReply,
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
import { Dialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import {
  READY_REPLIES,
  SAVED_REPLY_REPORT_VARIABLES,
  SAVED_REPLY_VARIABLES,
  savedReplyContext,
} from './savedReplyTemplates';

const savedReplySchema = z.object({
  title: z.string().trim().min(1, 'A title and a body are both required.').max(80),
  body: z.string().trim().min(1, 'A title and a body are both required.').max(4000),
});

export function SavedRepliesManager({
  record,
  rows,
  error,
  onReload,
  onRowsChange,
  onClose,
}: {
  record: AdminFeedbackRecord;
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
  const editingRef = useRef<FeedbackSavedReply | null>(null);
  editingRef.current = editing;
  const [serverError, setServerError] = useState('');
  // Inline confirm: a second modal stacked on this one would fight its focus trap.
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<ReadonlySet<string>>(() => new Set());
  const deletingIdsRef = useRef<Set<string>>(new Set());
  const form = useZodForm(savedReplySchema, {
    defaultValues: { title: '', body: '' },
  });
  const dirty = form.formState.isDirty;
  const saving = form.formState.isSubmitting;
  const formError =
    form.formState.errors.title?.message ?? form.formState.errors.body?.message ?? serverError;

  const [replaced, setReplaced] = useState<{ title: string; body: string } | null>(null);
  /** What the last ready reply put in, to tell it from words someone wrote. */
  const lastPut = useRef('');
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const body = useWatch({ control: form.control, name: 'body' });
  const context = useMemo(() => savedReplyContext(record), [record]);
  const preview = useMemo(
    () => renderTemplateSegments(body, context, { variables: SAVED_REPLY_VARIABLES }),
    [body, context],
  );
  const problems = useMemo(() => templateProblems(body), [body]);
  const bodyField = form.register('body');

  const setBoth = (values: { title: string; body: string }) => {
    form.setValue('title', values.title, { shouldDirty: true });
    form.setValue('body', values.body, { shouldDirty: true });
  };

  const startFrom = (id: string) => {
    const ready = READY_REPLIES.find((item) => item.id === id);
    if (!ready) return;
    const before = form.getValues();
    const next = { title: ready.title, body: ready.payload.body };
    if (!replaced || JSON.stringify([before.title, before.body]) !== lastPut.current) {
      setReplaced(before.title.trim() || before.body.trim() ? before : null);
    }
    lastPut.current = JSON.stringify([next.title, next.body]);
    setBoth(next);
    setServerError('');
  };

  const insertVariable = (key: string) => {
    const field = bodyRef.current;
    const text = form.getValues('body');
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? start;
    const tag = `{{${key}}}`;
    form.setValue('body', text.slice(0, start) + tag + text.slice(end), { shouldDirty: true });
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  const edit = (reply: FeedbackSavedReply | null) => {
    setReplaced(null);
    setEditing(reply);
    form.reset({ title: reply?.title ?? '', body: reply?.body ?? '' });
    setServerError('');
  };

  const save = form.handleSubmit(async (values) => {
    const editingAtStart = editing;
    setServerError('');
    const res = await saveFeedbackSavedReply({
      ...(editingAtStart ? { id: editingAtStart.id } : {}),
      title: values.title,
      body: values.body,
    });
    if (!res.ok) {
      setServerError(res.error);
      return;
    }
    onRowsChange((current) => {
      const list = current ?? [];
      return editingAtStart
        ? list.map((row) => (row.id === res.data.id ? res.data : row))
        : [...list, res.data];
    });
    toast(editingAtStart ? 'Saved reply updated' : 'Saved reply added', 'good');
    const stillSameEditing =
      editingRef.current?.id === editingAtStart?.id &&
      editingRef.current?.updatedAt === editingAtStart?.updatedAt;
    if (stillSameEditing) edit(null);
  });

  const remove = async (reply: FeedbackSavedReply) => {
    if (deletingIdsRef.current.has(reply.id)) return;
    deletingIdsRef.current.add(reply.id);
    setDeletingIds(new Set(deletingIdsRef.current));
    setDeleting((current) => (current === reply.id ? null : current));
    try {
      const res = await deleteFeedbackSavedReply(reply.id);
      if (!res.ok) {
        toast(res.error, 'bad');
        return;
      }
      onRowsChange((current) => current?.filter((row) => row.id !== reply.id) ?? null);
      if (
        editingRef.current?.id === reply.id &&
        editingRef.current?.updatedAt === reply.updatedAt
      ) {
        edit(null);
      }
      toast('Saved reply deleted', 'good');
    } finally {
      deletingIdsRef.current.delete(reply.id);
      setDeletingIds(new Set(deletingIdsRef.current));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Saved replies"
      description="Shared with every operator. {{name}} becomes the reporter's first name (or “there”), {{reference}} the ticket reference. Any other {{variable}} is asked for when you use the reply."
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
                      tabIndex={deletingIds.has(reply.id) ? -1 : 0}
                      type="button"
                      className={dangerCls}
                      disabled={deletingIds.has(reply.id)}
                      onClick={() => void remove(reply)}
                    >
                      Delete “{reply.title}”
                    </button>
                    <button
                      tabIndex={deletingIds.has(reply.id) ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={deletingIds.has(reply.id)}
                      onClick={() => setDeleting(null)}
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      tabIndex={deletingIds.has(reply.id) ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={deletingIds.has(reply.id)}
                      aria-label={`Edit ${reply.title}`}
                      onClick={() => edit(reply)}
                    >
                      <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      tabIndex={deletingIds.has(reply.id) ? -1 : 0}
                      type="button"
                      className={dangerCls}
                      disabled={deletingIds.has(reply.id)}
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
          <Field label="Start from a ready reply">
            <select
              className={inputCls}
              value=""
              onChange={(event) => startFrom(event.target.value)}
            >
              <option value="">Choose one to copy</option>
              {READY_REPLIES.map((ready) => (
                <option key={ready.id} value={ready.id}>
                  {`${ready.title}: ${ready.when ?? ''}`}
                </option>
              ))}
            </select>
          </Field>
          {replaced ? (
            <p role="status" className="m-0 flex flex-wrap items-center gap-2 text-xs text-ink2">
              The ready reply took the place of what you wrote.
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => {
                  setBoth(replaced);
                  setReplaced(null);
                }}
              >
                Undo
              </button>
            </p>
          ) : null}
          <Field label="Title">
            <input
              className={inputCls}
              maxLength={80}
              placeholder="Ask for a screenshot"
              {...form.register('title')}
            />
          </Field>
          <Field label="Body">
            <textarea
              className={cn(inputCls, 'min-h-24 resize-y')}
              maxLength={4000}
              placeholder="Hi {{name}}, thank you for reporting {{reference}}."
              {...bodyField}
              ref={(node) => {
                bodyField.ref(node);
                bodyRef.current = node;
              }}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Insert">
            {SAVED_REPLY_REPORT_VARIABLES.map((variable) => (
              <button
                tabIndex={0}
                key={variable.key}
                type="button"
                className={btnCls}
                // Keep the cursor where it is in the text being written.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insertVariable(variable.key)}
              >
                {`Insert ${variable.label.toLowerCase()}`}
              </button>
            ))}
          </div>
          {problems[0] ? <p className="m-0 text-xs text-warn">{problems[0].message}</p> : null}
          {body.trim() ? (
            <section
              aria-label={`Preview for ${record.reference}`}
              className="rounded-lg border border-edge bg-panel2 p-3"
            >
              <TemplateText segments={preview} />
            </section>
          ) : null}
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
