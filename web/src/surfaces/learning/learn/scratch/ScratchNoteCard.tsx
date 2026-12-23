import { useEffect, useMemo, useRef, useState } from 'react';
import { NotebookPenIcon } from 'lucide-react';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  setItemNote,
  subscribeItemNote,
  useNotesSyncStatus,
  useNoteStaysOnDevice,
  useScratchNoteUpdatedAt,
} from '@/store/persistence/notes';
import {
  blocksJsonFromMarkdown,
  decodePadNote,
  encodePadNote,
  noteBlocksHaveContent,
  plainTextFromNoteBlocks,
} from '@/store/persistence/scratchNoteBlocks';
import {
  setGuestScratchNote,
  setVisitScratchNote,
  useGuestScratchNote,
  useVisitScratchNote,
} from '@/store/persistence/multiScratchStore';
import { formatNoteDate } from '@/surfaces/learning/learn/notes/noteDate';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { countLabel } from '@/lib/utils/plural';
import { DEFAULT_SCRATCH_NOTE_ID, SCRATCH_NOTE_MAX_BYTES } from './scratchNote';
import { ScratchBlockNote, noteEditorHasFocus, utf8Bytes } from './ScratchBlockNote';

function formatUpdated(at: number | undefined): string | null {
  return at ? formatNoteDate(at) : null;
}

/** The pad body as a block document, plus a revision that remounts the editor on adoption. */
function readPad(): string {
  return decodePadNote(getItemNote(SCRATCH_PAD_ITEM_ID)).blocksJson;
}

/**
 * The free-form scratch note. One reserved row in the notes store
 * ({@link SCRATCH_PAD_ITEM_ID}), so it autosaves in this browser and, with Pro,
 * syncs to the account through the same `/api/notes` machinery as every problem
 * note. A guest's note lives on the guest pad instead.
 *
 * The editor is the block editor. The row's body leads with the plain-text
 * projection every other notes reader searches and syncs, and carries the block
 * document after it (see `encodePadNote`).
 */
export function ScratchNoteCard({ accountSyncReady }: { accountSyncReady: boolean }) {
  const access = usePersonalizationAccess();
  if (!access.canSave && access.planUnresolved) {
    return (
      <section className="scratch-page__panel" aria-label="Scratch note">
        <p role="status">Checking note save access…</p>
      </section>
    );
  }
  if (access.needsSignIn || !access.canSave) return <LocalScratchNoteCard access={access} />;
  return <SavedScratchNoteCard accountSyncReady={accountSyncReady && access.savesToAccount} />;
}

function LocalScratchNoteCard({ access }: { access: ReturnType<typeof usePersonalizationAccess> }) {
  const guestContent = useGuestScratchNote();
  const visitContent = useVisitScratchNote(DEFAULT_SCRATCH_NOTE_ID);
  const content = access.needsSignIn ? guestContent : visitContent;
  const [blankDoc] = useState(() => blocksJsonFromMarkdown(''));
  const [atLimit, setAtLimit] = useState(false);
  const doc = content || blankDoc;
  const plain = useMemo(() => plainTextFromNoteBlocks(doc), [doc]);
  const hasContent = useMemo(() => noteBlocksHaveContent(doc), [doc]);
  const onChange = (json: string) => {
    if (utf8Bytes(json) > SCRATCH_NOTE_MAX_BYTES) {
      setAtLimit(true);
      return false;
    }
    setAtLimit(false);
    if (access.needsSignIn) return setGuestScratchNote(DEFAULT_SCRATCH_NOTE_ID, json);
    setVisitScratchNote(DEFAULT_SCRATCH_NOTE_ID, json);
    return true;
  };
  return (
    <section
      className="scratch-page__panel ph-no-capture"
      data-analytics-sensitive="true"
      aria-label="Scratch note"
    >
      <div className="scratch-page__panel-head">
        <span className="scratch-page__panel-title" role="heading" aria-level={2}>
          <NotebookPenIcon aria-hidden="true" /> Scratch note
        </span>
        <span className="scratch-page__panel-hint">
          {access.needsSignIn ? 'Saved in this browser' : 'For this visit only'}
        </span>
      </div>
      <div className="scratch-page__panel-body">
        <ScratchBlockNote value={doc} onChange={onChange} label="Scratch note" />
        <div className="scratch-note__foot">
          <span className="scratch-note__meta">
            {!hasContent ? <span>Nothing here yet</span> : null}
            <span className="scratch-note__count">{countLabel(plain.length, 'char')}</span>
            <span role="status">
              {atLimit ? 'Note is at its size limit — the last change was not kept' : ''}
            </span>
          </span>
          <SaveToAccountHint source="scratch-note" what="notes" />
        </div>
      </div>
    </section>
  );
}

