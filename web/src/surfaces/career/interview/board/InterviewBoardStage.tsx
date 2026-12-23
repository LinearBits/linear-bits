import '@/components/shared/canvas-console.css';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import * as Y from 'yjs';
import { isLiveCatalogReady, useCatalogItem } from '@/content/catalogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { readRoomFromUrl } from '@/store/navigation/shareState';
import { useAppHeader } from '@/shell/chrome';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { BoardProvider } from '@/surfaces/collaboration/board/boardContext';
import { CanvasCollabProvider } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { isEmbedReadOnly } from '@/lib/canvas/embedCanvas';
import { StudioSessionProvider } from '@/surfaces/career/interview/console/StudioSessionProvider';
import { useStudioField } from '@/surfaces/career/interview/console/studioStore';
import { InterviewControlsBridge } from '@/surfaces/career/interview/InterviewControlsBridge';
import { GuestNameGate } from '@/surfaces/career/interview/GuestNameGate';
import { setInterviewBoardLock } from '@/surfaces/career/interview/interviewControls';
import { InterviewCanvasIntents } from '@/surfaces/career/interview/practice/InterviewCanvasIntents';
import { peekPendingStudyBoardRequest } from '@/surfaces/career/interview/study/studyBoardHandoff';
import { StudyBoardLaunchBridge } from '@/surfaces/career/interview/study/StudyBoardLaunchBridge';
import { readPokerJoinCode } from '@/surfaces/career/interview/planning-poker/share';
import { peekResumeRequest } from '@/store/navigation/resumeHandoff';
import { InterviewBoardChrome } from './InterviewBoardChrome';
import { BoardChromeAutoHide, useBoardChromeAutoHide } from './BoardChromeAutoHide';
import { InterviewBoardFrame } from './InterviewBoardFrame';
import { InterviewLocalSaveNotice } from './InterviewLocalSaveNotice';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import type { ToolRequest } from './InterviewToolsSurface';
import { readInterviewToolQuery, writeInterviewToolQuery } from './interviewToolQuery';
import { whenIdle } from './whenIdle';
import { BoardModeDock } from './BoardModeDock';
import { QuestionCueDock } from './QuestionCueDock';
import { useBoardMode } from './useBoardMode';
import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import {
  ToolkitStoreProvider,
  useToolkitTool,
  type ToolkitLocalScope,
} from '../toolkit/toolkitStore';
import {
  DEFAULT_TIMER_TEMPLATE_ID,
  STUDY_TIMER_TEMPLATE_ID,
  TIMER_TOOL,
} from '../toolkit/timer/timerLogic';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import { BoardToolkitBridge } from './boardToolkitBridge';
import { BoardToolkitAutoLive } from './boardToolkitAutoLive';
import { parseBoardView, type BoardView } from './BoardViewSwitch';
import { REVEAL_INTERVIEW_PANEL_EVENT, requestInterviewPanel } from './ideaInterviewPanels';
import {
  boardSharePolicyOf,
  boardShareWithMode,
  readShareDefaults,
  sameBoardShare,
} from './boardSharePolicy';
import { type BoardModeId } from './boardModeRegistry';
import { copyPrivateLayer, privateLayerDoc, privateLayerKey } from './ideaBoardPrivateLayer';
import { seedLiveRoom } from './seedLiveRoom';
import { OPEN_TOOL_PANEL_EVENT, requestToolPanel } from './boardToolRail';
import { useBoardViewer } from './ideaBoardViewer';
import { trackRoomBoard } from './localIdeaBoardDoc';
import { useDebriefRoomBoard } from './useDebriefRoomBoard';
import { useInterviewRoomEffects } from './useInterviewRoomEffects';
import { readStudyCanvasId } from '@/lib/navigation/problemCanvasUrl';
import { ideaBoardMaps } from './ideaBoardDocument';
import { ProblemCanvasChrome } from './ProblemCanvasChrome';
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

