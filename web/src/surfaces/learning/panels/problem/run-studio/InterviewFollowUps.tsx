import { useEffect, useRef, useState } from 'react';
import { CheckIcon, Loader2Icon, PlayIcon, XIcon } from 'lucide-react';
import { loadProblemFollowUps, type ProblemFollowUp } from '@/content/followUps';
import {
  buildRunnableProgram,
  buildRunnableSuiteProgram,
  runEngineFor,
  splitSuiteOutcomes,
} from '@/lib/run';
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import {
  accountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { useProblemStat } from '@/store/persistence/progress';
import { runDiagnostic, useHostedLab, useHostedLabRunner, type HostedLab } from './hostedLab';
import { displayOutput } from './runStudioShared';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';

interface TwistCaseResult {
  id: string;
  label: string;
  passed: boolean;
  expected: string;
  actual: string;
}

type TwistCheck =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; cases: TwistCaseResult[] }
  | { kind: 'error'; message: string };

function expectedText(
  followUpCase: NonNullable<ProblemFollowUp['check']>['cases'][number],
): string {
  const comparator = followUpCase.comparator;
  if (comparator.kind === 'one-of')
    return `One of: ${comparator.options.map(displayOutput).join(' | ')}`;
  if (comparator.kind === 'unordered') return `${displayOutput(comparator.expected)} (any order)`;
  return displayOutput(comparator.expected);
}