function SavedScratchNoteCard({ accountSyncReady }: { accountSyncReady: boolean }) {
  const [doc, setDoc] = useState(readPad);
  // Bumped when the store's value replaces the document under the editor.
  const [revision, setRevision] = useState(0);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [atLimit, setAtLimit] = useState(false);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const reconcileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (reconcileTimerRef.current) clearTimeout(reconcileTimerRef.current);
    },
    [],
  );
  const updatedLabel = formatUpdated(useScratchNoteUpdatedAt());
  const { health } = useNotesSyncStatus();
  const deviceOnly = useNoteStaysOnDevice(SCRATCH_PAD_ITEM_ID);
  let saveStatus = 'saved on this device';
  if (accountSyncReady && !deviceOnly) {
    if (health === 'synced') saveStatus = 'synced to your account';
    else if (health === 'pending') saveStatus = 'waiting to sync';
    else if (health === 'error' || health === 'signed-out') saveStatus = 'account sync paused';
    else saveStatus = 'syncs to your account';
  }
  const plain = useMemo(() => plainTextFromNoteBlocks(doc), [doc]);
  const hasContent = useMemo(() => noteBlocksHaveContent(doc), [doc]);

  const adopt = (body: string) => {
    setDoc(decodePadNote(body).blocksJson);
    setRevision((current) => current + 1);
  };

  // A server pull (or another tab) rewrites the note under the mounted editor.
  // Adopt the body the event carries — the store is not yet committed when the
  // notification fires — unless the editor has focus, so a pull never rewrites
  // text mid-keystroke.
  useEffect(
    () =>
      subscribeItemNote(SCRATCH_PAD_ITEM_ID, (body) => {
        if (noteEditorHasFocus(editorRef.current)) return;
        adopt(body ?? '');
      }),
    [],
  );

  const onChange = (json: string) => {
    const encoded = encodePadNote(json);
    // The cap is on what is persisted — projection plus blocks — and an edit
    // past it is not saved rather than cut mid-document.
    if (utf8Bytes(encoded) > SCRATCH_NOTE_MAX_BYTES) {
      setAtLimit(true);
      return false;
    }
    setAtLimit(false);
    setDoc(json);
    if (confirmingClear) setConfirmingClear(false);
    if (encoded === getItemNote(SCRATCH_PAD_ITEM_ID)) return true;
    // Emptying by deletion must tombstone like the Clear button does: the push
    // is upsert-only and simply omits empty bodies, so a bare setItemNote('')
    // leaves the server row alive to resurrect on the next hydrate.
    if (encoded) setItemNote(SCRATCH_PAD_ITEM_ID, encoded);
    else clearItemNote(SCRATCH_PAD_ITEM_ID);
    return true;
  };

  // A pull skipped while the editor was focused is reconciled here: every edit
  // writes through, so after blur the store differs from the document only when
  // a pull was skipped — this can only adopt a newer note. It waits out the
  // editor's own change debounce so the last keystrokes are written first.
  const onFocusLeave = () => {
    if (reconcileTimerRef.current) clearTimeout(reconcileTimerRef.current);
    reconcileTimerRef.current = setTimeout(() => {
      reconcileTimerRef.current = null;
      if (noteEditorHasFocus(editorRef.current)) return;
      const stored = getItemNote(SCRATCH_PAD_ITEM_ID);
      if (stored !== encodePadNote(docRef.current)) adopt(stored);
    }, 300);
  };

  const clear = () => {
    clearItemNote(SCRATCH_PAD_ITEM_ID);
    setDoc(blocksJsonFromMarkdown(''));
    setRevision((current) => current + 1);
    setAtLimit(false);
    setConfirmingClear(false);
  };

  return (
    <section
      className="scratch-page__panel ph-no-capture"
      data-analytics-sensitive="true"
      aria-label="Scratch note"
    >
      <div className="scratch-page__panel-head">
        <span className="scratch-page__panel-title" role="heading" aria-level={2}>
          <NotebookPenIcon aria-hidden="true" /> Scratch note
        </span>
        <span className="scratch-page__panel-hint" aria-live="polite">
          Autosaves as you type · {saveStatus}
        </span>
      </div>
      <div className="scratch-page__panel-body" ref={editorRef}>
        <ScratchBlockNote
          key={revision}
          value={doc}
          onChange={onChange}
          onFocusLeave={onFocusLeave}
          label="Scratch note"
        />
        <div className="scratch-note__foot">
          <span className="scratch-note__meta">
            {/* A note restored from a legacy device key has text but no
                timestamp — "Saved" beats claiming the pad is empty. */}
            {updatedLabel ? (
              <span>Updated {updatedLabel}</span>
            ) : (
              <span>{hasContent ? 'Saved' : 'Nothing here yet'}</span>
            )}
            <span className="scratch-note__count">{countLabel(plain.length, 'char')}</span>
            {/* Always mounted: a live region inserted with its text is often not announced. */}
            <span role="status">
              {atLimit ? 'Note is at its size limit — the last change was not saved' : ''}
            </span>
          </span>
          <SaveToAccountHint source="scratch-note" what="notes" />
          {hasContent ? (
            <span className="scratch-note__actions">
              {/* Two-step: the note is the learner's own writing and there is no undo. */}
              {confirmingClear ? (
                <>
                  <button
                    tabIndex={0}
                    type="button"
                    className="scratch-note__danger"
                    onClick={clear}
                  >
                    Confirm clear
                  </button>
                  <button tabIndex={0} type="button" onClick={() => setConfirmingClear(false)}>
                    Keep
                  </button>
                </>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  className="scratch-note__danger"
                  onClick={() => setConfirmingClear(true)}
                >
                  Clear note
                </button>
              )}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}
