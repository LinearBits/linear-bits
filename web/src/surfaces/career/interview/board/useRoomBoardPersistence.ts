import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { saveInterviewSessionPatch } from '@/platform/api/interviewApi';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  composeSessionCanvas,
  queueInterviewCanvasSave,
  registerInterviewBoardFlush,
} from '../boardFlushRegistry';
import { useStudioSessionData } from '../console/StudioSessionProvider';
import { clearBoardSaveError, getStudioState, markBoardSaveError } from '../console/studioStore';
import { commentsMap } from './ideaBoardComments';
import { deckMap } from './ideaBoardDeck';
import { ideaBoardMaps } from './ideaBoardDocument';
import { ideaPagesMap } from './ideaBoardPages';
import { SESSION_BOARD_KEY, utf8Length, withSessionBoard } from './ideaBoardSessionCopy';
import { privateLayerDoc, privateLayerKey } from './ideaBoardPrivateLayer';

/** Quiet time after the last board edit before the copy is saved. */
const SAVE_DEBOUNCE_MS = 5000;
/** Failed saves in a row before the health strip says the copy is not saving. */
const FAILURES_BEFORE_NOTICE = 2;
const NOT_SAVED = 'Board copy not saved for the debrief — check your connection';
/** The server's ceiling on a session's `canvas` (`maxInterviewCanvas`). */
const SESSION_CANVAS_BYTES = 2 << 20;

/**
 * Host only: keep a copy of the live interview board in the durable session
 * (`canvas.ideaBoard`), so the debrief — after a reload, or reopened later from
 * My Interviews — still has the board as the interview left it: its pages,
 * comment threads and slide deck too. Saves after a quiet spell and when the
 * tab is hidden or closed, and ending the interview flushes the last edits
 * first (`endInterview` awaits `flushInterviewBoard`). A copy that keeps
 * failing says so in the session health strip.
 */
export function useRoomBoardPersistence(): void {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { doc, synced } = useYjsCollab();
  const { canvas } = useStudioSessionData();
  const canvasRef = useRef(canvas);
  canvasRef.current = canvas;
  const sessionId = collab.session.sessionId;
  const active =
    collab.isHost &&
    collab.isCollaborating &&
    collab.session.kind === 'interview' &&
    collab.session.boardPurpose !== 'study' &&
    !!sessionId &&
    !!doc &&
    synced;

  const room = collab.room;
  const activeWriterRef = useRef(0);
  useEffect(() => {
    if (!active || !doc || !sessionId) return;
    const writerId = ++activeWriterRef.current;
    const maps = ideaBoardMaps(doc);
    // Interviewer cards kept in the host layer belong in the debrief too, and
    // so do the speaker notes kept there.
    const hostLayer = privateLayerDoc(privateLayerKey(room), runtime);
    const hostMaps = ideaBoardMaps(hostLayer);
    const observed = [
      maps.notes,
      maps.sections,
      maps.links,
      ideaPagesMap(doc),
      commentsMap(doc),
      deckMap(doc),
      hostMaps.notes,
      hostMaps.sections,
      hostMaps.links,
      commentsMap(hostLayer),
      deckMap(hostLayer),
    ];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let dirty = false;
    let failures = 0;
    /** The PATCH on its way: copies go out one at a time, in order. */
    let inFlight: Promise<void> | null = null;
    const send = async (opts?: { keepalive?: boolean }) => {
      dirty = false;
      // Over the latest canvas this tab wrote: the whiteboard's autosave
      // writes the same column.
      const compose = (maxBytes?: number) =>
        composeSessionCanvas(
          sessionId,
          withSessionBoard(null, doc, hostLayer, maxBytes),
          canvasRef.current,
          runtime,
        );
      let next = compose();
      // The server refuses a canvas over its cap, and would refuse every later
      // copy too: a board too big for it keeps the cards that fit.
      const size = utf8Length(JSON.stringify(next));
      if (size > SESSION_CANVAS_BYTES) {
        const boardBytes = utf8Length(JSON.stringify(next[SESSION_BOARD_KEY] ?? null));
        next = compose(SESSION_CANVAS_BYTES - (size - boardBytes));
      }
      const result = await saveInterviewSessionPatch(sessionId, { canvas: next }, opts).catch(
        () => null,
      );
      if (result?.ok) {
        failures = 0;
        // Only this copy's warning: the whiteboard's goes in the same slot.
        if (getStudioState(runtime).boardSaveError === NOT_SAVED) clearBoardSaveError(runtime);
        return;
      }
      // 409: the session has ended and the server sealed the board; nothing
      // later lands either, so there is nothing to retry or warn about.
      if (result?.status === 409) return;
      // Retried with the next edit or the End flush.
      dirty = true;
      // The browser can refuse a keepalive flush to a hidden or closing tab on
      // its own; the next ordinary save says whether copies are really failing.
      if (opts?.keepalive || activeWriterRef.current !== writerId) return;
      failures += 1;
      if (
        failures >= FAILURES_BEFORE_NOTICE &&
        getStudioState(runtime).boardSaveError !== NOT_SAVED
      ) {
        markBoardSaveError(NOT_SAVED, runtime);
      }
    };
    /**
     * Waits for the PATCH in flight first, so a later copy never lands under an
     * earlier one and End's flush returns only once the last edits are in
     * (before `/end` seals the board). `wait: false` is for the page going
     * away, when a copy queued behind a network round trip would never leave.
     */
    const save = async (opts?: { keepalive?: boolean }, wait = true) => {
      if (timer) clearTimeout(timer);
      timer = null;
      while (wait && inFlight) await inFlight;
      if (!dirty) return;
      const run = wait
        ? queueInterviewCanvasSave(sessionId, () => send(opts), runtime)
        : send(opts);
      inFlight = run;
      try {
        await run;
      } finally {
        if (inFlight === run) inFlight = null;
      }
    };
    const onChange = () => {
      dirty = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void save(), SAVE_DEBOUNCE_MS);
    };
    for (const map of observed) map.observeDeep(onChange);
    // The first copy goes out once the room's board has loaded.
    onChange();
    const unregister = registerInterviewBoardFlush(() => save(), sessionId, runtime);
    // The debounce dies with the tab: keepalive lets the last PATCH outlive it.
    // A PATCH still in flight when the page goes may die with it, so the copy
    // goes again.
    const stopHidden = onPageHidden(({ final }) => {
      if (final && inFlight) dirty = true;
      void save({ keepalive: true }, !final);
    });
    return () => {
      for (const map of observed) map.unobserveDeep(onChange);
      unregister();
      stopHidden();
      void save();
      // The warning goes with this writer (a relay drop re-runs the effect): the
      // next one raises it again if its copies still fail.
      activeWriterRef.current += 1;
      if (getStudioState(runtime).boardSaveError === NOT_SAVED) clearBoardSaveError(runtime);
    };
  }, [active, doc, runtime, sessionId, room]);
}
