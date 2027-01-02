/**
 * The top bar of a problem's study canvas: back to the problem, the problem's
 * name, where the canvas is saved, and the two things a study canvas can do —
 * invite people to study it live, and reset it to its starting layout. There
 * is no delete: every learner has exactly one study canvas per problem.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowLeftIcon,
  CheckIcon,
  CloudOffIcon,
  CopyIcon,
  HardDriveIcon,
  Loader2Icon,
  LogInIcon,
  LogOutIcon,
  NetworkIcon,
  NotebookTabsIcon,
  RadioIcon,
  RotateCcwIcon,
  Undo2Icon,
  UserPlusIcon,
  UsersRoundIcon,
  XOctagonIcon,
} from 'lucide-react';
import { useCatalogItem } from '@/content/catalogStore';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { isYjsTransportEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';
import { openGoLiveSignIn, useIsAnonymousHost } from '@/hooks/anonymousHost';
import { copyTextToClipboard, endInterview } from '../interviewControls';
import { useInterviewBoardLimitPrompt } from '@/hooks/useInterviewBoardLimitPrompt';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import { AdmissionRoster } from '../console/AdmissionRoster';
import { CollabInlineCapsule } from '@/surfaces/collaboration/collab/CollabInlineCapsule';
import { setToolkitGoLiveOverride } from '../toolkit/useToolkitSession';
import type { BoardView } from './BoardViewSwitch';
import { CanvasToolsMenu } from './CanvasToolsMenu';
import { ProblemCanvasHistory } from './ProblemCanvasHistory';
import { problemStudioUrl } from './ideaBoardLinks';
import { problemLevel, PROBLEM_LEVEL_LABEL } from './ideaProblemNode';
import type { ProblemCanvasSync } from './useProblemCanvasSync';
import './problem-canvas.css';

const SAVE_LABEL: Readonly<Record<ProblemCanvasSync['status'], string>> = {
  device: 'Saved on this device',
  loading: 'Opening your canvas…',
  saving: 'Saving…',
  saved: 'Saved to your account',
  retrying: 'Saved here · retrying your account',
  'too-large': 'Too large for your account · saved here',
  'account-full': 'Account canvas limit reached · saved here',
};

function studyCanvasTitle(problemTitle: string): string {
  return `${problemTitle} · study canvas`;
}

function SaveStatus({ sync }: { sync: ProblemCanvasSync }) {
  const Icon =
    sync.status === 'saving' || sync.status === 'loading'
      ? Loader2Icon
      : sync.status === 'saved'
        ? CheckIcon
        : sync.status === 'device'
          ? HardDriveIcon
          : CloudOffIcon;
  return (
    <span className="problem-canvas-bar__save" role="status" data-status={sync.status}>
      <Icon
        size={13}
        aria-hidden
        className={
          sync.status === 'saving' || sync.status === 'loading' ? 'animate-spin' : undefined
        }
      />
      <span>{SAVE_LABEL[sync.status]}</span>
      {sync.signIn ? (
        <button
          tabIndex={0}
          type="button"
          className="problem-canvas-bar__link"
          aria-label="Sign in for free sync"
          onClick={sync.signIn}
        >
          <LogInIcon size={14} aria-hidden />
          <span>Sign in for free sync</span>
        </button>
      ) : null}
    </span>
  );
}

/**
 * A bar button that asks first. The question opens with focus on the safe
 * answer (so it is announced, and Enter keeps things as they are); Esc or a
 * press outside closes it.
 */
