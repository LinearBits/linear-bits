import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BrainCircuitIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from '@/content/dojo/problem/_generated/problemDojoPluginIds';
import { markRecallProblemCompleted } from '@/store/persistence/assessments';
import { gradeRecallCheck, pullRecallCheck, type RecallCheck } from '@/platform/api/learningApi';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { currentAccountSession } from '@/lib/session/accountSession';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';

const authoredChecks = new Set<string>(AUTHORED_PROBLEM_DOJO_PLUGIN_IDS);

export function ProblemRecallCheck({ item }: { item: Item }) {
  const auth = useAuthOptional();
  const [open, setOpen] = useState(false);
  const problemId = item.pluginId ?? item.id;
  if (
    !auth?.configured ||
    auth.impersonating ||
    (item.locked && !item.unlock?.requires_auth) ||
    !authoredChecks.has(problemId)
  ) {
    return null;
  }

  const accountId = auth.isAnonymous ? null : auth.userId;
  const start = () => {
    if (!accountId && item.locked) {
      openAuthDialog({ tab: 'signup', source: 'problem-recall-check' });
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        tabIndex={0}
        type="button"
        onClick={start}
        aria-label="Recall check"
        className="nb-recall-check__trigger"
      >
        <BrainCircuitIcon size={16} aria-hidden="true" />
      </button>
      {open ? (
        <RecallCheckDialog
          key={`${accountId ?? 'guest'}:${item.id}`}
          item={item}
          accountId={accountId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function RecallCheckDialog({
  item,
  accountId,
  onClose,
}: {
  item: Item;
  accountId: string | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const gradeRequest = useRef<AbortController | null>(null);
  const titleId = useId();
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(true);
  const [clearedOnConflict, setClearedOnConflict] = useState(false);

  const checkQuery = useMemo(
    () =>
      accountQuery<RecallCheck>(
        ['learning', 'recall-check', accountId ?? 'guest', item.id],
        async (signal) => {
          const result = await pullRecallCheck(item.id, signal);
          if (!result.ok || !result.data) {
            throw new Error('Could not load the recall check. Try again.');
          }
          return result.data;
        },
        { staleTime: 0 },
      ),
    [accountId, item.id],
  );
  const checkResult = useAccountQuery(checkQuery);
  const check = clearedOnConflict ? null : (checkResult.data ?? null);
  const shownError =
    error || (!check && checkResult.isError ? 'Could not load the recall check. Try again.' : '');

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(
    () => () => {
      gradeRequest.current?.abort();
    },
    [],
  );

  const level = check?.levels.find(({ id }) => !check.progress.completedLevelIds.includes(id));
  const choose = async (optionId: string) => {
    if (grading || !check || !level) return;
    gradeRequest.current?.abort();
    const controller = new AbortController();
    gradeRequest.current = controller;
    setGrading(true);
    setError('');
    const result = await gradeRecallCheck(
      item.id,
      { contentVersion: check.contentVersion, levelId: level.id, optionId },
      controller.signal,
    );
    if (controller.signal.aborted) return;
    setGrading(false);
    if (!result.ok || !result.data) {
      if (!result.ok && result.status === 409) setClearedOnConflict(true);
      setError('Could not check that answer. Try again.');
      return;
    }
    setSaved(result.data.saved !== false);
    setFeedback(`${result.data.correct ? 'Correct.' : 'Try again.'} ${result.data.explanation}`);
    setAccountQueryData(currentAccountSession().identity, checkQuery, {
      ...check,
      progress: result.data.progress,
    });
    if (accountId && result.data.progress.completed && result.data.saved !== false) {
      markRecallProblemCompleted(item.pluginId ?? item.id);
    }
  };

  return (
    <dialog ref={dialog} className="nb-recall-check" aria-labelledby={titleId} onClose={onClose}>
      <header className="nb-recall-check__header">
        <h2 id={titleId}>Recall check</h2>
        <button tabIndex={0} type="button" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </header>
      <p>{item.title}</p>
      {shownError ? <p role="alert">{shownError}</p> : null}
      {!check && shownError ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setError('');
            setClearedOnConflict(false);
            void checkResult.refetch();
          }}
        >
          Retry
        </button>
      ) : null}
      {!check && !shownError ? <p role="status">Loading recall check…</p> : null}
      {level && check ? (
        <fieldset disabled={grading}>
          <legend>{level.prompt}</legend>
          <p>
            {check.progress.completedLevelIds.length + 1} of {check.levels.length}
          </p>
          {level.options.map((option) => (
            <button
              tabIndex={0}
              type="button"
              key={option.id}
              onClick={() => void choose(option.id)}
            >
              {option.label}
            </button>
          ))}
        </fieldset>
      ) : null}
      {feedback ? <p role="status">{feedback}</p> : null}
      {check?.progress.completed ? (
        <p>
          {accountId && saved
            ? 'Recall complete. This counts toward course completion.'
            : 'Recall complete for this visit.'}
        </p>
      ) : null}
    </dialog>
  );
}
