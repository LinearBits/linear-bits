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
import { isInterviewerCard, withoutInterviewCards } from '../board/ideaInterviewPanels';
import { withoutRoomHints } from '../board/ideaBoardViewer';
import { getLocalIdeaBoardDoc } from '../board/localIdeaBoardDoc';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

function sanitizeCandidateBoard(board: IdeaBoardSnapshot, stripHints: boolean): IdeaBoardSnapshot {
  const clean = withoutInterviewCards(board, isInterviewerCard);
  if (!stripHints) return clean;
  return { ...clean, notes: withoutRoomHints(clean.notes) };
}

/**
 * Only the card count is watched (cards added or removed, or their meta);
 * the board itself is read when an export runs, or once when the room closes.
 */
function useSharedBoard(opts?: { roomOnly?: boolean; hideHints?: boolean }): {
  hasBoard: boolean;
  read: () => IdeaBoardSnapshot | null;
} {
  const runtime = useAppRuntime();
  const { doc } = useYjsCollab();
  const roomOnly = opts?.roomOnly ?? false;
  const hideHints = opts?.hideHints ?? roomOnly;
  const sourceRef = useRef<Y.Doc | null>(null);
  const roomRef = useRef<Y.Doc | null>(null);
  const closedRef = useRef<IdeaBoardSnapshot | null>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!doc && roomRef.current) {
      // A room that closed keeps the last board read from it.
      const kept = sanitizeCandidateBoard(readIdeaBoard(roomRef.current), hideHints);
      closedRef.current = kept;
      sourceRef.current = null;
      roomRef.current = null;
      setCount(kept.notes.length);
      return;
    }
    if (!doc && closedRef.current) return;
    if (!doc && roomOnly) {
      sourceRef.current = null;
      roomRef.current = null;
      setCount(0);
      return;
    }
    const source = doc ?? getLocalIdeaBoardDoc(runtime);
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
  }, [doc, roomOnly, hideHints, runtime]);
  const read = useCallback(
    () =>
      sourceRef.current
        ? sanitizeCandidateBoard(readIdeaBoard(sourceRef.current), hideHints)
        : closedRef.current,
    [hideHints],
  );
  return { hasBoard: count > 0, read };
}

export function useBoardExport(opts?: { roomOnly?: boolean; hideHints?: boolean }) {
  const runtime = useAppRuntime();
  const { hasBoard, read } = useSharedBoard(opts);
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
        if (opts?.beat)
          recordEvent('session', `Exported the board as ${fmt.toUpperCase()}`, undefined, runtime);
      } catch {
        setStatus('Export failed — try again.');
      }
    },
    [read, runtime],
  );

  return { hasBoard, status, setStatus, doExport };
}