const loadToolsSurface = () => import('./InterviewToolsSurface');
/** The Session Toolkit view: loaded when the Tools view is first wanted, warmed once the board is idle. */
const InterviewToolsSurface = lazy(() =>
  loadToolsSurface().then((m) => ({ default: m.InterviewToolsSurface })),
);

/** Room edits the host folds back into their study canvas. */
const ROOM_MIRROR_ORIGIN = Symbol('problem-canvas-room');
/** How long a reset can be taken back. */
const RESET_UNDO_MS = 15_000;

function readInitialBoardView(pokerJoinCode: string | null): BoardView {
  if (pokerJoinCode) return 'tools';
  if (typeof window === 'undefined') return 'ideas';
  return parseBoardView(new URLSearchParams(window.location.search).get('view'));
}

function writeBoardViewQuery(view: BoardView): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set('view', view);
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

function subscribeToHistory(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}

/**
 * The `?canvas=` problem id in the address bar now (the page re-renders on
 * navigation). With study canvases switched off the link opens the plain board.
 */
function useCanvasParam(): string | null {
  const studyCanvasOn = useFeatureFlag('study_canvas');
  const param = useSyncExternalStore(
    subscribeToHistory,
    () => readStudyCanvasId(window.location.search),
    () => null,
  );
  return studyCanvasOn ? param : null;
}

