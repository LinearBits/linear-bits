import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as Y from 'yjs';
import { isLiveCatalogReady, useCatalogItem } from '@/content/catalogStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readStudyCanvasId } from '@/lib/navigation/problemCanvasUrl';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  DEFAULT_TIMER_TEMPLATE_ID,
  STUDY_TIMER_TEMPLATE_ID,
  TIMER_TOOL,
} from '../toolkit/timer/timerLogic';
import { useToolkitTool, type ToolkitLocalScope } from '../toolkit/toolkitStore';
import { ideaBoardMaps } from './ideaBoardDocument';
import { copyPrivateLayer, privateLayerDoc, privateLayerKey } from './ideaBoardPrivateLayer';
import { base64ToUint8Array } from './localIdeaBoardDoc';
import {
  getProblemCanvasDoc,
  keepProblemCanvasBoard,
  problemCanvasLayerKey,
  resetProblemCanvas,
  restoreProblemCanvas,
  snapshotProblemCanvas,
  type ProblemCanvasSnapshot,
} from './problemCanvasDoc';
import { useProblemCanvasSync } from './useProblemCanvasSync';

/** Room edits the host folds back into their study canvas. */
const ROOM_MIRROR_ORIGIN = Symbol('problem-canvas-room');
/** How long a reset can be taken back. */
const RESET_UNDO_MS = 15_000;

function subscribeToHistory(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}

/**
 * The `?canvas=` problem id in the address bar now (the page re-renders on
 * navigation). With study canvases switched off the link opens the plain board.
 */
export function useCanvasParam(): string | null {
  const studyCanvasOn = useFeatureFlag('study_canvas');
  const param = useSyncExternalStore(
    subscribeToHistory,
    () => readStudyCanvasId(window.location.search),
    () => null,
  );
  return studyCanvasOn ? param : null;
}

/**
 * The study canvas keeps its own solo timer, so switching it to the study
 * template below never changes the timer a plain interview board shows.
 */
export const STUDY_CANVAS_TOOLKIT_SCOPE: ToolkitLocalScope = {
  id: 'study-canvas',
  slots: [TIMER_TOOL.slot],
};

/**
 * A study canvas's tools start from studying, not interviewing: an untouched
 * stage timer (still on the default interview agenda, never started) switches
 * to the study template. Only solo, so a live room's timer is the host's call;
 * and only once, so picking the interview agenda by hand afterwards sticks.
 */
export function StudyCanvasToolDefaults() {
  const timer = useToolkitTool(TIMER_TOOL);
  const { state, dispatch, room } = timer;
  const untouched =
    state.templateId === DEFAULT_TIMER_TEMPLATE_ID &&
    !state.running &&
    !state.finished &&
    state.idx === 0 &&
    state.log.length === 0;
  const decided = useRef(false);
  useEffect(() => {
    if (decided.current || room.live) return;
    decided.current = true;
    if (untouched) dispatch({ type: 'applyTemplate', templateId: STUDY_TIMER_TEMPLATE_ID });
  }, [untouched, room.live, dispatch]);
  return null;
}

export interface ProblemCanvasBinding {
  itemId: string;
  doc: Y.Doc;
  key: string;
  pending: boolean;
}

/**
 * Resolves a `?canvas=<problem id>` binding, synchronizes it with account
 * storage while solo, mirrors live-room edits back into it while hosting, and
 * provides reset/undo/history-restore actions.
 */
