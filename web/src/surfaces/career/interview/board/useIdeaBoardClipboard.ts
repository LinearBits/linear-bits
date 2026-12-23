/**
 * Copy, cut and paste on the board (React Flow's copy-paste example): cards
 * and the links between them travel as JSON on the system clipboard, so they
 * paste into another board too. Plain text pastes as a note, an in-app link as
 * its live card, images as image cards.
 */
import { useEffect, useRef, type MutableRefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { presetFromAppUrl } from './appEntities/appEntityRegistry';
import { copyIdeaSelection, parseIdeaClipboard, type IdeaClipboard } from './ideaBoardClipboard';
import { clipboardCapNotice } from './boardCapNotices';
import { COMMENT_PASTE_NOTICE, guestMayAdd } from './boardSharePolicy';
import { isLocked } from './ideaBoardNavigation';
import { referenceCodeHidden } from './ideaNodeKinds';
import { withoutRoomHints } from './ideaBoardViewer';
import { EDITABLE, TOOL_BODIES } from './ideaBoardSurfaceModel';

type AddNote = (
  section?: IdeaSection,
  requested?: IdeaNotePreset,
  customPoint?: { x: number; y: number },
) => string | undefined;

/** What copy and paste read or do, as of this render. */
export interface IdeaBoardClipboardContext {
  active: boolean;
  board: IdeaBoardApi;
  presentingRef: MutableRefObject<boolean>;
  /** The last copied selection, for pastes with nothing usable on the system clipboard. */
  clipboardRef: MutableRefObject<IdeaClipboard | null>;
  /**
   * Where the pointer is over the board now (pastes land there), or null off
   * it. Read at paste time: a camera move since the last pointer move (a fit,
   * a zoom key, a follow, a wheel pan) must not send the paste off screen.
   */
  pointerWorld: () => Point | null;
  centerWorld: () => Point;
  selectedNoteIds: () => string[];
  clearSelection: () => void;
  pasteClip: (clip: IdeaClipboard, anchor: Point) => void;
  addImageFiles: (files: readonly File[], point: { x: number; y: number }) => void;
  addNote: AddNote;
  centredAt: (point: Point, preset: IdeaNotePreset) => Point;
  /** A candidate under hidden hints: memory rooms copy nameless (`withoutRoomHints`). */
  hideRoomNames?: boolean | undefined;
  /** The board's live notice: a copy the clipboard cap cut short says so. */
  notify?: ((message: string) => void) | undefined;
}

export function useIdeaBoardClipboard(context: IdeaBoardClipboardContext) {
  const {
    active,
    board,
    presentingRef,
    clipboardRef,
    pointerWorld,
    centerWorld,
    selectedNoteIds,
    clearSelection,
    pasteClip,
    addImageFiles,
    addNote,
    centredAt,
    hideRoomNames = false,
    notify,
  } = context;
  const runtime = useAppRuntime();
  // Copy, cut and paste (React Flow's copy-paste example): cards and the links
  // between them travel as JSON on the system clipboard, so they paste into
  // another board too. Plain text pastes as a note, images as image cards.
  const clipboardHandlersRef = useRef<{
    copy: (event: ClipboardEvent) => void;
    paste: (event: ClipboardEvent) => void;
  } | null>(null);
  clipboardHandlersRef.current = {
    copy: (event) => {
      const target = (event.target as Element | null) ?? document.activeElement;
      if (target instanceof Element && target.closest(`${EDITABLE}, ${TOOL_BODIES}`)) return;
      if (window.getSelection?.()?.toString()) return;
      const ids = selectedNoteIds();
      const copied = copyIdeaSelection(board, ids);
      if (!copied) return;
      // A reference solution this viewer may not read travels without its code.
      const withheld = new Set(
        board.notes.filter((note) => referenceCodeHidden(note, runtime)).map((note) => note.id),
      );
      const notes = withheld.size
        ? copied.notes.map((note) =>
            withheld.has(note.id) ? { ...note, body: '', blocksJson: '', rich: '' } : note,
          )
        : copied.notes;
      // A memory room a candidate may not see named travels without its name and cue.
      const rooms = hideRoomNames ? copied.notes.filter((note) => note.kind === 'room') : [];
      for (const room of rooms) withheld.add(room.id);
      const clip = withheld.size
        ? { ...copied, notes: rooms.length ? withoutRoomHints(notes) : notes }
        : copied;
      event.preventDefault();
      clipboardRef.current = clip;
      event.clipboardData?.setData('text/plain', JSON.stringify(clip));
      const cut = event.type === 'cut' && board.canEdit;
      // One copy carries MAX_CLIPBOARD_NOTES cards: say so when the selection was bigger.
      const wanted = new Set(ids);
      const selected = board.notes.filter((note) => wanted.has(note.id)).length;
      if (selected > copied.notes.length)
        notify?.(clipboardCapNotice(cut ? 'Cut' : 'Copied', copied.notes.length, selected));
      if (cut) {
        // A locked card is copied but stays on the board, as Delete leaves it,
        // and so does a card copied without its code or its room's hints.
        const locked = new Set(board.notes.filter(isLocked).map((note) => note.id));
        for (const id of withheld) locked.add(id);
        // The clipboard holds at most MAX_CLIPBOARD_NOTES cards: the rest stay put.
        const copiedIds = new Set(copied.notes.map((note) => note.id));
        board.checkpoint();
        board.removeItems({ notes: ids.filter((id) => copiedIds.has(id) && !locked.has(id)) });
        clearSelection();
      }
    },
    paste: (event) => {
      const target = (event.target as Element | null) ?? document.activeElement;
      if (target instanceof Element && target.closest(`${EDITABLE}, ${TOOL_BODIES}`)) return;
      if (!board.canEdit || presentingRef.current) return;
      const data = event.clipboardData;
      const text = data?.getData('text/plain') ?? '';
      const files = Array.from(data?.files ?? []).filter((file) => file.type.startsWith('image/'));
      const anchor = pointerWorld() ?? centerWorld();
      const clip =
        parseIdeaClipboard(text) ?? (!text && !files.length ? clipboardRef.current : null);
      if (clip) {
        event.preventDefault();
        pasteClip(clip, anchor);
        return;
      }
      if (files.length) {
        event.preventDefault();
        // Comment access adds plain notes only: say so rather than drop the image.
        if (!guestMayAdd(board.guestAccess, 'image')) {
          notify?.(COMMENT_PASTE_NOTICE);
          return;
        }
        addImageFiles(files, anchor);
        return;
      }
      const trimmed = text.trim();
      if (!trimmed) return;
      event.preventDefault();
      // An in-app link becomes the live card for what it names, not a text note
      // (under comment access, which cannot add that card, a note with the link).
      const appPreset = presetFromAppUrl(trimmed);
      if (appPreset && guestMayAdd(board.guestAccess, appPreset.kind ?? 'idea')) {
        addNote(undefined, appPreset, centredAt(anchor, appPreset));
        return;
      }
      const [first = '', ...rest] = trimmed.split(/\r?\n/);
      addNote(
        undefined,
        {
          kind: 'idea',
          color: 'sun',
          title: first.slice(0, 100),
          body: rest.join('\n').trim().slice(0, 4000),
        },
        { x: anchor.x, y: anchor.y },
      );
    },
  };
  useEffect(() => {
    if (!active) return;
    const copy = (event: ClipboardEvent) => clipboardHandlersRef.current?.copy(event);
    const paste = (event: ClipboardEvent) => clipboardHandlersRef.current?.paste(event);
    window.addEventListener('copy', copy);
    window.addEventListener('cut', copy);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('copy', copy);
      window.removeEventListener('cut', copy);
      window.removeEventListener('paste', paste);
    };
  }, [active]);
}