function InterviewBoardInner({ canvasParam }: { canvasParam: string | null }) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const openingStudyBoard = useRef(
    peekPendingStudyBoardRequest(runtime) !== null ||
      peekResumeRequest(runtime)?.purpose === 'study',
  ).current;
  const studyBoard = collab.session.boardPurpose === 'study' || openingStudyBoard;
  useCollabSurfaceRegistration({
    surface: studyBoard ? 'study-board' : 'interview',
    title: collab.session.boardTitle || (studyBoard ? 'Study Board' : 'Interview Board'),
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/interview',
    ...(collab.session.activeProblemId ? { itemId: collab.session.activeProblemId } : {}),
  });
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
  const problemCanvas = useMemo(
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
  // The study canvas runs like a study board: no interviewer tools or controls.
  const studyLike = studyBoard || !!problemCanvas;
  const pokerJoinCode = useRef(readPokerJoinCode()).current;
  const [boardView, setBoardView] = useState<BoardView>(() => readInitialBoardView(pokerJoinCode));
  // The Tools view mounts the first time it is wanted and then stays mounted:
  // it keeps a poker table and the open tool alive behind the board. A `?tool=`
  // link mounts it up front, as the eager surface did.
  const [toolsWanted, setToolsWanted] = useState(
    () => boardView === 'tools' || readInterviewToolQuery() !== null,
  );
  if (boardView === 'tools' && !toolsWanted) setToolsWanted(true);
  useEffect(() => whenIdle(() => void loadToolsSurface()), []);
  const stageRef = useRef<HTMLDivElement>(null);
  useInterviewRoomEffects({ studyBoard: studyLike });

  const handleBoardViewChange = useCallback((nextView: BoardView) => {
    setBoardView(nextView);
    writeBoardViewQuery(nextView);
  }, []);

  // Old or odd links (`?view=canvas`, `?view=board`) are rewritten to the view they open.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('view');
    if (requested && requested !== parseBoardView(requested)) {
      writeBoardViewQuery(parseBoardView(requested));
    }
  }, []);

  // A solo prep board becomes the room's board when the host goes live (each
  // room once), and the host keeps a copy of the room's board for the debrief.
  const { doc: yjsDoc, synced: yjsSynced } = useYjsCollab();
  const exportedToRef = useRef<typeof yjsDoc>(null);
  useEffect(() => {
    if (!collab.isHost || !yjsDoc || !yjsSynced) return;
    // Wait until a canvas URL's owner/problem settle so we do not seed the
    // prep board into what is about to become a problem-canvas room.
    if (problemCanvas?.pending) return;
    if (exportedToRef.current !== yjsDoc) {
      exportedToRef.current = yjsDoc;
      // Interviewer cards stay in the host's layer (a study room drops them);
      // private cards follow the board into the room's local layer. Neither
      // is ever written to the room's document.
      const hostOnly = (
        collab.session.interviewRuntime?.boardShare
          ? boardSharePolicyOf(collab.session)
          : readShareDefaults()
      ).hideInterviewCards;
      // Comments written on the solo board ("You") become the host's in the room.
      // Study rooms inherit that prep too, without interviewer cards, plus the
      // local Shared Desk. A problem canvas keeps its own idea-board seed.
      const host = collab.self ? { id: peerAuthorId(collab.self), name: collab.self.name } : null;
      seedLiveRoom(yjsDoc, {
        studyLike,
        problemCanvas: problemCanvas ? problemCanvas.key : false,
        room: collab.room,
        interviewCards: hostOnly ? 'host' : 'share',
        host,
      });
    }
    return trackRoomBoard(yjsDoc, runtime);
    // The policy is read once, when the room is seeded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab.isHost, yjsDoc, yjsSynced, studyLike, problemCanvas]);

  // Studying a problem's canvas live: the room starts as the host's canvas, and
  // what the group adds lands back in it (the room was seeded from the same
  // document, so the two merge rather than duplicate).
  useEffect(() => {
    if (!problemCanvas || problemCanvas.pending || !collab.isHost || !yjsDoc || !yjsSynced) return;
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
    const roomLayerKey = collab.room ? privateLayerKey(collab.room) : null;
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
  }, [problemCanvas, collab.isHost, collab.room, runtime, yjsDoc, yjsSynced]);
  // Requests for an interviewer tool (readiness gaps, debrief) open the board.
  useEffect(() => {
    const toBoard = () => handleBoardViewChange('ideas');
    window.addEventListener(REVEAL_INTERVIEW_PANEL_EVENT, toBoard);
    window.addEventListener('studio-focus-prep', toBoard);
    return () => {
      window.removeEventListener(REVEAL_INTERVIEW_PANEL_EVENT, toBoard);
      window.removeEventListener('studio-focus-prep', toBoard);
    };
  }, [handleBoardViewChange]);

  const viewer = useBoardViewer();
  const candidateView = viewer.role === 'guest';
  const [autoHideChrome] = useBoardChromeAutoHide();
  // Stage mode is the host's candidate-clean screen: their tool cards step aside too.
  const stageMode = useStudioField('stageMode');
  const hideInterviewTools = !studyLike && (candidateView || (stageMode && viewer.inRoom));

  // Ending the interview lands on the scorecard, once the room has closed and
  // the host is back on their own board.
  const debriefMode = useStudioField('debriefMode');
  const inRoom = viewer.inRoom;
  useEffect(() => {
    if (debriefMode && !studyLike && !inRoom) requestInterviewPanel('scorecard', { add: false });
  }, [debriefMode, studyLike, inRoom]);
  const debriefBoard = useDebriefRoomBoard(debriefMode, inRoom);
  const roomLocked = inRoom && !!collab.session.interviewRuntime?.locked;
  // The host always edits (the lock is for candidates). A guest edits only while
  // the relay that carries the room's permissions is up, and only as the room's
  // policy allows (`boardSharePolicyOf`: the host's access choice, View while
  // locked). A commenting guest keeps the board writable; each write is then
  // checked against what comment access allows.
  const canEditBoard =
    !isEmbedReadOnly() &&
    (viewer.role !== 'guest' ||
      (collab.isCollaborating &&
        collab.role !== 'spectator' &&
        boardSharePolicyOf(collab.session).guestAccess !== 'view'));
  const unlockBoard = useCallback(() => setInterviewBoardLock(collab, false), [collab]);
  const switchToTools = useCallback(() => handleBoardViewChange('tools'), [handleBoardViewChange]);

  const [toolRequest, setToolRequest] = useState<ToolRequest | null>(null);
  // A tool opens beside the board, in the tool rail's side panel; "Open full
  // size" (and a candidate, who has no rail) opens the Tools view.
  const handleOpenTool = useCallback(
    (tool: ToolRequest['tool'], options?: { fullView?: boolean }) => {
      if (!options?.fullView && !hideInterviewTools) {
        requestToolPanel(tool);
        return;
      }
      writeInterviewToolQuery(tool);
      setToolRequest({ tool });
      handleBoardViewChange('tools');
    },
    [handleBoardViewChange, hideInterviewTools],
  );
  // A tool asked for anywhere opens in the rail beside the board; where this
  // viewer has no rail (a candidate, stage mode) it opens in the Tools view.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const tool = (event as CustomEvent<{ tool?: ToolRequest['tool'] }>).detail?.tool;
      if (hideInterviewTools && tool) handleOpenTool(tool, { fullView: true });
      else handleBoardViewChange('ideas');
    };
    window.addEventListener(OPEN_TOOL_PANEL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TOOL_PANEL_EVENT, onOpen);
  }, [handleBoardViewChange, handleOpenTool, hideInterviewTools]);
  const boardKey = collab.room ? `room:${collab.room}` : (problemCanvas?.key ?? 'solo');
  // In a room the room's board is on screen; the canvas syncs again once it ends.
  // On a room link not yet joined (a guest at the name gate, a host reloading)
  // this viewer's own canvas is left alone: no laying out, no account save.
  const roomLink = typeof window !== 'undefined' && !!readRoomFromUrl();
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
  const boardPolicy = boardSharePolicyOf(collab.session);
  const { isHost, isCollaborating, patchInterviewRuntime } = collab;
  const sessionKind = collab.session.kind;
  const publishMode = useCallback(
    (nextMode: BoardModeId) => {
      if (!isHost || !isCollaborating || sessionKind === 'solo') return;
      patchInterviewRuntime((runtime) => {
        const boardShare = boardShareWithMode(runtime.boardShare, nextMode);
        if (sameBoardShare(runtime.boardShare, boardShare)) return runtime;
        return { ...runtime, boardShare };
      });
    },
    [isHost, isCollaborating, sessionKind, patchInterviewRuntime],
  );
  const { mode, setMode } = useBoardMode({
    boardKey,
    initialPurpose: studyLike ? 'study' : 'interview',
    isHost: collab.isHost,
    publishedMode: boardPolicy.mode,
    onPublishMode: publishMode,
  });
  const hideModeTools = hideInterviewTools;
  useAppHeader({
    title: problemCanvas ? 'Study canvas' : studyBoard ? 'Study board' : 'Collaboration board',
    variant: studyLike ? 'none' : 'compact',
  });
  const selectMode = useCallback(
    (nextMode: BoardModeId) => {
      setMode(nextMode);
    },
    [setMode],
  );

  const frame = (
    <InterviewBoardFrame
      studyBoard={studyLike}
      stageRef={stageRef}
      lock={boardView === 'ideas' && roomLocked}
      onUnlock={collab.isHost ? unlockBoard : null}
    >
      <IdeaBoardSurface
        active={boardView === 'ideas'}
        canEdit={canEditBoard}
        onOpenTool={handleOpenTool}
        onSwitchToTools={switchToTools}
        hideInterviewTools={hideModeTools}
        debriefBoard={debriefBoard}
        compactChrome
        mode={mode}
        onSelectMode={selectMode}
        toolRailShared={studyBoard}
        problemCanvas={
          problemCanvas
            ? {
                ...problemCanvas,
                ready: canvasSync.ready && !roomLink && !problemCanvas.pending,
              }
            : undefined
        }
      />
      {toolsWanted ? (
        <Suspense
          fallback={
            boardView === 'tools' ? (
              <div
                role="status"
                className="grid h-full w-full place-items-center text-sm text-muted-foreground"
              >
                Loading tools…
              </div>
            ) : null
          }
        >
          <InterviewToolsSurface
            active={boardView === 'tools'}
            initialPokerCode={pokerJoinCode}
            requestedTool={toolRequest}
            canAddToBoard={canEditBoard}
            onBackToBoard={() => handleBoardViewChange('ideas')}
          />
        </Suspense>
      ) : null}
      <BoardModeDock
        mode={mode}
        boardView={boardView}
        hidden={candidateView && !studyLike}
        onSelectMode={selectMode}
      />
      <InterviewLocalSaveNotice candidateView={candidateView} stageMode={!!stageMode} />
      <QuestionCueDock boardView={boardView} onOpenTool={handleOpenTool} hidden={hideModeTools} />
      <StudyBoardLaunchBridge />
      <InterviewCanvasIntents studyBoard={studyLike} />
    </InterviewBoardFrame>
  );

  return (
    <>
      {!studyLike && <InterviewControlsBridge />}
      <GuestNameGate />
      <BoardChromeAutoHide enabled={autoHideChrome && !studyLike && boardView === 'ideas'} />
      {/* One toolkit room and store for the board's tool cards, the Tools view
          and the tool rail, so a pinned timer and the full timer are one
          state. Mounted around the chrome so the transport can read it. */}
      <ToolkitRoomScope>
        <ToolkitStoreProvider
          tools={TOOLKIT_TOOLS}
          localScope={problemCanvas ? STUDY_CANVAS_TOOLKIT_SCOPE : null}
        >
          <BoardToolkitBridge onOpenTool={handleOpenTool} />
          <BoardToolkitAutoLive enabled={!hideModeTools} followBoard={!!problemCanvas} />
          {problemCanvas ? <StudyCanvasToolDefaults /> : null}
          {problemCanvas ? (
            <ProblemCanvasChrome
              itemId={problemCanvas.itemId}
              sync={canvasSync}
              onReset={resetCanvas}
              {...(accountId && !inRoom && !roomLink
                ? {
                    historyOwner: `${accountId}:${auth?.identityEpoch ?? ''}`,
                    onRestoreHistory: restoreHistory,
                  }
                : {})}
              onUndoReset={resetUndo ? undoReset : null}
              joining={roomLink && !collab.isCollaborating}
              boardView={boardView}
              onBoardViewChange={handleBoardViewChange}
            >
              {frame}
            </ProblemCanvasChrome>
          ) : (
            <InterviewBoardChrome
              studyBoard={studyBoard}
              boardView={boardView}
              onBoardViewChange={handleBoardViewChange}
            >
              {frame}
            </InterviewBoardChrome>
          )}
        </ToolkitStoreProvider>
      </ToolkitRoomScope>
    </>
  );
}

