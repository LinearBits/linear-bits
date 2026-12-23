import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, CopyIcon, Trash2Icon } from 'lucide-react';
import {
  type ScratchItem,
  setGuestScratchNote,
  setVisitScratchNote,
  updateScratch,
  useVisitScratchNote,
} from '@/store/persistence/multiScratchStore';
import {
  appendNoteBlocks,
  blocksJsonFromMarkdown,
  noteBlocksHaveContent,
  noteBlocksJson,
  plainTextFromNoteBlocks,
} from '@/store/persistence/scratchNoteBlocks';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { countLabel } from '@/lib/utils/plural';
import { SCRATCH_NOTE_MAX_BYTES } from '../scratchNote';
import { ScratchBlockNote, utf8Bytes } from '../ScratchBlockNote';
import { ScratchBindingChips } from './ScratchBindingChips';

/**
 * A note tab: a block-editor document stored on the scratch itself (this
 * device). Only the pinned My Notes tab rides the account-synced notes row, and
 * it renders through ScratchNoteCard instead.
 */
export function ScratchMarkdownWorkspace({ scratch }: { scratch: ScratchItem }) {
  const { canSave, needsSignIn, planUnresolved } = usePersonalizationAccess();
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [atLimit, setAtLimit] = useState(false);
  // Bumped when Clear replaces the document under the editor.
  const [revision, setRevision] = useState(0);
  const [blankDoc] = useState(() => blocksJsonFromMarkdown(''));
  const visitContent = useVisitScratchNote(scratch.id);
  const { copied, copy } = useCopyFeedback();
  // The store migrates older text notes on load; this only guards a row that
  // reached the editor some other way. Only a viewer who cannot save yet
  // (identity settling, read-only staff view) keeps a note for this visit.
  const transient = !canSave && !needsSignIn;
  useEffect(() => {
    if (transient || !visitContent || !noteBlocksHaveContent(visitContent)) return;
    // Saving turning on mid-visit keeps what was typed this visit: alone when the pad
    // was empty, after the saved note when it was not. A merge past the byte cap
    // leaves the visit note in place rather than truncating either side.
    const stored = noteBlocksJson(scratch.content);
    const content = noteBlocksHaveContent(stored)
      ? appendNoteBlocks(stored, visitContent)
      : visitContent;
    if (utf8Bytes(content) > SCRATCH_NOTE_MAX_BYTES) return;
    updateScratch(scratch.id, { content, noteFormat: 'blocks' });
    setVisitScratchNote(scratch.id, '');
  }, [scratch.content, scratch.id, transient, visitContent]);
  const doc = useMemo(
    () => (transient ? visitContent || blankDoc : noteBlocksJson(scratch.content)),
    [blankDoc, scratch.content, transient, visitContent],
  );
  const plain = useMemo(() => plainTextFromNoteBlocks(doc), [doc]);
  const hasContent = useMemo(() => noteBlocksHaveContent(doc), [doc]);
  const words = plain.trim() ? plain.trim().split(/\s+/).length : 0;

  const onChange = (json: string) => {
    if (utf8Bytes(json) > SCRATCH_NOTE_MAX_BYTES) {
      setAtLimit(true);
      return false;
    }
    setAtLimit(false);
    if (confirmingClear) setConfirmingClear(false);
    if (needsSignIn) return setGuestScratchNote(scratch.id, json);
    if (transient) setVisitScratchNote(scratch.id, json);
    else if (json !== scratch.content)
      updateScratch(scratch.id, { content: json, noteFormat: 'blocks' });
    return true;
  };

  const clear = () => {
    const empty = blocksJsonFromMarkdown('');
    if (needsSignIn) setGuestScratchNote(scratch.id, empty);
    else if (transient) setVisitScratchNote(scratch.id, empty);
    else updateScratch(scratch.id, { content: empty, noteFormat: 'blocks' });
    setRevision((current) => current + 1);
    setAtLimit(false);
    setConfirmingClear(false);
  };

  if (!canSave && planUnresolved) {
    return (
      <section className="scratch-page__panel p-6" aria-label="Scratch note">
        <p role="status">Checking note save access…</p>
      </section>
    );
  }

  return (
    <div className="scratch-markdown-workspace flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      <div className="scratch-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-edge/60 bg-panel/40 px-4 py-2 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-3">
          <input
            type="text"
            value={scratch.title}
            onChange={(e) => updateScratch(scratch.id, { title: e.target.value })}
            aria-label="Note title"
            placeholder="Note Title"
            className="h-7 min-w-[140px] max-w-[280px] rounded border border-transparent bg-transparent px-1.5 text-sm font-semibold text-ink outline-none transition-colors hover:border-edge focus:border-accent focus:bg-bg/80"
          />
          <ScratchBindingChips scratch={scratch} />
        </div>

        <div className="flex items-center gap-2">
          <SaveToAccountHint source="scratch-note" what="notes" />
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copy(plain)}
            className="flex items-center gap-1 rounded-md border border-edge/60 bg-panel px-2 py-1 text-xs text-ink3 hover:text-ink hover:border-edge"
            title="Copy the note as text"
            aria-label="Copy note text"
          >
            {copied ? (
              <CheckIcon className="h-3 w-3 text-good" />
            ) : (
              <CopyIcon className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {hasContent ? (
            <div className="flex items-center gap-1.5 border-l border-edge/60 pl-2">
              {/* Two-step: the note is the learner's own writing and there is no undo. */}
              {confirmingClear ? (
                <>
                  <button
                    tabIndex={0}
                    type="button"
                    className="rounded bg-bad/15 px-2 py-1 text-xs font-semibold text-bad hover:bg-bad/25"
                    onClick={clear}
                  >
                    Confirm clear
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className="rounded bg-edge/60 px-2 py-1 text-xs text-ink hover:bg-edge"
                    onClick={() => setConfirmingClear(false)}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  className="flex items-center gap-1 rounded-md border border-edge/60 bg-panel px-2 py-1 text-xs text-ink3 hover:border-bad/40 hover:text-bad"
                  onClick={() => setConfirmingClear(true)}
                  title="Clear note"
                  aria-label="Clear note"
                >
                  <Trash2Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">Clear note</span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <ScratchBlockNote key={revision} value={doc} onChange={onChange} label="Scratch note" />

      <div className="flex items-center justify-between border-t border-edge/50 bg-panel/70 px-4 py-1.5 text-xs text-ink3">
        <div className="flex items-center gap-2">
          <span>
            {words} {words === 1 ? 'word' : 'words'}
          </span>
          <span>·</span>
          <span>{countLabel(plain.length, 'character')}</span>
          <span>·</span>
          <span>{transient ? 'For this visit only' : 'Saved in this browser'}</span>
          <span role="status" className="font-semibold text-bad">
            {atLimit ? 'Size limit reached — the last change was not saved' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
