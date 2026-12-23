import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  getItemNote,
  setItemNote,
  subscribeItemNote,
  useNoteStaysOnDevice,
} from '@/store/persistence/notes';
import type { NotesPayload } from '@/lib/session/subdocProtocol';
import { StudioBadge } from '@/shell/studioPrimitives';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { renderNotesMarkdown } from './notesMarkdown';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';

import { Hint, TextArea, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useSubDocSyncContext } from '@/surfaces/collaboration/collab/sync/SubDocSyncProvider';
import { parseNotesEnvelope, writeNotesEnvelope, type NotesEngine } from './notesEnvelope';
import { blocksFromJson, plainTextFromBlocks } from '@linearbits/block-editor/serialize';
import { draftRawPlainText, parseDraftRaw } from '@linearbits/draft-editor/raw';
import { RichNoteDialogSlot } from '@/components/shared/surfaceSlots';

const DraftNotesEditor = lazy(() =>
  import('@linearbits/draft-editor').then((mod) => ({ default: mod.DraftNotesEditor })),
);

async function convertNotes(from: NotesEngine, to: NotesEngine, body: string): Promise<string> {
  if (from === to) return body;
  let plain = body;
  if (from === 'draft') {
    plain = (await import('@linearbits/draft-editor')).plainTextFromDraftRaw(body);
  } else if (from === 'block') {
    plain = (await import('@linearbits/block-editor')).plainTextFromBlocks(body);
  }
  if (to === 'text') return plain;
  if (to === 'draft') return (await import('@linearbits/draft-editor')).draftRawFromPlain(plain);
  return (await import('@linearbits/block-editor')).blocksJsonFromPlain(plain);
}

/** Whether the note holds more than lines of text: a conversion keeps only the text. */
function notesHaveFormatting(engine: NotesEngine, body: string): boolean {
  if (engine === 'block') {
    return blocksFromJson(body).some(
      (block) => block.type !== 'paragraph' || /<(?!br\s*\/?>)[a-z]/i.test(block.content || ''),
    );
  }
  if (engine === 'draft') {
    return (parseDraftRaw(body)?.blocks ?? []).some(
      (block) =>
        block.type !== 'unstyled' ||
        block.depth > 0 ||
        block.inlineStyleRanges.length > 0 ||
        block.entityRanges.length > 0,
    );
  }
  return false;
}

const ENGINE_LABEL: Record<NotesEngine, string> = { text: 'Text', draft: 'Draft', block: 'Blocks' };

type NotesMode = 'write' | 'preview';

const QUICK_CHIPS = [
  { id: 'invariant', label: 'Invariant', prefix: 'Invariant · ' },
  { id: 'edge', label: 'Edge case', prefix: 'Edge case · ' },
  { id: 'reminder', label: 'Reminder', prefix: 'Reminder · ' },
] as const;

/** Visualize / freeform Notes panel; Mistakes has its own panel body. */
export function NotesPanelBody() {
  const collab = useCanvasCollabOptional();
  if (collab?.isCollaborating) return <SharedNotesBody />;
  return <LocalNotesBody />;
}

