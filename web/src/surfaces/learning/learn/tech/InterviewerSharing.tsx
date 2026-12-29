import { useEffect, useRef, useState } from 'react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { currentAccountSession } from '@/lib/session/accountSession';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { downloadText } from '@/lib/utils/downloadBlob';
import { countLabel } from '@/lib/utils/plural';
import {
  authorizeQuestionSharing,
  createQuestionSet,
  getQuestionAudio,
  getQuestionSubmission,
  listQuestionSets,
  revokeQuestionSet,
  type QuestionSet,
  type QuestionSubmission,
} from '@/platform/api/learnQuestionSets';
import { useCollabBridgeStore } from '@/store/collab';
import { pushQuestionSetToBoard } from '@/lib/interview/boardQuestions';
import { COMPANY_LOOPS, usePremiumFeature } from '@/hooks/premiumFeatures';
import { TechProUpgradeBanner, useTechCopy } from './TechSkillDrills';
import type { AccountSave } from './accountSaveMode';
import type { FlattenedInterviewQuestion } from './techInterviewQuestions';
import { numberedPrompts } from './interviewerDraft';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to finish that request. Try again.';
}

function Playback({ setId, questionId }: { setId: string; questionId: string }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  const play = async () => {
    const session = currentAccountSession();
    setLoading(true);
    setError('');
    try {
      const audio = await getQuestionAudio(setId, questionId);
      if (!audio.type.startsWith('audio/')) throw new Error('This recording is unavailable.');
      if (!session.signal.aborted && alive.current) setUrl(URL.createObjectURL(audio));
    } catch (error) {
      if (alive.current) setError(errorMessage(error));
    } finally {
      if (alive.current) setLoading(false);
    }
  };
  return (
    <>
      {url ? (
        <audio controls src={url} aria-label="Recorded answer" />
      ) : (
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className="tech-chip-btn"
          disabled={loading}
          onClick={() => void play()}
        >
          {loading ? 'Loading recording…' : 'Load recording'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function SharedLinks() {
  const [sets, setSets] = useState<QuestionSet[] | null>(null);
  const [submission, setSubmission] = useState<{ id: string; data: QuestionSubmission } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const load = async () => {
    const session = currentAccountSession();
    setPending(true);
    setSubmission(null);
    setError('');
    try {
      const result = await listQuestionSets();
      if (!session.signal.aborted) setSets(result.sets);
    } catch (error) {
      if (!session.signal.aborted) setError(errorMessage(error));
    } finally {
      if (!session.signal.aborted) setPending(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!sets) return;
    const next = sets.reduce((expiry, set) => {
      const time = Date.parse(set.expiresAt);
      return !set.revokedAt && time > now ? Math.min(expiry, time) : expiry;
    }, Infinity);
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(
      () => {
        setNow(Date.now());
        setSubmission(null);
      },
      Math.min(next - now, 2_147_483_647),
    );
    return () => window.clearTimeout(timer);
  }, [sets, now]);
  const revoke = async (set: QuestionSet) => {
    if (
      !(await requestConfirm({
        title: 'Revoke this link?',
        body: 'Recipients will lose access to these questions. This link cannot be reopened.',
        confirmLabel: 'Revoke link',
        tone: 'danger',
      }))
    )
      return;
    setPending(true);
    setError('');
    try {
      await revokeQuestionSet(set.id);
      setSubmission(null);
      setSets(
        (items) =>
          items?.map((item) =>
            item.id === set.id ? { ...item, revokedAt: new Date().toISOString() } : item,
          ) ?? null,
      );
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  };
  const review = async (id: string) => {
    setPending(true);
    setError('');
    setSubmission(null);
    try {
      setSubmission({ id, data: await getQuestionSubmission(id) });
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  };
  return (
    <section className="interviewer-history" aria-label="Shared links">
      <div className="interviewer-actions">
        <h3>Shared links</h3>
        <button
          tabIndex={pending ? -1 : 0}
          type="button"
          className="tech-chip-btn"
          disabled={pending}
          onClick={() => void load()}
        >
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {pending && <p role="status">Loading…</p>}
      {sets?.length === 0 && <p>Links you create will appear here.</p>}
      {sets?.map((set) => {
        const expired = Date.parse(set.expiresAt) <= now;
        const closed = set.revokedAt || expired;
        const answers = !closed && submission?.id === set.id ? submission.data.answers : null;
        return (
          <article key={set.id}>
            <h4>{set.title}</h4>
            <p>
              {set.mode === 'practice' ? 'Practice' : `Take-home · ${set.candidateEmail}`} ·{' '}
              {countLabel(set.questions.length, 'question')}
            </p>
            <div className="interviewer-actions">
              <span>
                {set.revokedAt
                  ? 'Revoked'
                  : expired
                    ? 'Expired'
                    : `Expires ${new Date(set.expiresAt).toLocaleString()}`}
              </span>
              {!closed && (
                <button
                  tabIndex={pending ? -1 : 0}
                  type="button"
                  className="tech-chip-btn"
                  disabled={pending}
                  onClick={() => void revoke(set)}
                >
                  Revoke
                </button>
              )}
              {set.mode === 'take-home' &&
                !closed &&
                (set.submittedAt ? (
                  <button
                    tabIndex={pending ? -1 : 0}
                    type="button"
                    className="tech-chip-btn"
                    disabled={pending}
                    onClick={() => (answers ? setSubmission(null) : void review(set.id))}
                  >
                    {answers ? 'Hide responses' : 'Review responses'}
                  </button>
                ) : (
                  <span>Awaiting submission</span>
                ))}
            </div>
            {answers ? (
              <ol>
                {set.questions.map((item) => {
                  const answer = answers.find((row) => row.questionId === item.questionId);
                  return (
                    <li key={item.questionId}>
                      <strong>{item.prompt}</strong>
                      <p>{answer?.text || (!answer?.audioBytes && 'No response')}</p>
                      {answer?.audioBytes ? (
                        <Playback setId={set.id} questionId={item.questionId} />
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <details>
                <summary>View prompts</summary>
                <ol>
                  {set.questions.map((item) => (
                    <li key={item.questionId}>{item.prompt}</li>
                  ))}
                </ol>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}

type Channel = 'practice' | 'take-home' | 'board' | 'copy' | 'download';

function ShareActions({ questions }: { questions: readonly FlattenedInterviewQuestion[] }) {
  const { copy } = useTechCopy();
  const collab = useCollabBridgeStore((state) => state.summary);
  const [channel, setChannel] = useState<Channel>('practice');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const action = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const room =
    collab.kind === 'interview' &&
    collab.boardPurpose !== 'study' &&
    collab.isHost &&
    collab.isCollaborating &&
    !collab.syncError &&
    !collab.readOnly
      ? collab.room
      : null;
  const text = numberedPrompts(questions.map((question) => question.question));
  const isLink = channel === 'practice' || channel === 'take-home';
  const boardBlocked = channel === 'board' && (!room || text.length > 4000);
  const share = async () => {
    if (action.current || boardBlocked) return;
    const session = currentAccountSession();
    action.current = true;
    setBusy(true);
    setStatus('');
    setError('');
    setFallback(false);
    try {
      if (isLink) {
        const created = await createQuestionSet({
          title: 'Interview questions',
          mode: channel,
          questions: questions.map((question) => ({
            skillId: question.skill.id,
            questionId: question.id,
          })),
          ...(channel === 'take-home' ? { candidateEmail: email.trim() } : {}),
        });
        if (!active.current || session.signal.aborted) return;
        if (numberedPrompts(created.questions.map((item) => item.prompt)) !== text) {
          await revokeQuestionSet(created.id);
          throw new Error('The questions changed. Refresh the catalog before sharing again.');
        }
        setLink(`${publicAppUrl()}/learn/questions#${encodeURIComponent(created.token)}`);
        setStatus(`Expires ${new Date(created.expiresAt).toLocaleString()}`);
        return;
      }
      await authorizeQuestionSharing();
      if (!active.current || session.signal.aborted) return;
      if (channel === 'download') {
        downloadText('interview-questions.txt', text);
        setStatus('Downloaded the complete question list.');
      } else if (channel === 'copy') {
        const copied = await copy(text);
        if (copied) setStatus('Copied the full question list.');
        else setFallback(true);
      } else if (room) {
        const result = pushQuestionSetToBoard(room, text);
        if (result === 'blocked')
          throw new Error(
            'The board is full, read-only or unavailable. Check the room and try again.',
          );
        setStatus(
          result === 'duplicate'
            ? 'This set is already on the board.'
            : 'Shared the complete set on the board.',
        );
      }
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      action.current = false;
      setBusy(false);
    }
  };

  if (link)
    return (
      <section className="interviewer-delivery" aria-label="New link">
        <h3>{channel === 'practice' ? 'Practice link' : 'Take-home link'}</h3>
        <p>
          {channel === 'practice'
            ? 'Anyone with this link can open it.'
            : `Only the verified account for ${email} can open this set.`}
        </p>
        <p>{status}</p>
        <input
          readOnly
          aria-label="Share link"
          value={link}
          onFocus={(event) => event.currentTarget.select()}
        />
        <button
          tabIndex={0}
          type="button"
          className="tech-primary-btn"
          onClick={() =>
            void copy(link).then((ok) => {
              if (ok) setStatus('Link copied.');
              else setError('Select the link and copy it manually.');
            })
          }
        >
          Copy link
        </button>
        {error && <p role="alert">{error}</p>}
        <p>Copy the link before leaving. You can revoke it under Shared links.</p>
      </section>
    );

  return (
    <form
      className="interviewer-delivery"
      onSubmit={(event) => {
        event.preventDefault();
        void share();
      }}
    >
      <h3>Share this set</h3>
      <label>
        Method
        <select
          value={channel}
          disabled={busy}
          onChange={(event) => {
            setChannel(event.target.value as Channel);
            setFallback(false);
            setError('');
            setStatus('');
          }}
        >
          <option value="practice">Practice link</option>
          <option value="take-home">Take-home link</option>
          <option value="board">Interview board</option>
          <option value="copy">Copy questions</option>
          <option value="download">Download text file</option>
        </select>
      </label>
      {channel === 'practice' && (
        <p>Anyone with this link can open it for 7 days. Their answers stay private.</p>
      )}
      {channel === 'take-home' && (
        <>
          <label>
            Candidate email
            <input
              type="email"
              autoComplete="off"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy}
            />
          </label>
          <p>
            The candidate must sign in with this verified email. Only you can review their
            submission. The link expires in 7 days.
          </p>
        </>
      )}
      {channel === 'board' &&
        (room ? (
          <p>
            Share all questions in one card on the interview board in room {room}. Everyone in the
            room can see it.
          </p>
        ) : (
          <div>
            <p>Open a live interview board as host to share the set.</p>
            <button
              tabIndex={0}
              type="button"
              className="tech-chip-btn"
              onClick={() => useCollabBridgeStore.getState().openHub('boards')}
            >
              Open boards
            </button>
          </div>
        ))}
      {channel === 'board' && text.length > 4000 && (
        <p role="alert">
          The set exceeds the 4,000-character board limit. Shorten it or choose another method.
        </p>
      )}
      <button
        tabIndex={busy || boardBlocked ? -1 : 0}
        type="submit"
        className="tech-primary-btn"
        disabled={busy || boardBlocked}
      >
        {busy
          ? 'Checking access…'
          : isLink
            ? 'Create link'
            : channel === 'board'
              ? 'Share on board'
              : channel === 'copy'
                ? 'Copy questions'
                : 'Download questions'}
      </button>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {fallback && (
        <label>
          Copy this list manually
          <textarea
            rows={7}
            readOnly
            value={text}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </form>
  );
}

export function InterviewerSharing({
  questions,
  account,
  showLinks,
}: {
  questions: readonly FlattenedInterviewQuestion[];
  account: AccountSave;
  showLinks: boolean;
}) {
  const pro = usePremiumFeature(COMPANY_LOOPS);
  if (showLinks) return account.sessionReady ? <SharedLinks /> : null;
  return (
    <div className="interviewer-share">
      <section aria-label="Prompt preview">
        <h3>What recipients see</h3>
        <ol>
          {questions.map((question) => (
            <li key={question.id}>{question.question}</li>
          ))}
        </ol>
        <p>Only these prompts are shared. Your guide and notes stay private.</p>
      </section>
      {!account.canAdopt || !pro.resolved || account.planUnresolved ? (
        <p role="status">Checking your plan…</p>
      ) : pro.allowed && account.sessionReady ? (
        <ShareActions
          key={JSON.stringify(questions.map((question) => question.question))}
          questions={questions}
        />
      ) : (
        <TechProUpgradeBanner
          title="Share interview sets"
          detail="Create links, share on a board, copy or download the full set. Your draft stays here for you to review after upgrading."
          signedIn={account.signedIn}
        />
      )}
    </div>
  );
}
