import { useEffect, useRef, useState } from 'react';
import { ArchiveIcon, ArchiveRestoreIcon, PlusIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import {
  archiveQuestion,
  createQuestion,
  deleteQuestion,
  unarchiveQuestion,
  updateQuestion,
} from '@linearbits/shared/api/contentApi';
import { type ApiContentChoice, type ApiContentQuestion } from '@linearbits/shared/api/types';
import { applyMutationResult } from '@admin/lib/mutationResult';
import { useDraft } from '@admin/lib/useDraft';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  Field,
  UnsavedPill,
  btnCls,
  dangerCls,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useDiscardGuard } from './adminUi';
import { cn } from '@linearbits/shared/ui/cn';

type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';

const DIFFICULTIES: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];

const MIN_CHOICES = 2;

type QuestionForm = {
  prompt: string;
  difficulty: QuestionDifficulty;
  explain: string;
  choices: ApiContentChoice[];
};

const EMPTY_FORM: QuestionForm = { prompt: '', difficulty: 'Medium', explain: '', choices: [] };

interface QuizEditorProps {
  problemId: string;
  questions: ApiContentQuestion[];
  canDelete: boolean;
  onChanged: () => Promise<void>;
  /** Lets the content model's discard guard see this form. Returns an unregister. */
  registerDirty?: (probe: () => boolean) => () => void;
}

