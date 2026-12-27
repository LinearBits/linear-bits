/**
 * Saved replies for the support composer: a filterable picker that drops a
 * canned answer into the draft with the reporter's name and the reference filled
 * in, and asks for anything else the reply needs.
 *
 * The list is shared across the team and fetched when the picker first opens,
 * not on every report: it changes when someone edits it, not as you triage.
 */
import { isImeComposing } from '@/lib/utils/keyboard';
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { BookmarkPlusIcon, MessageSquareQuoteIcon } from 'lucide-react';
import { searchTemplates } from '@linearbits/shared/templates';
import {
  listFeedbackSavedReplies,
  markFeedbackSavedReplyUsed,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import {
  type AdminFeedbackRecord,
  type FeedbackSavedReply,
} from '@linearbits/shared/feedback/types';
import { btnCls, ErrorRetry, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { SavedRepliesManager } from './SavedRepliesManager';
import { SavedReplyFillDialog } from './SavedReplyFillDialog';
import {
  fillSavedReply,
  READY_REPLIES,
  savedReplyHasBlanks,
  savedReplyTemplate,
  type SavedReplyTemplate,
} from './savedReplyTemplates';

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
  const [filling, setFilling] = useState<SavedReplyTemplate | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const readyId = useId();
  const ready = useMemo(() => searchTemplates(READY_REPLIES, query), [query]);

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

  const countUse = (id: string) => {
    if (!rows?.some((row) => row.id === id)) return;
    markFeedbackSavedReplyUsed(id);
    setRows(
      (current) =>
        current?.map((row) => (row.id === id ? { ...row, useCount: row.useCount + 1 } : row)) ??
        null,
    );
  };

  const pick = (template: SavedReplyTemplate) => {
    setOpen(false);
    if (savedReplyHasBlanks(template)) {
      setFilling(template);
      return;
    }
    onInsert(fillSavedReply(template.payload.body, record));
    countUse(template.id);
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
              if (e.key !== 'Enter' || isImeComposing(e)) return;
              const first = filtered[0] ? savedReplyTemplate(filtered[0]) : ready[0];
              if (!first) return;
              e.preventDefault();
              pick(first);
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
            <ul className="max-h-52 space-y-1 overflow-y-auto" aria-label="Saved replies">
              {filtered.map((reply) => (
                <li key={reply.id}>
                  <ReplyRow
                    title={reply.title}
                    detail={reply.body}
                    onPick={() => pick(savedReplyTemplate(reply))}
                  />
                </li>
              ))}
            </ul>
          )}
          {ready.length > 0 ? (
            <section aria-labelledby={readyId} className="border-t border-edge pt-2">
              <h3 id={readyId} className="m-0 px-2 pb-1 text-xs font-semibold text-ink2">
                Ready to use
              </h3>
              <ul className="max-h-40 space-y-1 overflow-y-auto" aria-labelledby={readyId}>
                {ready.map((template) => (
                  <li key={template.id}>
                    <ReplyRow
                      title={template.title}
                      detail={template.when ?? ''}
                      onPick={() => pick(template)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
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
          record={record}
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
      {filling ? (
        <SavedReplyFillDialog
          template={filling}
          record={record}
          onClose={() => {
            setFilling(null);
            requestAnimationFrame(() => buttonRef.current?.focus());
          }}
          onInsert={(text) => {
            setFilling(null);
            onInsert(text);
            countUse(filling.id);
          }}
        />
      ) : null}
    </>
  );
}

function ReplyRow({
  title,
  detail,
  onPick,
}: {
  title: string;
  detail: string;
  onPick: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="block w-full rounded-lg px-2 py-1.5 text-start transition hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 motion-reduce:transition-none pointer-coarse:min-h-11"
      onClick={onPick}
    >
      <span className="block truncate text-xs font-semibold text-ink">{title}</span>
      <span className="block truncate text-xs text-ink3">{detail}</span>
    </button>
  );
}
