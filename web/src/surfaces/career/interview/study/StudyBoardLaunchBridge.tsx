import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ArrowRightIcon, Loader2Icon, RotateCcwIcon } from 'lucide-react';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import {
  STUDY_BOARD_SIGN_IN_LABEL,
  openGoLiveSignIn,
  useIsAnonymousHost,
} from '@/hooks/anonymousHost';
import { clearDebriefSession } from '@/store/interview/debriefSession';
import { exitPractice } from '../console/studioStore';
import { useInterviewBoardLimitPrompt } from '@/hooks/useInterviewBoardLimitPrompt';
import {
  clearStudyBoardRequest,
  subscribeStudyBoardRequest,
  takeStudyBoardRequest,
} from './studyBoardHandoff';
import { isYjsTransportEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';

export function StudyBoardLaunchBridge() {
  const runtime = useAppRuntime();
  const { startInterviewSession } = useCanvasCollab();
  const anonymousHost = useIsAnonymousHost();
  const { canUpgrade, planName, promptUpgrade } = useInterviewBoardLimitPrompt(
    'study-board-launch-limit',
  );
  const promptUpgradeRef = useRef(promptUpgrade);
  promptUpgradeRef.current = promptUpgrade;
  // Read through a ref so `start` keeps its identity when auth settles: the
  // consume effect below subscribes on it, and a re-subscription mid-launch
  // would re-run `consume` against a request already taken.
  const anonymousHostRef = useRef(anonymousHost);
  anonymousHostRef.current = anonymousHost;
  const launching = useRef(false);
  const [title, setTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // A deterministic failure: "Try again" would fail identically.
  const [retryable, setRetryable] = useState(true);
  const [signInRequired, setSignInRequired] = useState(false);
  const [limitReached, setLimitReached] = useState(false);

  const start = useCallback(
    async (nextTitle: string) => {
      setError(null);
      setLoading(true);
      setSignInRequired(false);
      setLimitReached(false);
      if (!isYjsTransportEnabled()) {
        setRetryable(false);
        setError('Live collaboration is unavailable in this environment.');
        setLoading(false);
        return;
      }
      // A study board is a session row shared with classmates: it needs an
      // account. The solo board on this device stays open behind the card.
      if (anonymousHostRef.current) {
        setRetryable(false);
        setSignInRequired(true);
        setError('A study board is saved to your account so classmates can join it.');
        setLoading(false);
        return;
      }
      setRetryable(true);
      clearDebriefSession(runtime);
      exitPractice(runtime);
      try {
        const room = await startInterviewSession('', undefined, undefined, {
          purpose: 'study',
          title: nextTitle,
        });
        if (!room) throw new Error('Room unavailable');
        clearStudyBoardRequest(runtime);
        setTitle(null);
      } catch (err) {
        const limit = err instanceof Error && err.name === 'InterviewBoardLimitError';
        // The allowance refuses again until a board is ended: no retry for it.
        if (limit) {
          setRetryable(false);
          setLimitReached(true);
          promptUpgradeRef.current(err.message);
        }
        setError(
          limit
            ? err.message
            : 'The study board could not open. Check the connection and try again.',
        );
      } finally {
        setLoading(false);
      }
    },
    [runtime, startInterviewSession],
  );

  // Consume on mount and again whenever My interviews queues a request while
  // this canvas is already mounted; a one-shot ref left later requests unread.
  useEffect(() => {
    const consume = () => {
      if (launching.current) return;
      const next = takeStudyBoardRequest(runtime);
      if (!next) return;
      launching.current = true;
      setTitle(next);
      void start(next).finally(() => {
        launching.current = false;
      });
    };
    consume();
    return subscribeStudyBoardRequest(consume, runtime);
  }, [runtime, start]);

  const dismiss = useCallback(() => {
    clearStudyBoardRequest(runtime);
    setTitle(null);
  }, [runtime]);
  // The card covers the page: Esc is always a way back to the board behind it.
  const failed = !!title && !loading && !!error;
  useLayoutEffect(() => {
    if (!failed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [failed, dismiss]);

  if (!title) return null;
  const dismissButton = (
    <button tabIndex={0} type="button" onClick={dismiss}>
      Dismiss
    </button>
  );
  return (
    <div className="study-board-launch" role="status">
      <div className="study-board-launch__card">
        <span className="study-board-launch__eyebrow">Collaboration board</span>
        <h2>{title}</h2>
        <p>{loading ? 'Opening your shared workspace…' : error}</p>
        {error ? (
          retryable ? (
            <>
              <button
                tabIndex={loading ? -1 : 0}
                type="button"
                onClick={() => void start(title)}
                disabled={loading}
              >
                <RotateCcwIcon size={15} /> Try again <ArrowRightIcon size={15} />
              </button>
              {dismissButton}
            </>
          ) : (
            <>
              {signInRequired ? (
                <button tabIndex={0} type="button" onClick={openGoLiveSignIn}>
                  {STUDY_BOARD_SIGN_IN_LABEL} <ArrowRightIcon size={15} />
                </button>
              ) : limitReached && canUpgrade ? (
                <button tabIndex={0} type="button" onClick={() => promptUpgrade(error)}>
                  Upgrade to {planName} <ArrowRightIcon size={15} />
                </button>
              ) : null}
              {dismissButton}
            </>
          )
        ) : (
          <Loader2Icon size={18} className="animate-spin" aria-hidden />
        )}
      </div>
    </div>
  );
}