export function QuizEditor({
  problemId,
  questions,
  canDelete,
  onChanged,
  registerDirty,
}: QuizEditorProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<ApiContentQuestion | null>(null);
  const {
    draft: form,
    setDraft: setForm,
    dirty: formEdited,
    commit: commitForm,
  } = useDraft(EMPTY_FORM);
  const { prompt, difficulty, explain, choices } = form;
  const setField = <K extends keyof QuestionForm>(key: K, value: QuestionForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setChoices = (update: (current: ApiContentChoice[]) => ApiContentChoice[]) =>
    setForm((current) => ({ ...current, choices: update(current.choices) }));
  const [pendingDelete, setPendingDelete] = useState<ApiContentQuestion | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = editing !== null && formEdited;
  useUnsavedChangesWarning(dirty);
  const formRef = useRef(form);
  formRef.current = form;
  const editingIdRef = useRef(editing?.id);
  editingIdRef.current = editing?.id;

  // Selecting a different catalog row unmounts this panel outright, and the
  // content model's own guard only inspects its four drafts — so the form has to
  // announce itself or the half-written question goes with no prompt.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => registerDirty?.(() => dirtyRef.current), [registerDirty]);

  // The form lives outside the content model's draft snapshots, so it has to run
  // its own discard guard before anything replaces it.
  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty,
    title: 'Discard unsaved question changes?',
    description: 'The prompt, explanation, and choices you have typed are not saved.',
  });

  const loadForm = (question: ApiContentQuestion, next: QuestionForm) => {
    setEditing(question);
    commitForm(next);
    setError(null);
  };

  const startNew = () => {
    const id = `${problemId}::q${crypto.randomUUID().slice(0, 8)}`;
    guardDiscard(() =>
      loadForm(
        { id, prompt: '', explain: '', choices: [], sortOrder: questions.length },
        {
          prompt: '',
          difficulty: 'Medium',
          explain: '',
          choices: [
            { id: `${id}#0`, label: '', isCorrect: true, sortOrder: 0 },
            { id: `${id}#1`, label: '', isCorrect: false, sortOrder: 1 },
          ],
        },
      ),
    );
  };

  const startEdit = (q: ApiContentQuestion) => {
    guardDiscard(() =>
      loadForm(q, {
        prompt: q.prompt,
        difficulty:
          q.difficulty === 'Easy' || q.difficulty === 'Medium' || q.difficulty === 'Hard'
            ? q.difficulty
            : 'Medium',
        explain: q.explain ?? '',
        choices: (q.choices ?? []).map((c, i) => ({
          id: c.id || `${q.id}#${i}`,
          label: c.label,
          isCorrect: c.isCorrect ?? false,
          sortOrder: c.sortOrder ?? i,
        })),
      }),
    );
  };

  const save = async () => {
    if (!editing) return;
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Prompt required');
      return;
    }
    const labels = choices.map((c) => c.label.trim());
    if (labels.length < 2 || labels.some((label) => !label)) {
      setError('Every choice needs a label, and a question needs at least two');
      return;
    }
    if (new Set(labels.map((label) => label.toLowerCase())).size !== labels.length) {
      setError('Choice labels must be distinct');
      return;
    }
    if (!choices.some((c) => c.isCorrect)) {
      setError('Mark at least one correct choice');
      return;
    }
    setSaving(true);
    setError(null);
    const submitted = form;
    const body = {
      id: editing.id,
      problemId,
      prompt: trimmed,
      explain: explain.trim() || null,
      sortOrder: editing.sortOrder ?? questions.length,
      difficulty,
      choices: choices.map((c, i) => ({
        id: c.id || `${editing.id}#${i}`,
        label: c.label.trim(),
        isCorrect: c.isCorrect,
        sortOrder: i,
      })),
    };
    const exists = questions.some((q) => q.id === editing.id);
    // `finally`, not a reset per branch: a request or refetch that throws must
    // not leave every row control disabled for good.
    try {
      const res = exists ? await updateQuestion(editing.id, body) : await createQuestion(body);
      if (
        !applyMutationResult(res, toast, {
          successMessage: exists ? 'Question saved' : 'Question created',
        })
      ) {
        setError(res.ok ? null : res.error);
        return;
      }
      // The form stays editable during the write: text typed since the submit
      // is newer than what landed, so keep it open and dirty instead of closing.
      if (formRef.current === submitted) {
        setEditing(null);
      } else if (editingIdRef.current === body.id) {
        const latest = formRef.current;
        commitForm(submitted);
        setForm(latest);
      }
      // Stay busy until the refetch lands: `saving` is what disables the row
      // controls, and until then the list above still shows the old text.
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  /** Throws on failure so ConfirmDialog keeps the server's message on screen. */
  const remove = async (q: ApiContentQuestion) => {
    setSaving(true);
    setError(null);
    try {
      const res = await deleteQuestion(q.id);
      if (!res.ok) throw new Error(res.error);
      if (editing?.id === q.id) setEditing(null);
      toast('Question deleted', 'good');
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (q: ApiContentQuestion) => {
    setSaving(true);
    setError(null);
    try {
      const res = q.archived ? await unarchiveQuestion(q.id) : await archiveQuestion(q.id);
      if (
        !applyMutationResult(res, toast, {
          successMessage: q.archived ? 'Question restored' : 'Question archived',
        })
      ) {
        setError(res.ok ? null : res.error);
        return;
      }
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-ink">Quiz ({questions.length})</h4>
        <button
          tabIndex={saving ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={saving}
          onClick={startNew}
        >
          <PlusIcon className="h-3.5 w-3.5" /> Question
        </button>
      </div>

      {error ? (
        <p role="alert" className="mb-2 text-xs text-bad">
          {error}
        </p>
      ) : null}

      <ul className="space-y-1.5">
        {questions.map((q) => (
          <li
            key={q.id}
            className={cn(
              'flex items-start gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs',
              q.archived && 'opacity-50',
            )}
          >
            <div className="min-w-0 flex-1">
              <button
                tabIndex={0}
                type="button"
                className="w-full min-w-0 text-left"
                onClick={() => startEdit(q)}
              >
                <p className="font-medium text-ink">
                  {q.difficulty ? (
                    <span className="mr-1.5 text-ink3">{q.difficulty} · </span>
                  ) : null}
                  {q.prompt}
                </p>
                <p className="mt-0.5 text-ink3">
                  {(q.choices ?? [])
                    .map((c) => (c.isCorrect ? `✓ ${c.label}` : c.label))
                    .join(' · ')}
                </p>
              </button>
            </div>
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={() => void toggleArchive(q)}
              aria-label={q.archived ? 'Unarchive question' : 'Archive question'}
              title={q.archived ? 'Unarchive' : 'Archive'}
            >
              {q.archived ? (
                <ArchiveRestoreIcon className="h-3 w-3" />
              ) : (
                <ArchiveIcon className="h-3 w-3" />
              )}
            </button>
            {canDelete ? (
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={dangerCls}
                disabled={saving}
                onClick={() => setPendingDelete(q)}
                aria-label="Delete question"
                title="Delete permanently"
              >
                <Trash2Icon className="h-3 w-3" />
              </button>
            ) : null}
          </li>
        ))}
        {!questions.length ? <li className="text-xs text-ink3">No quiz questions yet.</li> : null}
      </ul>

      {editing ? (
        <div className="mt-3 space-y-2 border-t border-edge pt-3">
          <p className="text-xs font-semibold text-ink">
            {questions.some((q) => q.id === editing.id) ? 'Edit' : 'New'} · {editing.id}
            {dirty ? <UnsavedPill className="ms-2 align-middle" /> : null}
          </p>
          <Field label="Prompt">
            <textarea
              className={cn(inputCls, 'min-h-[70px]')}
              value={prompt}
              onChange={(e) => setField('prompt', e.target.value)}
            />
          </Field>
          <Field label="Difficulty">
            <select
              className={inputCls}
              value={difficulty}
              onChange={(e) => setField('difficulty', e.target.value as QuestionDifficulty)}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Explain">
            <textarea
              className={cn(inputCls, 'min-h-[50px]')}
              value={explain}
              onChange={(e) => setField('explain', e.target.value)}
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
                  setChoices((cs) => [
                    ...cs,
                    {
                      id: `${editing.id}#${crypto.randomUUID().slice(0, 8)}`,
                      label: '',
                      isCorrect: false,
                      sortOrder: cs.length,
                    },
                  ])
                }
              >
                <PlusIcon className="h-3 w-3" /> Choice
              </button>
            </div>
            {choices.map((c, i) => (
              <div key={c.id ?? i} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`correct-${editing.id}`}
                  checked={c.isCorrect}
                  onChange={() =>
                    setChoices((cs) => cs.map((x, j) => ({ ...x, isCorrect: j === i })))
                  }
                  aria-label={`Choice ${i + 1} is the correct answer`}
                />
                <input
                  className={cn(inputCls, 'flex-1')}
                  value={c.label}
                  onChange={(e) =>
                    setChoices((cs) =>
                      cs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                    )
                  }
                  placeholder={`Choice ${i + 1} (Headline — detail)`}
                  aria-label={`Choice ${i + 1}`}
                />
                <button
                  tabIndex={0}
                  type="button"
                  className={dangerCls}
                  onClick={() => setChoices((cs) => cs.filter((_, j) => j !== i))}
                  disabled={choices.length <= MIN_CHOICES}
                  aria-label={`Delete choice ${i + 1}`}
                  title={
                    choices.length <= MIN_CHOICES
                      ? `A question needs at least ${MIN_CHOICES} choices`
                      : 'Delete choice'
                  }
                >
                  <Trash2Icon className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              tabIndex={saving || !dirty ? -1 : 0}
              type="button"
              className={primaryBtnCls}
              disabled={saving || !dirty}
              onClick={() => void save()}
            >
              <SaveIcon className="h-3.5 w-3.5" /> Save question
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => guardDiscard(() => setEditing(null))}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {discardDialog}

      {pendingDelete ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDelete(null)}
          title="Permanently delete this question?"
          description={`${pendingDelete.prompt || pendingDelete.id} — this cannot be undone. Archive it instead to keep it recoverable.`}
          confirmLabel="Delete question"
          destructive
          onConfirm={() => remove(pendingDelete)}
        />
      ) : null}
    </div>
  );
}
