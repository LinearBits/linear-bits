import { useState } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { ConfirmDialog } from '@admin/shell/overlays';
import { Field, btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { validateCheckpointBody } from './contentSelection';

const MIN_CHOICES = 2;

type CheckpointChoice = { label?: string; isCorrect?: boolean; [key: string]: unknown };
type CheckpointQuestion = {
  id?: string;
  prompt?: string;
  explain?: string;
  choices?: CheckpointChoice[];
  [key: string]: unknown;
};

/**
 * Splits the stored body into the questions this editor owns and whatever else
 * the record carries (passPct and friends), so a visual edit never drops a key
 * the editor does not render. Returns null when the text is not a JSON object —
 * the operator is sent to the JSON tab rather than losing the body to a rewrite.
 */
function parseBody(
  value: string,
): { rest: Record<string, unknown>; questions: CheckpointQuestion[] } | null {
  if (!value.trim()) return { rest: {}, questions: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const { questions, ...rest } = parsed as Record<string, unknown>;
  if (questions !== undefined && !Array.isArray(questions)) return null;
  if (
    Array.isArray(questions) &&
    questions.some(
      (question) =>
        !question ||
        typeof question !== 'object' ||
        Array.isArray(question) ||
        ('choices' in question &&
          question.choices !== undefined &&
          !Array.isArray(question.choices)),
    )
  ) {
    return null;
  }
  return {
    rest,
    questions: Array.isArray(questions) ? (questions as CheckpointQuestion[]) : [],
  };
}

function nextQuestionId(questions: CheckpointQuestion[]): string {
  const taken = new Set(questions.map((question) => question.id));
  for (let index = questions.length + 1; ; index += 1) {
    const candidate = `q${index}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function CheckpointEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (json: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const parsed = parseBody(value);
  if (!parsed) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-3 text-xs text-bad"
      >
        This body is not a valid checkpoint object. Switch to JSON to repair it.
      </p>
    );
  }

  const { rest, questions } = parsed;
  const write = (next: CheckpointQuestion[]) =>
    onChange(JSON.stringify({ ...rest, questions: next }, null, 2));
  const patchQuestion = (index: number, changes: Partial<CheckpointQuestion>) =>
    write(questions.map((question, i) => (i === index ? { ...question, ...changes } : question)));
  const validation = validateCheckpointBody({ ...rest, questions });

  return (
    <div className="space-y-3">
      {/* `text-bad`, not a warning tone: `saveItem` refuses the body on this. */}
      {validation ? (
        <p role="alert" className="text-xs text-bad">
          {validation}
        </p>
      ) : null}
      {questions.map((question, index) => {
        const choices = question.choices ?? [];
        return (
          <div
            key={question.id ?? index}
            className="space-y-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3"
          >
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-ink">
                Question {index + 1}
                <span className="ms-2 font-mono text-[10px] text-ink3">{question.id ?? '—'}</span>
              </p>
              <button
                tabIndex={0}
                type="button"
                className={cn(dangerCls, 'ms-auto')}
                aria-label={`Delete question ${index + 1}`}
                title="Delete question"
                onClick={() => setPendingDelete(index)}
              >
                <Trash2Icon className="h-3 w-3" />
              </button>
            </div>
            <Field label="Prompt">
              <textarea
                className={cn(inputCls, 'min-h-[60px]')}
                value={question.prompt ?? ''}
                onChange={(e) => patchQuestion(index, { prompt: e.target.value })}
              />
            </Field>
            <Field label="Explanation">
              <textarea
                className={cn(inputCls, 'min-h-[48px]')}
                value={question.explain ?? ''}
                onChange={(e) => patchQuestion(index, { explain: e.target.value })}
              />
            </Field>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
                  Choices
                </span>
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  onClick={() =>
                    patchQuestion(index, { choices: [...choices, { label: '', isCorrect: false }] })
                  }
                >
                  <PlusIcon className="h-3 w-3" /> Choice
                </button>
              </div>
              {choices.map((choice, choiceIndex) => (
                <div key={choiceIndex} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`checkpoint-correct-${question.id ?? index}`}
                    checked={choice.isCorrect === true}
                    aria-label={`Correct answer for question ${index + 1}`}
                    onChange={() =>
                      patchQuestion(index, {
                        choices: choices.map((entry, i) => ({
                          ...entry,
                          isCorrect: i === choiceIndex,
                        })),
                      })
                    }
                  />
                  <input
                    className={cn(inputCls, 'flex-1')}
                    value={choice.label ?? ''}
                    placeholder={`Choice ${choiceIndex + 1}`}
                    aria-label={`Choice ${choiceIndex + 1} for question ${index + 1}`}
                    onChange={(e) =>
                      patchQuestion(index, {
                        choices: choices.map((entry, i) =>
                          i === choiceIndex ? { ...entry, label: e.target.value } : entry,
                        ),
                      })
                    }
                  />
                  <button
                    tabIndex={0}
                    type="button"
                    className={dangerCls}
                    disabled={choices.length <= MIN_CHOICES}
                    aria-label={`Delete choice ${choiceIndex + 1} of question ${index + 1}`}
                    title={
                      choices.length <= MIN_CHOICES
                        ? `A question needs at least ${MIN_CHOICES} choices`
                        : 'Delete choice'
                    }
                    onClick={() =>
                      patchQuestion(index, {
                        choices: choices.filter((_, i) => i !== choiceIndex),
                      })
                    }
                  >
                    <Trash2Icon className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() =>
          write([
            ...questions,
            {
              id: nextQuestionId(questions),
              prompt: '',
              explain: '',
              choices: [
                { label: '', isCorrect: true },
                { label: '', isCorrect: false },
              ],
            },
          ])
        }
      >
        <PlusIcon className="h-3 w-3" /> Question
      </button>
      {pendingDelete !== null ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDelete(null)}
          title={`Delete question ${pendingDelete + 1}?`}
          description={
            questions[pendingDelete]?.prompt?.trim() ||
            'This question has no prompt yet. Its choices and explanation go with it.'
          }
          confirmLabel="Delete question"
          destructive
          onConfirm={() => write(questions.filter((_, i) => i !== pendingDelete))}
        />
      ) : null}
    </div>
  );
}
