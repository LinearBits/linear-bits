import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { countLabel } from '@/lib/utils/plural';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import {
  applySharedBoard,
  clearShareFromLocation,
  decodeBoardShare,
  readShareFromLocation,
  type SharedBoard,
} from './ideaBoardShare';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { noteSize } from './ideaBoardSurfaceModel';

type Size = { width: number; height: number };
type Reveal = (point: Point, size: Size) => void;

/** A tool asked for before the board could show it (hidden, or still loading). */
export type PendingToolRequest = { kind: 'interview' | 'tool'; id: string; add: boolean };

/**
 * `?card=<id>` (Copy link to card): select the card and fly to it once it
 * exists, on whichever page it is (the board turns to that page first).
 */
export function useIdeaBoardCardLink({
  active,
  ready,
  notesById,
  board,
  selectNotes,
  reveal,
  notify,
}: {
  active: boolean;
  ready: boolean;
  notesById: ReadonlyMap<string, IdeaNote>;
  board: Pick<
    IdeaBoardApi,
    'allNotes' | 'pageOf' | 'activePage' | 'setActivePage' | 'awaitingRoom'
  >;
  selectNotes: (ids: string[]) => void;
  reveal: Reveal;
  notify?: ((message: string) => void) | undefined;
}) {
  const cardLinkRef = useRef(
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('card'),
  );
  const { allNotes, pageOf, activePage, setActivePage, awaitingRoom } = board;
  const turnedPageRef = useRef(false);
  useEffect(() => {
    const id = cardLinkRef.current;
    if (!id || !ready || !active) return;
    const dropParam = () => {
      cardLinkRef.current = null;
      const url = new URL(window.location.href);
      url.searchParams.delete('card');
      window.history.replaceState(window.history.state, '', url.toString());
    };
    const note = notesById.get(id);
    if (!note) {
      const elsewhere = allNotes.find((item) => item.id === id);
      if (elsewhere && pageOf(elsewhere) !== activePage) {
        turnedPageRef.current = true;
        setActivePage(pageOf(elsewhere));
      } else if (!elsewhere && !awaitingRoom) {
        dropParam();
        notify?.('That card is no longer on this board');
      }
      return;
    }
    dropParam();
    const show = () => {
      selectNotes([id]);
      reveal({ x: note.x, y: note.y }, noteSize(note));
    };
    if (turnedPageRef.current) {
      requestAnimationFrame(() => requestAnimationFrame(show));
      return;
    }
    selectNotes([id]);
    requestAnimationFrame(() => reveal({ x: note.x, y: note.y }, noteSize(note)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active, notesById, allNotes, awaitingRoom]);
}

/**
 * A `#board=` link (Strudel-style URL state) offers its board once the room is
 * ready; nothing is written until the viewer says so.
 */
export function useIdeaBoardShareLink({
  active,
  ready,
  canEdit,
  boardRef,
  centerWorld,
  notify,
  fit,
}: {
  active: boolean;
  ready: boolean;
  canEdit: boolean;
  boardRef: MutableRefObject<IdeaBoardApi>;
  centerWorld: () => Point;
  notify: (message: string) => void;
  fit: () => unknown;
}) {
  const sharedImportRef = useRef(false);
  const [pendingShare, setPendingShare] = useState<SharedBoard | null>(null);
  const acceptShare = () => {
    const shared = pendingShare;
    setPendingShare(null);
    if (!shared) return;
    boardRef.current.checkpoint();
    const applied = applySharedBoard(boardRef.current, shared, centerWorld());
    if (applied.refused) {
      notify(applied.refused);
      return;
    }
    notify(
      `Added the shared board — ${countLabel(applied.noteIds.length, 'card')}${applied.shortfall ? ` (${applied.shortfall})` : ''}`,
    );
    requestAnimationFrame(fit);
  };
  useEffect(() => {
    if (!active || !ready || !canEdit || sharedImportRef.current) return;
    const payload = readShareFromLocation();
    if (!payload) return;
    sharedImportRef.current = true;
    void decodeBoardShare(payload).then((shared) => {
      clearShareFromLocation();
      if (!shared) {
        notify('That share link could not be read');
        return;
      }
      setPendingShare(shared);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the link once the board can take it, not per notify
  }, [active, ready, canEdit]);
  return { pendingShare, acceptShare, dismissShare: () => setPendingShare(null) };
}
