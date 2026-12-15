/**
 * Download the shared board — one implementation for Room controls, the Export
 * panel and the candidate's end-of-session summary. It reads the room's board
 * (or the host's own board before a room), and keeps the last copy once the
 * room's document is gone, so a candidate can still take their work home after
 * the interviewer ends the session. Interviewer tool cards are left out.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { ideaBoardMaps, readIdeaBoard, type IdeaBoardSnapshot } from '../board/ideaBoardDocument';
import { downloadBoardMarkdown } from '../board/ideaBoardExport';
import { boardFileName } from '../board/ideaBoardImage';
import { boardMarkdown, exportBoardJson } from '../board/ideaBoardShare';
import { withoutInterviewCards } from '../board/ideaInterviewPanels';
import { getLocalIdeaBoardDoc } from '../board/localIdeaBoardDoc';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { recordEvent } from './sessionTimeline';

export type BoardExportFormat = 'md' | 'json';

export const BOARD_EXPORT_FORMATS: readonly { id: BoardExportFormat; label: string }[] = [
  { id: 'md', label: 'Markdown' },
  { id: 'json', label: 'JSON' },
];

const TITLE = 'Collaboration board';

/** Cards a candidate could take home: everything but unrevealed interviewer cards. */
function exportableNoteCount(doc: Y.Doc): number {
  let count = 0;
  ideaBoardMaps(doc).notes.forEach((item) => {
    if (!(item instanceof Y.Map)) return;
    const meta = item.get('meta');
    const hidden =
      item.get('kind') === 'interview' &&
      !(meta instanceof Y.Map && meta.get('revealedToCandidate') === true);
    if (!hidden) count++;
  });
  return count;
}

/**
 * Only the card count is watched (cards added or removed, or their meta);
 * the board itself is read when an export runs, or once when the room closes.
 */
function useSharedBoard(): { hasBoard: boolean; read: () => IdeaBoardSnapshot | null } {
  const { doc } = useYjsCollab();
  const sourceRef = useRef<Y.Doc | null>(null);
  const roomRef = useRef<Y.Doc | null>(null);
  const closedRef = useRef<IdeaBoardSnapshot | null>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!doc && roomRef.current) {
      // A room that closed keeps the last board read from it.
      const kept = withoutInterviewCards(readIdeaBoard(roomRef.current));
      closedRef.current = kept;
      sourceRef.current = null;
      roomRef.current = null;
      setCount(kept.notes.length);
      return;
    }
    if (!doc && closedRef.current) return;
    const source = doc ?? getLocalIdeaBoardDoc();
    sourceRef.current = source;
    roomRef.current = doc;
    closedRef.current = null;
    const notes = ideaBoardMaps(source).notes;
    const recount = () => setCount(exportableNoteCount(source));
    // Cards added or removed, or a card's meta (revealing an interview card makes
    // it exportable) — not every keystroke in a card's text.
    const onChange = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
      if (events.some((event) => event.target === notes || event.path[1] === 'meta')) recount();
    };
    recount();
    notes.observeDeep(onChange);
    return () => notes.unobserveDeep(onChange);
  }, [doc]);
  const read = useCallback(
    () =>
      sourceRef.current
        ? withoutInterviewCards(readIdeaBoard(sourceRef.current))
        : closedRef.current,
    [],
  );
  return { hasBoard: count > 0, read };
}

export function useBoardExport() {
  const { hasBoard, read } = useSharedBoard();
  const [status, setStatus] = useState<string | null>(null);

  const doExport = useCallback(
    (fmt: BoardExportFormat, opts?: { beat?: boolean }) => {
      const board = read();
      if (!board || board.notes.length === 0) {
        setStatus('The board is empty — add a card before exporting.');
        return;
      }
      try {
        if (fmt === 'md') downloadBoardMarkdown(TITLE, boardMarkdown(board, { title: TITLE }));
        else
          downloadBlob(
            boardFileName(TITLE, 'json'),
            new Blob([exportBoardJson(board, { title: TITLE })], { type: 'application/json' }),
          );
        setStatus(`${fmt === 'md' ? 'Markdown' : 'JSON'} downloaded.`);
        if (opts?.beat) recordEvent('session', `Exported the board as ${fmt.toUpperCase()}`);
      } catch {
        setStatus('Export failed — try again.');
      }
    },
    [read],
  );

  return { hasBoard, status, setStatus, doExport };
}
