import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useState, type ReactNode } from 'react';
import { Code2Icon, EyeIcon, ImageIcon } from 'lucide-react';
import type { PatternQuestQuestion } from '@/content/patternQuests/types';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { cn } from '@/lib/utils/cn';
import { PatternChoiceDiagram } from './PatternChoiceDiagram';
import { patternChoiceSnippet } from './patternChoiceCode';
import { patternChoiceRationale } from './patternChoiceReview';

/** The first choice in `list`, or the one at `choiceIndex`; a review row once judged. */
export function choiceButton(list: HTMLElement | null, choiceIndex?: number): HTMLElement | null {
  return (
    list?.querySelector<HTMLElement>(
      choiceIndex === undefined ? '[data-quest-choice]' : `[data-quest-choice="${choiceIndex}"]`,
    ) ?? null
  );
}

/**
 * Where the learner's committed pick for the current question stands. The quest
 * payload carries no answer key, so nothing is right or wrong until the server
 * has judged the pick — `failed` is a check that did not come back, never a miss.
 */
export type AnswerState =
  | { status: 'checking'; choiceIndex: number }
  | { status: 'failed'; choiceIndex: number }
  /** The server no longer publishes the version this run was drawn from. */
  | { status: 'changed'; choiceIndex: number }
  | {
      status: 'judged';
      choiceIndex: number;
      correct: boolean;
      correctChoiceId: string;
      explain: string;
    };

export function reviewTitle(correct: boolean, isPick: boolean): string {
  if (correct) return 'Correct solution';
  if (isPick) return 'Your choice — why it fails';
  return 'Alternative — why it fails';
}

export function QuestToggle({
  checked,
  disabled = false,
  icon,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  icon: ReactNode;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 text-left transition-colors',
        checked ? 'border-accent/35 bg-accentbg/50 text-ink' : 'border-edge bg-panel text-ink3',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-accent">{icon}</span>
        <span className="truncate text-[length:var(--fs-2xs)] font-semibold">{label}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'justify-end bg-accent' : 'justify-start bg-edge',
        )}
      >
        {/* The knob has to read against the track it sits on: `--accent-contrast`
            is ink for an accent fill, and on the `bg-edge` off-track it is
            near-black on a dark border in most alternate dark themes. */}
        <span
          className={cn(
            'h-3 w-3 rounded-full shadow-sm',
            checked ? 'bg-[var(--accent-contrast)]' : 'bg-ink2',
          )}
        />
      </span>
    </button>
  );
}

export function PatternChoiceReviewBody({
  choice,
  question,
  showDiagram,
  topicId,
}: {
  choice: PatternQuestQuestion['choices'][number];
  question: PatternQuestQuestion;
  showDiagram: boolean;
  topicId: string;
}) {
  const [view, setView] = useState<'why' | 'code'>('why');
  const snippet = patternChoiceSnippet(topicId, question, choice);

  return (
    <div className="border-t border-edge/60 px-2.5 pb-2.5 pt-2">
      <div
        className="mb-2 inline-flex rounded-full border border-edge bg-panel/80 p-0.5 shadow-theme-sm"
        role="tablist"
        aria-label={`${choice.label} review view`}
        onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
      >
        <button
          tabIndex={view === 'why' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={view === 'why'}
          onClick={() => setView('why')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-bold transition-colors',
            view === 'why' ? 'bg-accentbg text-accent shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          {showDiagram ? <ImageIcon className="h-3 w-3" /> : <EyeIcon className="h-3 w-3" />}
          {showDiagram ? 'Visual + why' : 'Explanation'}
        </button>
        <button
          tabIndex={view === 'code' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={view === 'code'}
          onClick={() => setView('code')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-bold transition-colors',
            view === 'code' ? 'bg-accentbg text-accent shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          <Code2Icon className="h-3 w-3" />
          Code
        </button>
      </div>

      <div role="tabpanel" aria-label={`${choice.label} ${view} panel`}>
        {view === 'code' ? (
          <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-inner">
            <div className="flex items-center justify-between border-b border-edge/70 px-3 py-1.5">
              <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-ink3">
                Approach sketch
              </span>
              <span className="rounded-full bg-accentbg px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] font-semibold text-accent">
                {snippet.languageLabel}
              </span>
            </div>
            <HighlightedCode
              code={snippet.code}
              lang={snippet.language}
              gutter
              className="pattern-choice-code max-h-72 overflow-auto rounded-none border-0 p-3 [--node-fs:11px]"
            />
          </div>
        ) : (
          <>
            {showDiagram ? <PatternChoiceDiagram question={question} choice={choice} /> : null}
            <p className="px-1 pb-1 pt-2 text-[length:var(--fs-sm)] leading-snug text-ink2">
              {patternChoiceRationale(question, choice)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