function FollowUpCard({ followUp, lab }: { followUp: ProblemFollowUp; lab: HostedLab | null }) {
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [check, setCheck] = useState<TwistCheck>({ kind: 'idle' });
  const runHosted = useHostedLabRunner();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const cases = followUp.check?.cases ?? [];
  const local = lab ? runEngineFor(lab.lang) === 'worker' : false;

  const runCheck = async () => {
    if (!lab || cases.length === 0 || pending.current) return;
    const code = lab.readDraft();
    const built =
      cases.length === 1
        ? buildRunnableProgram(code, lab.lang, cases[0]!.input, lab.slug)
        : buildRunnableSuiteProgram(
            code,
            lab.lang,
            cases.map((twistCase) => twistCase.input),
            lab.slug,
          );
    if (!built.ok) {
      setCheck({ kind: 'error', message: built.error });
      return;
    }
    // Build first, so an unbuildable draft never opens a paywall for nothing.
    if (!lab.allowRun()) return;
    const controller = new AbortController();
    pending.current = controller;
    setCheck({ kind: 'running' });
    try {
      const run = await runHosted(lab, built.program, controller.signal);
      if (controller.signal.aborted) return;
      if (run.kind === 'denied') {
        setCheck({ kind: 'idle' });
        return;
      }
      if (run.kind === 'failed') {
        setCheck({ kind: 'error', message: run.message });
        return;
      }
      const { result } = run;
      const stdout = result.stdout ?? '';
      const outcomes =
        cases.length === 1
          ? [{ stdout, crashed: !result.ok }]
          : splitSuiteOutcomes(stdout, cases.length);
      if (!outcomes) {
        const diagnostic = runDiagnostic(result.stderr) ?? result.error;
        setCheck({
          kind: 'error',
          message: diagnostic
            ? `Your code did not finish: ${diagnostic}`
            : 'Your code did not finish every case. Run it on one case to see the error.',
        });
        return;
      }
      setCheck({
        kind: 'done',
        cases: cases.map((twistCase, index) => {
          const outcome = outcomes[index] ?? { stdout: '', crashed: true };
          const passed =
            !outcome.crashed &&
            runnerCaseOutputMatches(outcome.stdout, {
              id: twistCase.id,
              inputId: twistCase.id,
              comparator: twistCase.comparator,
            });
          return {
            id: twistCase.id,
            label: twistCase.label,
            passed,
            expected: expectedText(twistCase),
            actual: outcome.crashed ? 'Crashed' : outcome.stdout.trim() || 'No output',
          };
        }),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setCheck({
        kind: 'error',
        message: error instanceof Error ? error.message : 'The check could not reach the runner.',
      });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  };

  const passedCount = check.kind === 'done' ? check.cases.filter((row) => row.passed).length : 0;
  return (
    <li className="flex flex-col gap-1 rounded-md border border-line px-2 py-1.5">
      <p className="m-0 font-semibold text-ink2">{followUp.question}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          tabIndex={0}
          type="button"
          className={cn(CTRL_BTN, nodeText['2xs'])}
          aria-expanded={nudgeOpen}
          onClick={() => setNudgeOpen((open) => !open)}
        >
          Nudge
        </button>
        <button
          tabIndex={0}
          type="button"
          className={cn(CTRL_BTN, nodeText['2xs'])}
          aria-expanded={answerOpen}
          onClick={() => setAnswerOpen((open) => !open)}
        >
          {answerOpen ? 'Hide answer' : 'Show answer'}
        </button>
        {followUp.check && lab ? (
          <button
            tabIndex={0}
            type="button"
            className={cn(CTRL_BTN, nodeText['2xs'])}
            onClick={() => void runCheck()}
            disabled={check.kind === 'running'}
          >
            {check.kind === 'running' ? (
              <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden />
            ) : (
              <PlayIcon className="h-3 w-3" aria-hidden />
            )}
            Check my twist
          </button>
        ) : null}
      </div>
      {nudgeOpen ? <p className="m-0 text-ink3">{followUp.nudge}</p> : null}
      {answerOpen ? (
        <div className="flex flex-col gap-0.5 text-ink3">
          <p className="m-0">{followUp.answer.idea}</p>
          <ol className="m-0 list-decimal pl-5">
            {followUp.answer.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="m-0">
            <span className="font-mono">{followUp.answer.time}</span> time ·{' '}
            <span className="font-mono">{followUp.answer.space}</span> space
          </p>
        </div>
      ) : null}
      {followUp.check && lab ? (
        <p className="m-0 text-ink3">
          {followUp.check.contract} Edit your solution, then check it on {cases.length}{' '}
          {cases.length === 1 ? 'case' : 'cases'}
          {local ? ' in your browser.' : ' — uses one hosted run.'}
        </p>
      ) : null}
      {check.kind === 'running' ? (
        <p className="m-0 text-ink3" aria-live="polite">
          Checking your twist…
        </p>
      ) : null}
      {check.kind === 'error' ? (
        <p className="m-0 text-bad" role="alert">
          {check.message}
        </p>
      ) : null}
      {check.kind === 'done' ? (
        <div aria-live="polite">
          <p
            className={cn(
              'm-0 font-semibold',
              passedCount === check.cases.length ? 'text-ok' : 'text-ink2',
            )}
          >
            {passedCount === check.cases.length
              ? `Twist solved — ${passedCount} of ${check.cases.length} cases pass.`
              : `${passedCount} of ${check.cases.length} twist cases pass.`}
          </p>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {check.cases.map((row) => (
              <li key={row.id} className="flex items-start gap-1.5">
                {row.passed ? (
                  <CheckIcon className="mt-0.5 h-3 w-3 shrink-0 text-ok" aria-label="Passed" />
                ) : (
                  <XIcon className="mt-0.5 h-3 w-3 shrink-0 text-bad" aria-label="Failed" />
                )}
                <span className="min-w-0">
                  {row.label}
                  {row.passed ? null : (
                    <span className="block font-mono text-ink3">
                      expected {row.expected} · got {row.actual}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

function problemFollowUpsQuery(itemId: string): AccountQuery<readonly ProblemFollowUp[]> {
  return accountQuery(
    ['learning', 'problem-follow-ups', itemId],
    () => loadProblemFollowUps(itemId),
    {
      staleTime: Infinity,
    },
  );
}

/**
 * The twists for a problem, loaded on demand once the learner has solved it
 * (here or before) — the content chunk never rides an unsolved visit.
 */
export function useProblemFollowUps(itemId: string, accepted: boolean): readonly ProblemFollowUp[] {
  const solvedBefore = useProblemStat(itemId).runPassed === true;
  const visible = accepted || solvedBefore;
  const { data } = useAccountQuery(visible ? problemFollowUpsQuery(itemId) : null);
  return (visible && data) || NO_FOLLOW_UPS;
}

const NO_FOLLOW_UPS: readonly ProblemFollowUp[] = [];

/**
 * "What would the interviewer ask next?" — the twists that follow a solved
 * problem. Questions, nudges and answers are public (authored Learn is free);
 * checking an edited solution against a twist runs through the hosted meter
 * like any other run, so it stays usable while the learner edits toward one.
 */
export function FollowUpList({
  itemId,
  followUps,
}: {
  itemId: string;
  followUps: readonly ProblemFollowUp[];
}) {
  const lab = useHostedLab();
  return (
    <ol
      className="m-0 flex list-none flex-col gap-1.5 p-0"
      aria-label="Interviewer follow-ups"
      data-testid="interview-follow-ups"
    >
      {followUps.map((followUp) => (
        <FollowUpCard key={`${itemId}:${followUp.id}`} followUp={followUp} lab={lab} />
      ))}
    </ol>
  );
}
