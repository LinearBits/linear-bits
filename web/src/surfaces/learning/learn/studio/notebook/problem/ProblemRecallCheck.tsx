import { useEffect, useId, useRef, useState } from 'react';
import { BrainCircuitIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from '@/content/dojo/problem/_generated/problemDojoPluginIds';
import { markRecallProblemCompleted } from '@/store/persistence/assessments';
import { gradeRecallCheck, pullRecallCheck, type RecallCheck } from '@/platform/api/learningApi';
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
  const request = useRef<AbortController | null>(null);
  const titleId = useId();
  const [check, setCheck] = useState<RecallCheck | null>(null);
  const [retry, setRetry] = useState(0);
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    void pullRecallCheck(item.id, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok || !result.data) {
        setError('Could not load the recall check. Try again.');
        return;
      }
      setCheck(result.data);
    });
    return () => controller.abort();
  }, [item.id, retry]);

  const level = check?.levels.find(({ id }) => !check.progress.completedLevelIds.includes(id));
  const choose = async (optionId: string) => {
    const signal = request.current?.signal;
    if (grading || !check || !level || !signal) return;
    setGrading(true);
    setError('');
    const result = await gradeRecallCheck(
      item.id,
      { contentVersion: check.contentVersion, levelId: level.id, optionId },
      signal,
    );
    if (signal.aborted) return;
    setGrading(false);
    if (!result.ok || !result.data) {
      if (!result.ok && result.status === 409) setCheck(null);
      setError('Could not check that answer. Try again.');
      return;
    }
    setSaved(result.data.saved !== false);
    setFeedback(`${result.data.correct ? 'Correct.' : 'Try again.'} ${result.data.explanation}`);
    setCheck({ ...check, progress: result.data.progress });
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
      {error ? <p role="alert">{error}</p> : null}
      {!check && error ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setError('');
            setRetry(retry + 1);
          }}
        >
          Retry
        </button>
      ) : null}
      {!check && !error ? <p role="status">Loading recall check…</p> : null}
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