/**
 * The study canvas keeps its own solo timer, so switching it to the study
 * template below never changes the timer a plain interview board shows.
 */
const STUDY_CANVAS_TOOLKIT_SCOPE: ToolkitLocalScope = {
  id: 'study-canvas',
  slots: [TIMER_TOOL.slot],
};

/**
 * A study canvas's tools start from studying, not interviewing: an untouched
 * stage timer (still on the default interview agenda, never started) switches
 * to the study template. Only solo, so a live room's timer is the host's call;
 * and only once, so picking the interview agenda by hand afterwards sticks.
 */
function StudyCanvasToolDefaults() {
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

/** One board per address: moving to another problem's canvas (or off it) starts it afresh. */
function InterviewBoardStageBody() {
  const canvasParam = useCanvasParam();
  return <InterviewBoardInner key={canvasParam ?? 'board'} canvasParam={canvasParam} />;
}

/**
 * The interview page: the room's session, chrome and collab sync around one
 * shared board (with the interviewer's tools as cards on it) and the Session
 * Toolkit.
 */
function InterviewBoardStage() {
  return (
    <CanvasCollabProvider>
      <StudioSessionProvider>
        <BoardProvider>
          <div className="h-full min-h-0 w-full">
            <InterviewBoardStageBody />
          </div>
        </BoardProvider>
      </StudioSessionProvider>
    </CanvasCollabProvider>
  );
}

export default InterviewBoardStage;
