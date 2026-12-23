import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  LayoutGridIcon,
  Loader2Icon,
  LogOutIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  RadioIcon,
  UsersRoundIcon,
  XOctagonIcon,
} from 'lucide-react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { collabLiveStatus } from '@/surfaces/collaboration/collab/collabLiveStatus';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { isYjsTransportEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';
import { copyTextToClipboard, endInterview } from '../interviewControls';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import { AdmissionRoster } from '../console/AdmissionRoster';
import { CollabInlineCapsule } from '@/surfaces/collaboration/collab/CollabInlineCapsule';
import { ConsolePopover } from '../console/overlays';
import {
  clearStudyBoardRequest,
  peekStudyBoardRequest,
  settleStudyBoardTitle,
} from './studyBoardHandoff';
import { StudyBoardWorkspace } from './StudyBoardWorkspace';
import { BoardViewSwitch, type BoardView } from '../board/BoardViewSwitch';
import { PinMenu } from '../board/PinMenu';
import { roomParticipants } from '../board/BoardParticipantList';
import './study-board.css';

const DESK_PIN_KEY = 'linearbits:shared-desk:pinned';

export function StudyBoardChrome({
  children,
  boardView = 'ideas',
  onBoardViewChange = () => {},
}: {
  children: ReactNode;
  boardView?: BoardView | undefined;
  onBoardViewChange?: ((view: BoardView) => void) | undefined;
}) {
  const { goHome } = useWorkspaceNavigation();
  const collab = useCanvasCollab();
  const { synced, status, persistenceError, mode } = useYjsCollab();
  const live = collabLiveStatus({
    mode: mode ?? (synced ? 'transport' : 'off'),
    synced,
    status,
    transportEnabled: isYjsTransportEnabled(),
    persistenceError,
  });
  const inviteUrl = useInterviewInviteUrl();
  const [copied, setCopied] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [roomActionsOpen, setRoomActionsOpen] = useState(false);
  const roomActionsTrigger = useRef<HTMLButtonElement>(null);
  const confirmCloseButton = useRef<HTMLButtonElement>(null);
  const closeBoardButton = useRef<HTMLButtonElement>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(true);
  const [workspacePinned, setWorkspacePinned] = useState(() => {
    try {
      return window.localStorage.getItem(DESK_PIN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobilePane, setMobilePane] = useState<'board' | 'workspace'>('board');
  useEffect(() => {
    try {
      window.localStorage.setItem(DESK_PIN_KEY, String(workspacePinned));
    } catch {
      // A private browsing session can still pin for the current visit.
    }
  }, [workspacePinned]);
  const toggleWorkspace = () => {
    setWorkspaceOpen((open) => !open);
    setMobilePane('board');
    if (workspacePinned) setWorkspacePinned(false);
  };
  const togglePin = () => {
    setWorkspacePinned((pinned) => !pinned);
    setWorkspaceOpen(true);
  };
  const boardTitle = collab.session.boardTitle;
  const runtime = useAppRuntime();
  const title = boardTitle || peekStudyBoardRequest(runtime) || 'Collaboration board';
  // Once the room reports its own title the requested one has done its job;
  // keeping it made the next board opened via search wear this board's name.
  useEffect(() => {
    if (boardTitle) settleStudyBoardTitle(runtime);
  }, [boardTitle, runtime]);
  const people = roomParticipants(collab).length;
  const closeRoomActions = () => {
    if (closing) return;
    setRoomActionsOpen(false);
    setConfirmClose(false);
    setCloseError(null);
  };

  const back = () => {
    clearStudyBoardRequest(runtime);
    useCollabBridgeStore.getState().openHub('boards');
  };

  // Back only leaves the page: the board stayed "Live" in the list forever,
  // its invite kept admitting people, and a guest had no way out at all. The
  // host closes the board for everyone (the row shows Closed and can be
  // reopened later); a guest simply leaves the room.
  const closeBoard = async () => {
    if (closing) return;
    setClosing(true);
    setCloseError(null);
    const result = await endInterview({ ...collab, runtime });
    setClosing(false);
    if (!result.ok) {
      setCloseError(result.error ?? 'Could not close the board. Try again.');
      return;
    }
    setConfirmClose(false);
    back();
  };

  const leaveBoard = () => {
    collab.leaveSession();
    clearStudyBoardRequest(runtime);
    goHome();
  };

  const share = async () => {
    if (!inviteUrl) return;
    const okay = await copyTextToClipboard(inviteUrl);
    setCopied(okay);
    setShareFailed(!okay);
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    if (okay) copiedTimer.current = window.setTimeout(() => setCopied(false), 2400);
  };

  return (
    <div
      className="study-board-shell"
      data-workspace-open={workspaceOpen}
      data-workspace-pinned={workspacePinned}
      data-mobile-pane={mobilePane}
      data-board-view={boardView}
    >
      <header className="study-board-topbar">
        <button
          tabIndex={0}
          type="button"
          className="study-board-topbar__back"
          onClick={back}
          aria-label="Back to boards"
        >
          <ArrowLeftIcon size={17} />
        </button>
        <div className="study-board-topbar__mark" aria-hidden>
          <LayoutGridIcon size={19} />
        </div>
        <div className="study-board-topbar__identity">
          <h1 title={title}>{title}</h1>
        </div>
        <div
          className="study-board-topbar__live"
          role="status"
          data-error={!!persistenceError || undefined}
        >
          <RadioIcon size={13} />
          <span>{live.pill}</span>
        </div>
        <BoardViewSwitch value={boardView} onChange={onBoardViewChange} />
        <PinMenu boardView={boardView} />
        <CollabInlineCapsule variant="toolbar" />
        {collab.isHost && collab.isCollaborating && collab.session.sessionId ? (
          <AdmissionRoster compact />
        ) : null}
        {boardView !== 'tools' && (
          <button
            tabIndex={0}
            type="button"
            className="study-board-topbar__view study-board-topbar__view--desktop"
            onClick={toggleWorkspace}
            aria-controls="study-workspace-panel"
            aria-expanded={workspaceOpen}
            aria-label={workspaceOpen ? 'Focus board' : 'Show study tools'}
          >
            {workspaceOpen ? <PanelRightCloseIcon size={16} /> : <PanelRightOpenIcon size={16} />}
            <span>{workspaceOpen ? 'Focus board' : 'Study tools'}</span>
          </button>
        )}
        {boardView !== 'tools' && (
          <button
            tabIndex={0}
            type="button"
            className="study-board-topbar__view study-board-topbar__view--mobile"
            onClick={() => setMobilePane((pane) => (pane === 'board' ? 'workspace' : 'board'))}
            aria-controls="study-workspace-panel"
            aria-expanded={mobilePane === 'workspace'}
            aria-label={mobilePane === 'board' ? 'Open study tools' : 'Back to board'}
          >
            {mobilePane === 'board' ? (
              <PanelRightOpenIcon size={16} />
            ) : (
              <LayoutGridIcon size={16} />
            )}
            <span>{mobilePane === 'board' ? 'Study tools' : 'Board'}</span>
          </button>
        )}
        <div className="relative shrink-0">
          <button
            tabIndex={0}
            ref={roomActionsTrigger}
            type="button"
            className="study-board-topbar__room"
            aria-haspopup="dialog"
            aria-expanded={roomActionsOpen}
            aria-label={`Room controls, ${people} ${people === 1 ? 'person' : 'people'} in the board`}
            title="Room controls"
            onClick={() => (roomActionsOpen ? closeRoomActions() : setRoomActionsOpen(true))}
          >
            <UsersRoundIcon size={16} aria-hidden="true" />
            <span aria-hidden="true">{people}</span>
            <ChevronDownIcon
              className="study-board-topbar__room-chevron"
              size={13}
              aria-hidden="true"
            />
          </button>
          <ConsolePopover
            open={roomActionsOpen}
            onClose={closeRoomActions}
            anchorRef={roomActionsTrigger}
            label="Room controls"
            className="study-board-room-menu"
          >
            <p className="study-board-room-menu__people">
              <UsersRoundIcon size={15} aria-hidden="true" />
              {people} {people === 1 ? 'person' : 'people'} in the board
            </p>
            {collab.isHost && inviteUrl && (
              <button
                tabIndex={0}
                type="button"
                className="study-board-room-menu__action"
                onClick={() => void share()}
              >
                {copied ? (
                  <CheckIcon size={16} aria-hidden="true" />
                ) : (
                  <CopyIcon size={16} aria-hidden="true" />
                )}
                <span aria-live="polite">
                  {shareFailed
                    ? 'Could not copy the invite link'
                    : copied
                      ? 'Invite link copied'
                      : 'Copy invite link'}
                </span>
              </button>
            )}
            {shareFailed && inviteUrl && (
              <input
                className="study-board-room-menu__invite"
                readOnly
                value={inviteUrl}
                aria-label="Invite link"
                onFocus={(event) => event.currentTarget.select()}
              />
            )}
            {collab.isHost &&
              collab.isCollaborating &&
              (confirmClose ? (
                <div
                  className="study-board-room-menu__confirm"
                  role="group"
                  aria-label="Close board"
                >
                  <button
                    tabIndex={closing ? -1 : 0}
                    ref={confirmCloseButton}
                    type="button"
                    className="study-board-room-menu__action study-board-room-menu__action--danger"
                    onClick={() => void closeBoard()}
                    disabled={closing}
                  >
                    {closing ? (
                      <Loader2Icon size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <XOctagonIcon size={16} aria-hidden="true" />
                    )}
                    {closing ? 'Closing…' : 'Close the board for everyone'}
                  </button>
                  <button
                    tabIndex={closing ? -1 : 0}
                    type="button"
                    className="study-board-room-menu__action"
                    onClick={() => {
                      setConfirmClose(false);
                      setCloseError(null);
                      requestAnimationFrame(() => closeBoardButton.current?.focus());
                    }}
                    disabled={closing}
                  >
                    Keep open
                  </button>
                  {closeError && <p role="alert">{closeError}</p>}
                </div>
              ) : (
                <button
                  tabIndex={0}
                  ref={closeBoardButton}
                  type="button"
                  className="study-board-room-menu__action study-board-room-menu__action--danger"
                  onClick={() => {
                    setConfirmClose(true);
                    requestAnimationFrame(() => confirmCloseButton.current?.focus());
                  }}
                >
                  <XOctagonIcon size={16} aria-hidden="true" /> Close board
                </button>
              ))}
            {!collab.isHost && collab.isCollaborating && (
              <button
                tabIndex={0}
                type="button"
                className="study-board-room-menu__action study-board-room-menu__action--danger"
                onClick={leaveBoard}
              >
                <LogOutIcon size={16} aria-hidden="true" /> Leave board
              </button>
            )}
          </ConsolePopover>
        </div>
      </header>
      <div className="study-board-shell__body">
        {children}
        <StudyBoardWorkspace
          open={workspaceOpen}
          pinned={workspacePinned}
          onToggle={toggleWorkspace}
          onPinToggle={togglePin}
        />
      </div>
    </div>
  );
}