export function useProblemCanvasStage({
  canvasParam,
  inRoom,
  roomLink,
  isHost,
  roomCode,
  yjsDoc,
  yjsSynced,
}: {
  canvasParam: string | null;
  inRoom: boolean;
  roomLink: boolean;
  isHost: boolean;
  roomCode: string | null;
  yjsDoc: Y.Doc | null;
  yjsSynced: boolean;
}) {
  const runtime = useAppRuntime();
  // A problem's study canvas (`?canvas=<problem id>`): this learner's own board
  // for it, under the problem's canonical id (an old alias opens the same canvas).
  const canvasEntry = useCatalogItem(canvasParam ?? '');
  const canvasItemId = canvasParam
    ? (canvasEntry?.id ?? (isLiveCatalogReady(runtime) ? canvasParam : null))
    : null;
  // Whose canvas it is: each account has its own (null while sign-in settles).
  const auth = useAuthOptional();
  const accountId = auth && !auth.isAnonymous ? (auth.profile?.id ?? auth.userId) : null;
  const canvasOwner =
    !auth || !auth.configured ? 'local' : auth.loading ? null : (accountId ?? 'guest');
  // Shown (empty, never saved) until the owner and the problem are known.
  const [pendingCanvasDoc] = useState(() => new Y.Doc());
  useEffect(() => () => pendingCanvasDoc.destroy(), [pendingCanvasDoc]);

  const problemCanvas: ProblemCanvasBinding | null = useMemo(
    () =>
      canvasParam
        ? canvasOwner && canvasItemId
          ? {
              itemId: canvasItemId,
              doc: getProblemCanvasDoc(canvasItemId, canvasOwner, runtime),
              key: problemCanvasLayerKey(canvasItemId, canvasOwner),
              pending: false,
            }
          : {
              itemId: canvasParam,
              doc: pendingCanvasDoc,
              key: `problem:pending:${canvasParam}`,
              pending: true,
            }
        : null,
    [canvasParam, canvasItemId, canvasOwner, pendingCanvasDoc, runtime],
  );

  // Studying a problem's canvas live: the room starts as the host's canvas, and
  // what the group adds lands back in it (the room was seeded from the same
  // document, so the two merge rather than duplicate).
  useEffect(() => {
    if (!problemCanvas || problemCanvas.pending || !isHost || !yjsDoc || !yjsSynced) return;
    const room = ideaBoardMaps(yjsDoc);
    if (!room.notes.size && !room.sections.size) {
      // A tab closed mid-room never ran the cleanup below, so the canvas may
      // still hold the last room's brief, posts and names: never seed them.
      keepProblemCanvasBoard(problemCanvas.doc);
      Y.applyUpdate(yjsDoc, Y.encodeStateAsUpdate(problemCanvas.doc));
    } else {
      Y.applyUpdate(problemCanvas.doc, Y.encodeStateAsUpdate(yjsDoc), ROOM_MIRROR_ORIGIN);
    }
    const mirror = (update: Uint8Array) => {
      Y.applyUpdate(problemCanvas.doc, update, ROOM_MIRROR_ORIGIN);
    };
    yjsDoc.on('update', mirror);
    const roomLayerKey = roomCode ? privateLayerKey(roomCode) : null;
    const roomPrivate = roomLayerKey ? privateLayerDoc(roomLayerKey, runtime) : null;
    const canvasPrivate = roomLayerKey ? privateLayerDoc(problemCanvas.key, runtime) : null;
    if (roomLayerKey) {
      copyPrivateLayer(problemCanvas.key, roomLayerKey);
      copyPrivateLayer(roomLayerKey, problemCanvas.key);
    }
    const mirrorPrivate = (update: Uint8Array) => {
      if (canvasPrivate) Y.applyUpdate(canvasPrivate, update);
    };
    roomPrivate?.on('update', mirrorPrivate);
    return () => {
      yjsDoc.off('update', mirror);
      roomPrivate?.off('update', mirrorPrivate);
      // The room's own data (a study brief, the discussion, guests' names) stays the room's.
      keepProblemCanvasBoard(problemCanvas.doc);
    };
  }, [problemCanvas, isHost, roomCode, runtime, yjsDoc, yjsSynced]);

  // In a room the room's board is on screen; the canvas syncs again once it ends.
  // On a room link not yet joined (a guest at the name gate, a host reloading)
  // this viewer's own canvas is left alone: no laying out, no account save.
  const canvasSync = useProblemCanvasSync(
    problemCanvas?.itemId ?? null,
    problemCanvas && !problemCanvas.pending ? problemCanvas.doc : null,
    !inRoom && !roomLink,
  );

  // A reset can be taken back for a few seconds: the canvas as it was, kept until then.
  const [resetUndo, setResetUndo] = useState<ProblemCanvasSnapshot | null>(null);
  useEffect(() => {
    if (!resetUndo) return;
    const timer = window.setTimeout(() => setResetUndo(null), RESET_UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [resetUndo]);

  const resetCanvas = useCallback(() => {
    if (!problemCanvas || problemCanvas.pending) return;
    const privateDoc = privateLayerDoc(problemCanvas.key, runtime);
    setResetUndo(snapshotProblemCanvas(problemCanvas.doc, privateDoc));
    resetProblemCanvas(problemCanvas.doc, Date.now(), privateDoc);
  }, [problemCanvas, runtime]);

  const undoReset = useCallback(() => {
    if (!problemCanvas || problemCanvas.pending || !resetUndo) return;
    restoreProblemCanvas(problemCanvas.doc, resetUndo, privateLayerDoc(problemCanvas.key, runtime));
    setResetUndo(null);
  }, [problemCanvas, resetUndo, runtime]);

  const restoreHistory = useCallback(
    (update: string) => {
      if (!problemCanvas || problemCanvas.pending || inRoom || roomLink) return;
      restoreProblemCanvas(problemCanvas.doc, {
        shared: base64ToUint8Array(update),
        private: null,
      });
    },
    [inRoom, problemCanvas, roomLink],
  );

  return {
    problemCanvas,
    canvasSync,
    historyOwner:
      accountId && !inRoom && !roomLink ? `${accountId}:${auth?.identityEpoch ?? ''}` : null,
    resetCanvas,
    undoReset: resetUndo ? undoReset : null,
    restoreHistory,
  };
}
