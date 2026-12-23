import { useMemo } from 'react';
import { ArrowRightIcon, CheckIcon, FlagIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { markCueAsked, setActiveCue, useStudioField } from './studioStore';
import { useStudioSessionActions, useStudioSessionData } from './StudioSessionProvider';
import { useFeatureEnabled } from './consoleConfig';
import { suggestNextQuestion } from './logic/nextQuestion';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { recordEvent } from './sessionTimeline';
import type { InterviewQuestion } from '@/platform/api/interviewApi';

/**
 * Resolve the cue back to its bank row.
 *
 * Id and exact text are unambiguous. The prefix rule is a fallback for cues whose
 * text was truncated on the way through the store, and it only counts when
 * exactly one question matches — matching the first of several questions that
 * share an opening ("Tell me about a time you…") marked the wrong one asked.
 */
function matchBankQuestion(
  questions: InterviewQuestion[],
  cue: { id: string; text: string },
): InterviewQuestion | null {
  const open = questions.filter((q) => !q.asked);
  const byId = open.find((q) => q.id === cue.id);
  if (byId) return byId;
  const byText = open.find((q) => q.text === cue.text);
  if (byText) return byText;
  const prefixed = open.filter(
    (q) => q.text.startsWith(cue.text.slice(0, 40)) || cue.text.startsWith(q.text.slice(0, 40)),
  );
  return prefixed.length === 1 ? prefixed[0]! : null;
}

/**
 * Active question cue on the transport bar. With no active cue, offers a
 * coverage-aware "Cue next" pick from the unasked bank so the host always
 * knows where to go next.
 */
export function QuestionCueChip() {
  const runtime = useAppRuntime();
  const activeCue = useStudioField('activeCue');
  const { questions } = useStudioSessionData();
  const { patch } = useStudioSessionActions();
  const suggestEnabled = useFeatureEnabled('nextQuestion');
  const suggested = useMemo(() => suggestNextQuestion(questions), [questions]);

  const cueNext = () => {
    const next = suggested;
    if (!next) return;
    setActiveCue({ id: next.id, text: next.text, at: Date.now(), asked: false }, runtime);
    recordEvent('question', `Cued: ${next.text.slice(0, 60)}`, undefined, runtime);
  };

  if (!activeCue) {
    if (!suggestEnabled || !suggested) return null;
    return (
      <Tooltip label="Cue the next unasked question (coverage-aware)">
        <button
          tabIndex={0}
          type="button"
          onClick={cueNext}
          aria-label="Cue the next unasked question (coverage-aware)"
          data-testid="studio-cue-next"
          className={cn(
            'flex h-7 items-center gap-1 rounded-full border border-dashed border-border bg-card px-2.5 font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary',
            chromeText.xs,
          )}
        >
          <ArrowRightIcon className="h-3 w-3" />
          Cue next
        </button>
      </Tooltip>
    );
  }

  const markAsked = () => {
    const match = matchBankQuestion(questions, activeCue);
    const updated = match
      ? questions.map((q) => (q.id === match.id ? { ...q, asked: true } : q))
      : questions;
    // Only persist when something actually changed (no wasted immediate save).
    if (match) patch({ questions: updated }, 0);

    // The cue is marked asked whichever way the nextQuestion flag is set. It used
    // to flip only on the non-suggest path, so with suggestions on the debrief
    // never saw the question the host had just asked.
    markCueAsked(runtime);

    // Auto-advance to the next coverage-aware cue, or clear once the bank is done.
    if (!suggestEnabled) return;
    const next = suggestNextQuestion(updated);
    if (next) {
      setActiveCue({ id: next.id, text: next.text, at: Date.now(), asked: false }, runtime);
      recordEvent('question', `Cued: ${next.text.slice(0, 60)}`, undefined, runtime);
      return;
    }
    setActiveCue(null, runtime);
  };

  return (
    <div
      // py-0.5/pr-0.5 offset the 24px targets below: with py-1 the pill grows to
      // 32px and stops aligning with the 28px transport pill beside it.
      className="question-cue flex max-w-[240px] items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 py-0.5 pl-2.5 pr-0.5"
      data-testid="studio-question-cue"
    >
      <FlagIcon className="h-3 w-3 shrink-0 text-primary" />
      <span className={cn('min-w-0 truncate font-medium text-ink', chromeText.xs)}>
        {activeCue.text}
      </span>
      {!activeCue.asked ? (
        <Tooltip label="Mark asked">
          <button
            tabIndex={0}
            type="button"
            aria-label="Mark asked"
            onClick={markAsked}
            className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-good/15 hover:text-good"
          >
            <CheckIcon className="h-3 w-3" />
          </button>
        </Tooltip>
      ) : suggestEnabled ? (
        <Tooltip label="Cue the next question">
          <button
            tabIndex={0}
            type="button"
            aria-label="Cue the next question"
            onClick={cueNext}
            className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-primary/15 hover:text-primary"
          >
            <ArrowRightIcon className="h-3 w-3" />
          </button>
        </Tooltip>
      ) : null}
      <Tooltip label="Dismiss cue">
        <button
          tabIndex={0}
          type="button"
          aria-label="Dismiss cue"
          onClick={() => setActiveCue(null, runtime)}
          className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-ink"
        >
          <XIcon className="h-3 w-3" />
        </button>
      </Tooltip>
    </div>
  );
}
