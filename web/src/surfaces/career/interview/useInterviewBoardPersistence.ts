import { useEffect, useRef, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import {
  useCanvasSubDocsOptional,
  useSubDocsSelector,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { yjsSubdocsEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';
import {
  bindSubdocRoot,
  readSubdocPanel,
  subdocPanelRev,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import { saveInterviewSessionPatch } from '@/platform/api/interviewApi';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { clearBoardSaveError, getStudioState, markBoardSaveError } from './console/studioStore';
import { useStudioSessionActions } from './console/StudioSessionProvider';
import {
  composeSessionCanvas,
  queueInterviewCanvasSave,
  registerInterviewBoardFlush,
} from './boardFlushRegistry';
import type {
  SubDocSnapshot,
  WhiteboardPayload,
} from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import { onPageHidden } from '@/lib/utils/onPageHidden';

const DEBOUNCE_MS = 3000;
const RETRY_MS = 5000;
const MAX_RETRIES = 4;
const WHITEBOARD_NOT_SAVED = 'Whiteboard not saved — check your connection';

/**
 * Sentinel for "no rev is waiting to be saved".
 *
 * -1, not 0: `rev === 0` is a real board state with a payload (a board that has
 * never been revised), and treating 0 as "nothing to save" meant the very first
 * whiteboard content was the one thing that never got persisted.
 */
const NOTHING_PENDING = -1;

const whiteboardOf = (docs: Readonly<Record<string, SubDocSnapshot>>) =>
  Object.values(docs).find((d) => d.kind === 'whiteboard');

/**
 * The session's canvas with this scene in it. The scene sits at the top level
 * of the column the room board's copy (`ideaBoard`) and the end snapshot
 * (`code`) share, and the server replaces it whole: sending the scene alone
 * dropped them. Keys the scene no longer has are cleared, not kept. `seed` is
 * the stored canvas as read back: without it, a first save this tab makes (no
 * room-board copy written yet) started from nothing.
 */
const canvasWithScene = (
  sessionId: string,
  payload: WhiteboardPayload,
  seed?: unknown,
  runtime: AppRuntime = currentAppRuntime(),
) =>
  composeSessionCanvas(
    sessionId,
    { appState: undefined, files: undefined, ...payload },
    seed,
    runtime,
  );

/**
 * Host-only: debounce-persist the interview whiteboard into the durable session
 * so ending, exporting, or resuming a session keeps the board. No-ops when the
 * session has no durable id (DB-less) or the local peer isn't the host.
 * Watches both the sub-doc store (relay fallback) and the live Yjs map (guest
 * strokes never touch the store under the Yjs transport).
 * Call once inside the canvas.
 */
export function useInterviewBoardPersistence(): void {
  const runtime = useAppRuntime();
  const { isHost, isCollaborating, session, subDocs } = useCanvasCollab();
  const subDocsStore = useCanvasSubDocsOptional();
  // The whiteboard's snapshot only, so a keystroke in a notes or code panel does
  // not re-render the canvas this runs in. Without a sub-doc store it reads the
  // main context's view.
  const reactBoard = useSubDocsSelector(subDocsStore, whiteboardOf, subDocs);
  const { doc: yjsDoc } = useYjsCollab();
  // Read at save time: subscribing would re-render the canvas this runs in.
  const { getCanvas } = useStudioSessionActions();
  const sessionId = session.sessionId;
  const active = isHost && isCollaborating && session.kind === 'interview' && !!sessionId;

  // Yjs-delivered whiteboard changes (e.g. guest strokes) bypass the sub-doc store;
  // observe the doc directly so they still schedule a save.
  const [yjsBoard, setYjsBoard] = useState<SubDocSnapshot | null>(null);
  useEffect(() => {
    if (!active || !yjsDoc || !yjsSubdocsEnabled()) {
      setYjsBoard(null);
      return;
    }
    const root = bindSubdocRoot(yjsDoc);
    // The save keys only on the whiteboard's {nodeId, rev}, and this deep root
    // observer fires for every keystroke in every panel. Read those two keys and
    // materialise the board (its full element list) only when one of them moves.
    let seen: { nodeId: string | null; rev: number } | null = null;
    const handler = () => {
      let nodeId: string | null = null;
      let rev = 0;
      for (const [id, panel] of root.entries()) {
        if (panel.get('kind') !== 'whiteboard') continue;
        nodeId = id;
        rev = subdocPanelRev(panel);
        break;
      }
      if (seen && seen.nodeId === nodeId && seen.rev === rev) return;
      seen = { nodeId, rev };
      const board = nodeId == null ? null : readSubdocPanel(yjsDoc, nodeId);
      setYjsBoard((prev) =>
        prev?.nodeId === board?.nodeId && prev?.rev === board?.rev ? prev : board,
      );
    };
    root.observeDeep(handler);
    handler();
    return () => root.unobserveDeep(handler);
  }, [active, yjsDoc]);

  const board = yjsBoard && (!reactBoard || yjsBoard.rev >= reactBoard.rev) ? yjsBoard : reactBoard;
  const rev = board?.rev ?? 0;

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef(NOTHING_PENDING);
  const payloadRef = useRef<WhiteboardPayload | undefined>(undefined);
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const pendingRev = useRef(NOTHING_PENDING);
  const boundSessionId = useRef(sessionId);
  /**
   * What the outgoing session still owes, snapshotted before the rebinding below
   * wipes it. React renders before running the debounce effect's cleanup, so by
   * the time that cleanup flushes, pendingRev/payloadRef already describe the
   * incoming session and the debounced strokes would be dropped.
   */
  const owedOnRebind = useRef<{ id: string; payload: WhiteboardPayload } | null>(null);

  // Rebinding to a different durable session must not inherit the prior
  // session's lastSaved rev — otherwise matching rev numbers skip the persist.
  if (boundSessionId.current !== sessionId) {
    const owedId = boundSessionId.current;
    const owedPayload = payloadRef.current;
    const owes = pendingRev.current !== NOTHING_PENDING && pendingRev.current !== lastSaved.current;
    if (owes && owedId && owedPayload) owedOnRebind.current = { id: owedId, payload: owedPayload };
    boundSessionId.current = sessionId;
    lastSaved.current = NOTHING_PENDING;
    pendingRev.current = NOTHING_PENDING;
  }
  payloadRef.current = board?.payload as WhiteboardPayload | undefined;

  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
  /**
   * Exhaustion is re-entered by every later debounced save while the backend
   * stays broken — one bad interview would spend the whole session report
   * budget — so report the transition only. Cleared by the next save that lands.
   */
  const reportedExhaustion = useRef(false);

  /**
   * Send the board, only treating the rev as saved once the server acknowledges.
   *
   * `lastSaved` moves up front so concurrent scheduling cannot double-send the
   * same rev, but a rejected or failed request rolls it back — advancing it
   * unconditionally meant one failed save made this rev look durable, so it was
   * never retried and every later stroke compared against a rev the server
   * never received.
   */
  const persist = (
    id: string,
    revToSave: number,
    opts?: { keepalive?: boolean },
    final = false,
  ): Promise<void> => {
    const payload = payloadRef.current;
    if (!payload) return Promise.resolve();
    const previous = lastSaved.current;
    lastSaved.current = revToSave;
    const onFailure = (status?: number) => {
      // 409: the session has ended and the server sealed the board. Nothing
      // later will land either, so the rev is settled — retrying would only
      // raise the "not saved" banner over a debrief.
      if (status === 409) return;
      if (lastSaved.current === revToSave) lastSaved.current = previous;
      // Out of retries: the board has stopped persisting and nothing else in the
      // console would say so — the host would end the interview on a stale scene.
      if (retries.current >= MAX_RETRIES) {
        markBoardSaveError(WHITEBOARD_NOT_SAVED, runtime);
        // The banner blames the connection, but a 413/400 on an oversized scene
        // never recovers and is not the learner's network. platformClient
        // reports the individual 5xx/network attempts; this reports the distinct
        // fact that the board has permanently stopped saving.
        if (!reportedExhaustion.current) {
          reportedExhaustion.current = true;
          reportCrash(new Error(`Interview whiteboard save gave up (${status ?? 0})`), {
            where: 'interview-board-save-exhausted',
            extra: { status: status ?? 0, retries: retries.current },
          });
        }
      }
      if (retryTimer.current || retries.current >= MAX_RETRIES) return;
      retries.current += 1;
      retryTimer.current = setTimeout(() => {
        retryTimer.current = null;
        const retryId = sessionIdRef.current;
        if (!retryId) return;
        if (pendingRev.current === NOTHING_PENDING) return;
        if (pendingRev.current === lastSaved.current) return;
        void persist(retryId, pendingRev.current);
      }, RETRY_MS);
    };
    const seed = getCanvas();
    const send = () =>
      saveInterviewSessionPatch(id, { canvas: canvasWithScene(id, payload, seed, runtime) }, opts);
    return (
      (final ? send() : queueInterviewCanvasSave(id, send, runtime))
        .then((result) => {
          if (result.ok) {
            retries.current = 0;
            reportedExhaustion.current = false;
            // Board-only: lastSavedAt stays owned by the session provider, whose
            // notes/rubric batch may still be unsaved while the board went through.
            // Only this board's warning: the shared board's copy uses the same slot.
            if (getStudioState(runtime).boardSaveError === WHITEBOARD_NOT_SAVED) {
              clearBoardSaveError(runtime);
            }
            return;
          }
          onFailure(result.status);
        })
        // The client resolves its own HTTP and network failures, so a rejection
        // here has no status — 0 keeps the "no HTTP response" convention.
        .catch(() => onFailure())
    );
  };

  // Flush any pending save immediately (used on end/unmount so the last edits
  // within the debounce window aren't lost). Resolves when the send settles so
  // the end flow can read the stored canvas after it.
  const flush = (opts?: { keepalive?: boolean }, final = false): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const id = sessionIdRef.current;
    if (!id || pendingRev.current === NOTHING_PENDING || pendingRev.current === lastSaved.current) {
      return Promise.resolve();
    }
    return persist(id, pendingRev.current, opts, final);
  };

  // `persist` and `flush` close over the current payload and must not be effect
  // dependencies — they change identity every render, and re-running the debounce
  // effect on each stroke would keep pushing the save out.
  const persistRef = useRef(persist);
  persistRef.current = persist;
  const flushRef = useRef(flush);
  flushRef.current = flush;

  const hasBoard = board != null;

  useEffect(() => {
    if (!active || !sessionId || !hasBoard || rev === lastSaved.current) return;
    pendingRev.current = rev;
    const idForSave = sessionId;
    const saveNow = () => {
      if (pendingRev.current === NOTHING_PENDING || pendingRev.current === lastSaved.current) {
        return;
      }
      void persistRef.current(idForSave, pendingRev.current);
    };
    // Keep the already-armed timer instead of re-arming it: each new rev updates
    // pendingRev/payloadRef, so the one pending timer still saves the newest
    // board. Re-arming made every stroke restart (and, via the cleanup below,
    // immediately flush) the debounce, PATCHing the whole scene per edit.
    if (timer.current == null) {
      timer.current = setTimeout(() => {
        timer.current = null;
        saveNow();
      }, DEBOUNCE_MS);
    }
    return () => {
      // A new rev re-runs this effect; only a real session change must flush.
      if (sessionIdRef.current === idForSave) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      // Session change must not drop an in-flight debounced save. The refs now
      // describe the incoming session, so send the outgoing snapshot instead —
      // one shot, since retrying would target the newly bound session.
      const owed = owedOnRebind.current;
      owedOnRebind.current = null;
      if (owed)
        void queueInterviewCanvasSave(
          owed.id,
          () =>
            saveInterviewSessionPatch(owed.id, {
              canvas: canvasWithScene(owed.id, owed.payload, undefined, runtime),
            }),
          runtime,
        )
          .then((result) => {
            // One shot by design, so a rejection here loses the outgoing board
            // for good. Only 4xx is reported: platformClient already reports
            // 5xx and network failures, and a rebind is rare enough that this
            // cannot crowd the budget. Never the payload — that is the board.
            if (!result.ok && result.status >= 400 && result.status < 500) {
              reportCrash(new Error(`Interview board rebind save rejected (${result.status})`), {
                where: 'interview-board-rebind-save',
                extra: { status: result.status },
              });
            }
          })
          .catch((err: unknown) => {
            reportCrash(err, { where: 'interview-board-rebind-save' });
            return undefined;
          });
    };
  }, [active, sessionId, rev, hasBoard, runtime]);

  // Flush on unmount / when the session ends (active flips false).
  useEffect(() => {
    if (active) return;
    void flushRef.current();
  }, [active]);

  // The end flow flushes through here before it reads the stored canvas.
  useEffect(() => {
    if (!active || !sessionId) return;
    return registerInterviewBoardFlush(() => flushRef.current(), sessionId, runtime);
  }, [active, runtime, sessionId]);

  // A 3 s debounce dies with the tab: a closed window or a backgrounded phone
  // lost the last strokes. keepalive lets the PATCH outlive the page when the
  // scene is small enough to qualify; a larger one still goes out normally.
  useEffect(() => {
    if (!active) return;
    return onPageHidden(({ final }) => {
      void flushRef.current({ keepalive: true }, final);
    });
  }, [active]);

  useEffect(
    () => () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      retryTimer.current = null;
      void flushRef.current();
    },
    [],
  );
}