function ConfirmButton({
  label,
  title,
  disabled,
  children,
  dialogLabel,
  question,
  detail,
  confirm,
  onConfirm,
}: {
  label: string;
  title: string;
  disabled: boolean;
  children: ReactNode;
  dialogLabel: string;
  question: string;
  detail: string;
  confirm: ReactNode;
  onConfirm: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const detailId = useId();
  useEffect(() => {
    if (!confirming) return;
    keep.current?.focus();
    const away = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setConfirming(false);
    };
    // Captured and consumed: the one Esc closes this question only, rather than
    // also leaving full window (whose listener sits on window too), and focus
    // goes back to the trigger instead of falling to the page.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setConfirming(false);
      trigger.current?.focus();
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', escape, true);
    };
  }, [confirming]);
  return (
    <div ref={wrap} className="problem-canvas-bar__reset">
      <button
        tabIndex={disabled ? -1 : 0}
        ref={trigger}
        type="button"
        className="problem-canvas-bar__btn"
        aria-expanded={confirming}
        aria-haspopup="dialog"
        aria-label={label}
        disabled={disabled}
        title={title}
        onClick={() => setConfirming((open) => !open)}
      >
        {children}
      </button>
      {confirming ? (
        <div
          className="problem-canvas-bar__confirm"
          role="dialog"
          aria-label={dialogLabel}
          aria-describedby={detailId}
        >
          <p id={detailId}>
            <strong>{question}</strong> {detail}
          </p>
          <div>
            <button
              tabIndex={0}
              type="button"
              className="problem-canvas-bar__btn problem-canvas-bar__btn--danger"
              onClick={() => {
                setConfirming(false);
                onConfirm();
              }}
            >
              {confirm}
            </button>
            <button
              tabIndex={0}
              ref={keep}
              type="button"
              className="problem-canvas-bar__btn"
              onClick={() => {
                setConfirming(false);
                trigger.current?.focus();
              }}
            >
              Keep it
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ResetButton({ onReset, disabled }: { onReset: () => void; disabled: boolean }) {
  return (
    <ConfirmButton
      label="Reset canvas"
      title={disabled ? 'End the live session to reset the canvas' : 'Reset canvas'}
      disabled={disabled}
      dialogLabel="Reset the study canvas"
      question="Start this canvas over?"
      detail="Every card, note and drawing on it is replaced by the starting layout. You can take it back for a few seconds."
      confirm={
        <>
          <RotateCcwIcon size={14} aria-hidden /> Reset canvas
        </>
      }
      onConfirm={onReset}
    >
      <RotateCcwIcon size={15} aria-hidden /> <span>Reset</span>
    </ConfirmButton>
  );
}

/** Go live: a study room seeded with this canvas, which keeps what the group adds. */
function LiveControls({ title }: { title: string }) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { synced, status } = useYjsCollab();
  const anonymous = useIsAnonymousHost();
  const inviteUrl = useInterviewInviteUrl();
  const { promptUpgrade } = useInterviewBoardLimitPrompt('problem-canvas-board-limit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );
  const live = collab.isCollaborating;
  const people = new Set([
    ...collab.players.map((player) => player.id),
    ...(collab.self ? [collab.self.id] : []),
  ]).size;

  const goLive = async (): Promise<boolean> => {
    setError(null);
    if (!isYjsTransportEnabled()) {
      setError('Live study is unavailable here.');
      return false;
    }
    if (anonymous) {
      openGoLiveSignIn();
      return false;
    }
    setBusy(true);
    try {
      const room = await collab.startInterviewSession('', undefined, undefined, {
        purpose: 'study',
        title: studyCanvasTitle(title),
      });
      if (!room) throw new Error('Room unavailable');
      return true;
    } catch (err) {
      const limit = err instanceof Error && err.name === 'InterviewBoardLimitError';
      const message = limit ? err.message : 'Could not start a live session. Try again.';
      setError(message);
      if (limit) promptUpgrade(message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  // One way live: a tool's own "Go live" starts this study session, and the
  // tools follow it into the room (BoardToolkitAutoLive with followBoard).
  const goLiveRef = useRef(goLive);
  goLiveRef.current = goLive;
  useEffect(() => {
    if (live) return;
    return setToolkitGoLiveOverride(() => goLiveRef.current(), runtime);
  }, [live, runtime]);

  if (!live) {
    return (
      <>
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          className="problem-canvas-bar__btn problem-canvas-bar__btn--primary"
          onClick={() => void goLive()}
          disabled={busy}
          aria-label="Study together"
          title="Study together"
        >
          {busy ? (
            <Loader2Icon size={15} className="animate-spin" aria-hidden />
          ) : (
            <UserPlusIcon size={15} aria-hidden />
          )}
          <span>Study together</span>
        </button>
        {error ? (
          <span role="alert" className="problem-canvas-bar__error">
            {error}
          </span>
        ) : null}
      </>
    );
  }
  return (
    <>
      <span className="problem-canvas-bar__live" role="status">
        <RadioIcon size={13} aria-hidden />
        <span>{synced ? (status === 'connected' ? 'Live' : 'Reconnecting') : 'Connecting'}</span>
      </span>
      <span className="problem-canvas-bar__people">
        <UsersRoundIcon size={14} aria-hidden /> <span aria-hidden>{people}</span>
        <span className="sr-only">
          {people} {people === 1 ? 'person' : 'people'} studying
        </span>
      </span>
      {/* This bar replaces the interview transport, and console mode hides the
          canvas HUD, so a join request has nowhere else to show. The people
          count only includes seats the relay already accepted. */}
      {collab.isHost && collab.session.sessionId ? <AdmissionRoster compact /> : null}
      <CollabInlineCapsule variant="toolbar" />
      {collab.isHost ? (
        <>
          <button
            tabIndex={!inviteUrl ? -1 : 0}
            type="button"
            className="problem-canvas-bar__btn problem-canvas-bar__btn--primary"
            disabled={!inviteUrl}
            aria-label={copied ? 'Invite link copied' : 'Copy invite link'}
            title={copied ? 'Invite link copied' : 'Copy invite link'}
            onClick={() =>
              void copyTextToClipboard(inviteUrl).then((ok) => {
                setCopied(ok);
                // Denied clipboard: hand over the link to copy by hand.
                setError(ok ? null : `Could not copy. Select the link: ${inviteUrl}`);
                if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
                if (ok) copiedTimer.current = window.setTimeout(() => setCopied(false), 2400);
              })
            }
          >
            {copied ? <CheckIcon size={15} aria-hidden /> : <CopyIcon size={15} aria-hidden />}
            <span>{copied ? 'Copied' : 'Copy invite'}</span>
          </button>
          <ConfirmButton
            label="End session"
            title="End session"
            disabled={busy}
            dialogLabel="End the live session"
            question="End this session for everyone?"
            detail="Every participant leaves the study room. Your canvas keeps what the group added."
            confirm={
              <>
                <XOctagonIcon size={14} aria-hidden /> End for everyone
              </>
            }
            onConfirm={() => {
              setBusy(true);
              setError(null);
              void endInterview({ ...collab, runtime })
                .then((result) => {
                  if (!result.ok) setError(result.error ?? 'Could not end the session. Try again.');
                })
                .finally(() => setBusy(false));
            }}
          >
            <XOctagonIcon size={15} aria-hidden /> <span>End session</span>
          </ConfirmButton>
          {error ? (
            <span role="alert" className="problem-canvas-bar__error">
              {error}
            </span>
          ) : null}
        </>
      ) : (
        <button
          tabIndex={0}
          type="button"
          className="problem-canvas-bar__btn"
          onClick={() => collab.leaveSession()}
          aria-label="Leave session"
          title="Leave session"
        >
          <LogOutIcon size={15} aria-hidden /> <span>Leave</span>
        </button>
      )}
    </>
  );
}

export function ProblemCanvasChrome({
  itemId,
  sync,
  onReset,
  onUndoReset,
  historyOwner,
  onRestoreHistory,
  joining,
  boardView,
  onBoardViewChange,
  children,
}: {
  itemId: string;
  sync: ProblemCanvasSync;
  onReset: () => void;
  /** Present for a few seconds after a reset: put the canvas back as it was. */
  onUndoReset: (() => void) | null;
  historyOwner?: string;
  onRestoreHistory?: (update: string) => void;
  /** On an invite link, before the room has let this viewer in. */
  joining: boolean;
  boardView: BoardView;
  onBoardViewChange: (view: BoardView) => void;
  children: ReactNode;
}) {
  const item = useCatalogItem(itemId);
  const collab = useCanvasCollab();
  const title = item?.title ?? 'Problem';
  const level = problemLevel(item?.difficulty);
  return (
    <div className="problem-canvas-shell" data-board-view={boardView}>
      <header className="problem-canvas-bar">
        <a
          className="problem-canvas-bar__back"
          href={problemStudioUrl(itemId)}
          aria-label={`Back to ${title}`}
        >
          <ArrowLeftIcon size={17} aria-hidden />
        </a>
        <span className="problem-canvas-bar__mark" aria-hidden>
          <NotebookTabsIcon size={18} />
        </span>
        <div className="problem-canvas-bar__identity">
          <span className="problem-canvas-bar__eyebrow">Study canvas</span>
          <h1 title={title}>
            <span className="problem-canvas-bar__title">{title}</span>
            {level ? (
              <span className="problem-canvas-bar__level" data-level={level}>
                {PROBLEM_LEVEL_LABEL[level]}
              </span>
            ) : null}
          </h1>
        </div>
        <CanvasToolsMenu boardView={boardView} onBoardViewChange={onBoardViewChange} />
        {boardView === 'ideas' ? (
          <button
            tabIndex={0}
            type="button"
            className="problem-canvas-bar__btn"
            aria-label="System Design"
            title="Open System Design Studio"
            onClick={() => onBoardViewChange('design')}
          >
            <NetworkIcon size={15} aria-hidden /> <span>System Design</span>
          </button>
        ) : null}
        {collab.isCollaborating || joining ? null : <SaveStatus sync={sync} />}
        {historyOwner && onRestoreHistory && !collab.isCollaborating && !joining ? (
          <ProblemCanvasHistory
            key={`${historyOwner}:${itemId}`}
            itemId={itemId}
            saved={sync.status === 'saved'}
            onRestore={onRestoreHistory}
          />
        ) : null}
        {joining ? (
          <span className="problem-canvas-bar__live" role="status">
            <Loader2Icon size={13} className="animate-spin" aria-hidden />
            <span>Joining the study room…</span>
          </span>
        ) : (
          <LiveControls title={title} />
        )}
        {onUndoReset ? (
          <button
            tabIndex={0}
            type="button"
            className="problem-canvas-bar__btn problem-canvas-bar__btn--undo"
            onClick={onUndoReset}
            aria-label="Undo reset"
            title="Undo reset"
          >
            <Undo2Icon size={15} aria-hidden /> <span>Undo reset</span>
          </button>
        ) : (
          <ResetButton onReset={onReset} disabled={collab.isCollaborating || joining} />
        )}
      </header>
      <div className="problem-canvas-shell__body">{children}</div>
    </div>
  );
}