function QuickInsertChips({
  disabled,
  onInsert,
}: {
  disabled?: boolean;
  onInsert: (prefix: string) => void;
}) {
  return (
    <div className="notes-panel__chips flex shrink-0 flex-wrap items-center gap-1 border-b border-border/40 px-1.5 py-1">
      {QUICK_CHIPS.map((chip) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={chip.id}
          type="button"
          disabled={disabled}
          onClick={() => onInsert(chip.prefix)}
          className={cn(
            chromeText.xs,
            'rounded-md border border-edge/80 bg-panel2 px-1.5 py-0.5 font-medium text-ink2 transition-colors',
            'hover:border-edge hover:bg-panel hover:text-ink',
            'disabled:pointer-events-none disabled:opacity-40',
          )}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}

function ModeToggle({ mode, onChange }: { mode: NotesMode; onChange: (mode: NotesMode) => void }) {
  return (
    <div
      role="group"
      aria-label="Notes mode"
      className="flex items-center gap-0.5 rounded-md bg-panel2 p-0.5"
    >
      {(['write', 'preview'] as const).map((m) => (
        <button
          tabIndex={0}
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
          className={cn(
            chromeText.xs,
            'rounded px-1.5 py-0.5 font-medium capitalize transition-colors',
            mode === m ? 'bg-panel text-ink shadow-sm' : 'text-muted-foreground hover:text-ink',
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
}

function NotesPreview({ text }: { text: string }) {
  // renderNotesMarkdown escapes HTML first, then applies a small markdown subset.
  const html = renderNotesMarkdown(text);
  if (!html) {
    return (
      <div className="notes-panel__preview flex min-h-0 flex-1 items-center justify-center px-3 text-center text-muted-foreground">
        <p className={chromeText.sm}>Nothing to preview yet — switch to Write and jot a note.</p>
      </div>
    );
  }
  return (
    <div
      className="notes-panel__preview nowheel min-h-0 flex-1 overflow-auto px-2.5 py-2 text-ink"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function appendChipLine(text: string, prefix: string): string {
  const trimmedEnd = text.replace(/\s+$/, '');
  if (!trimmedEnd) return prefix;
  return `${trimmedEnd}\n${prefix}`;
}

/**
 * Editor state both bodies share: the write/preview mode, the textarea ref, and
 * the quick-chip insert (append the chip's line, back to Write, caret at the end).
 */
function useNotesEditor(text: string, write: (next: string) => void, readOnly = false) {
  const [mode, setMode] = useState<NotesMode>('write');
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const onInsert = (prefix: string) => {
    if (readOnly) return;
    const next = appendChipLine(text, prefix);
    write(next);
    setMode('write');
    requestAnimationFrame(() => {
      const el = taRef.current;
      if (!el) return;
      el.focus();
      const pos = next.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return { mode, setMode, taRef, onInsert };
}

function EngineToggle({
  engine,
  disabled,
  onChange,
}: {
  engine: NotesEngine;
  disabled?: boolean;
  onChange: (engine: NotesEngine) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Notes editor"
      className="flex items-center gap-0.5 rounded-md bg-panel2 p-0.5"
    >
      {(['text', 'draft', 'block'] as const).map((next) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={next}
          type="button"
          disabled={disabled}
          aria-pressed={engine === next}
          onClick={() => onChange(next)}
          className={cn(
            chromeText.xs,
            'rounded px-1.5 py-0.5 font-medium capitalize transition-colors',
            engine === next
              ? 'bg-panel text-ink shadow-sm'
              : 'text-muted-foreground hover:text-ink',
            'disabled:pointer-events-none disabled:opacity-40',
          )}
        >
          {next === 'block' ? 'Blocks' : next}
        </button>
      ))}
    </div>
  );
}

/**
 * Characters of the note itself. A Draft or Blocks body is the editor's JSON,
 * and counting that showed ~100 for a one-word note.
 */
function notesTextLength(engine: NotesEngine, body: string): number {
  if (engine === 'block') return plainTextFromBlocks(body).length;
  if (engine === 'draft') return draftRawPlainText(body).length;
  return body.length;
}

function SharedNotesBody() {
  const sync = useSubDocSyncContext();
  const text = (sync.payload as NotesPayload).text ?? '';
  const parsed = parseNotesEnvelope(text);
  const chooseRef = useRef(0);
  const textRef = useRef(text);
  textRef.current = text;
  const [richOpen, setRichOpen] = useState(false);
  const { mode, setMode, taRef, onInsert } = useNotesEditor(
    parsed.body,
    (next) => sync.setPayload({ text: next }),
    sync.readOnly || parsed.engine !== 'text',
  );

  const chooseEngine = async (next: NotesEngine) => {
    if (next === parsed.engine || sync.readOnly) return;
    const from = parsed.engine;
    const body = parsed.body;
    // The note is shared: the conversion replaces it for every peer, with no undo.
    if (
      notesHaveFormatting(from, body) &&
      !(await requestConfirm({
        title: `Switch shared notes to ${ENGINE_LABEL[next]}?`,
        body: `Switch the shared notes to ${ENGINE_LABEL[next]}? Only their text carries over: headings, lists, checklists, code, tables, images and formatting are removed for everyone in the session.`,
        confirmLabel: 'Switch format',
      }))
    ) {
      return;
    }
    const request = ++chooseRef.current;
    void convertNotes(from, next, body).then(
      (converted) => {
        if (request !== chooseRef.current) return;
        // The converters load on demand; a note edited (here or by a peer) while
        // they did would be overwritten by the conversion of the older text.
        if (textRef.current !== text) return;
        sync.setPayload({ text: writeNotesEnvelope(next, converted) });
        if (next === 'block') setRichOpen(true);
      },
      () => {
        // A failed conversion leaves the note on the engine that is already saved.
      },
    );
  };

  const writeRich = (body: string) => {
    if (sync.readOnly) return;
    sync.setPayload({ text: writeNotesEnvelope(parsed.engine, body) });
  };

  return (
    <section className="workspace-panel workspace-panel--notes nodrag notes-panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="notes-panel__editor flex min-h-0 flex-1 flex-col overflow-hidden">
        {parsed.engine === 'text' ? (
          <QuickInsertChips disabled={sync.readOnly} onInsert={onInsert} />
        ) : null}
        {parsed.engine === 'text' ? (
          mode === 'write' ? (
            <TextArea
              ref={taRef}
              value={parsed.body}
              readOnly={sync.readOnly}
              onChange={(e) => sync.setPayload({ text: e.target.value })}
              placeholder="Notes everyone in the session can see…"
              className="min-h-0 flex-1 overflow-auto"
            />
          ) : (
            <NotesPreview text={parsed.body} />
          )
        ) : parsed.engine === 'block' ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => setRichOpen(true)}
            className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-3 py-3 text-left text-ink"
            aria-label="Open shared notes block editor"
          >
            <span className="line-clamp-5 whitespace-pre-wrap break-words">
              {plainTextFromBlocks(parsed.body) || 'Open the block editor to add shared notes…'}
            </span>
            <span className="mt-auto text-xs font-semibold text-primary">
              Edit blocks in a larger view
            </span>
          </button>
        ) : (
          <Suspense fallback={<div className="min-h-0 flex-1" />}>
            <DraftNotesEditor value={parsed.body} readOnly={sync.readOnly} onChange={writeRich} />
          </Suspense>
        )}
        <div className="notes-panel__footer flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/60 px-2 py-1">
          <Hint>
            {sync.readOnly ? 'View-only while the board is locked' : 'Shared with the session'}
          </Hint>
          <div className="flex items-center gap-1.5">
            <EngineToggle
              engine={parsed.engine}
              disabled={sync.readOnly}
              onChange={(next) => void chooseEngine(next)}
            />
            {parsed.engine === 'text' ? <ModeToggle mode={mode} onChange={setMode} /> : null}
            {sync.isLive && <StudioBadge tone="success">Live</StudioBadge>}
            <span className="notes-panel__count coach-type__meta text-muted-foreground">
              {notesTextLength(parsed.engine, parsed.body)}
            </span>
          </div>
        </div>
      </div>
      <RichNoteDialogSlot
        open={richOpen && parsed.engine === 'block'}
        onClose={() => setRichOpen(false)}
        title="Shared canvas notes"
        description={
          sync.readOnly
            ? 'Shared note · view only'
            : 'Block notes save for everyone in this session'
        }
        value={parsed.body}
        onChange={writeRich}
        readOnly={sync.readOnly}
      />
    </section>
  );
}

function LocalNotesBody() {
  const { canSave } = usePersonalizationAccess();
  const { item } = useCanvasStatic();
  const k = STORAGE_KEYS.NOTES(item.id);
  const [text, setText] = useState(() => getItemNote(item.id));
  const stayOnDevice = useNoteStaysOnDevice(item.id);
  const onChange = (v: string) => {
    setText(v);
    setItemNote(item.id, v);
  };
  const { mode, setMode, taRef, onInsert } = useNotesEditor(text, onChange);

  useEffect(() => {
    setText(getItemNote(item.id));
    setMode('write');
  }, [k, item.id, setMode]);

  // A server pull rewrites this item's note under the mounted editor. Without
  // adopting it the buffer stays stale and the next keystroke pushes it back
  // over the newer note. Skipped while the textarea has focus so a pull never
  // rewrites text someone is in the middle of typing. The body rides the event
  // because the store is not yet committed when the notification fires.
  useEffect(
    () =>
      subscribeItemNote(item.id, (body) => {
        if (taRef.current && document.activeElement === taRef.current) return;
        setText(body ?? '');
      }),
    [item.id, taRef],
  );

  // Notes are kept in this browser for guests and Free accounts, so only an
  // unsettled identity (or a read-only staff view) withholds them.
  if (!canSave) {
    return (
      <section className="workspace-panel workspace-panel--notes notes-panel">
        <p role="status">Your saved notes are unavailable until learning access can be verified.</p>
      </section>
    );
  }

  return (
    <section className="workspace-panel workspace-panel--notes nodrag notes-panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="notes-panel__editor flex min-h-0 flex-1 flex-col overflow-hidden">
        <QuickInsertChips onInsert={onInsert} />
        {mode === 'write' ? (
          <TextArea
            ref={taRef}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Jot the invariant, an edge case, a reminder…"
            className="min-h-0 flex-1 overflow-auto"
          />
        ) : (
          <NotesPreview text={text} />
        )}
        <div className="notes-panel__footer flex h-7 shrink-0 items-center justify-between gap-2 border-t border-border/60 px-2">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2">
            <Hint>
              {stayOnDevice
                ? 'This note stays on this device — it is over the 50 KB sync cap.'
                : 'Markdown-ish · autosaved'}
            </Hint>
            <SaveToAccountHint source="problem-notes" what="notes" />
          </span>
          <div className="flex items-center gap-1.5">
            <ModeToggle mode={mode} onChange={setMode} />
            <span className="notes-panel__count coach-type__meta text-muted-foreground">
              {text.length}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
