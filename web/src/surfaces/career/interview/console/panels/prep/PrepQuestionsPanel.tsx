/**
 * Prep · Questions — the bank the room opens with. Auto-generated from focus
 * until detached; detached banks support add / delete / library import. The
 * JD-autofill suggestion tray and "place on board" live here too.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  HelpCircleIcon,
  LibraryIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { TextArea, TextInput } from '@linearbits/shared/ui/formControls';
import type { InterviewLaunchQuestion } from '@/lib/interview/interviewLaunch';
import type { QuestionCategory } from '@/platform/api/interviewApi';
import { newId, QUESTION_CATEGORIES } from '../../interviewDomain';
import { searchLibrary } from '../../logic/questionLibrary';
import { useFeatureEnabled } from '../../consoleConfig';
import {
  detachQuestions,
  getPrepConfig,
  isQuestionsDetached,
  resyncQuestions,
  setQuestionsOverride,
  usePrepConfig,
} from '@/store/interview/prepDraftStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { dismissSuggestedQuestion, useSuggestedQuestions } from '../../prepAutofill';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { DerivedBadge, PrepSection } from './prepUi';
import { ImageSelect } from '../../ImageSelect';
import { categoryOptions } from '../../studioPictures';
import { countLabel } from '@/lib/utils/plural';
import { TOOLKIT_ICONS } from '../../../toolkit/toolkitCatalog';
import { useSendToBoard } from '../../../useSendToBoard';

const CATEGORY_OPTIONS = categoryOptions(QUESTION_CATEGORIES);

const ICON_BTN =
  'grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground transition-colors hover:text-ink disabled:opacity-30';

/** Append to the bank, detaching the auto bank first if needed. */
function appendQuestion(text: string, category: QuestionCategory, runtime: AppRuntime) {
  const trimmed = text.trim();
  if (!trimmed) return;
  if (!isQuestionsDetached(runtime)) detachQuestions(runtime);
  const current = getPrepConfig(runtime).questions;
  if (current.some((question) => question.text === trimmed)) return;
  setQuestionsOverride(
    [...current, { id: newId('prepq'), text: trimmed, category, asked: false }],
    runtime,
  );
}

function SuggestedTray() {
  const runtime = useAppRuntime();
  const suggested = useSuggestedQuestions();
  if (suggested.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-theme border border-warn bg-warnbg p-1.5">
      <span className={cn('flex items-center gap-1 font-semibold text-warn', chromeText['2xs'])}>
        <SparklesIcon className="h-2.5 w-2.5" />
        Suggested from the job post
      </span>
      {suggested.map((item) => (
        <div key={item.id} className="flex items-start gap-1.5">
          <span className="min-w-0 flex-1">
            <span className={cn('block text-ink', chromeText.xs)}>{item.text}</span>
            <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
              {item.rationale}
            </span>
          </span>
          <Tooltip label="Add to bank">
            <button
              tabIndex={0}
              type="button"
              aria-label={`Add suggested question to bank`}
              onClick={() => {
                appendQuestion(item.text, item.category as QuestionCategory, runtime);
                dismissSuggestedQuestion(item.id, runtime);
              }}
              className={ICON_BTN}
            >
              <PlusIcon className="h-3 w-3" />
            </button>
          </Tooltip>
          <Tooltip label="Dismiss">
            <button
              tabIndex={0}
              type="button"
              aria-label="Dismiss suggestion"
              onClick={() => dismissSuggestedQuestion(item.id, runtime)}
              className={ICON_BTN}
            >
              <XIcon className="h-3 w-3" />
            </button>
          </Tooltip>
        </div>
      ))}
    </div>
  );
}

function LibrarySearch() {
  const runtime = useAppRuntime();
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => (query.trim() ? searchLibrary({ query, category: 'all' }).slice(0, 6) : []),
    [query],
  );
  return (
    <div className="flex flex-col gap-1">
      <span className="relative">
        <SearchIcon className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the question library…"
          className="h-7 pl-7"
        />
      </span>
      {results.map((question) => (
        <div
          key={question.id}
          className="flex items-start gap-1.5 rounded-theme border border-border bg-muted px-1.5 py-1"
        >
          <span className="min-w-0 flex-1">
            <span className={cn('block text-ink', chromeText.xs)}>{question.text}</span>
            <span className={cn('capitalize text-muted-foreground', chromeText['2xs'])}>
              {question.category} · {question.difficulty}
            </span>
          </span>
          <Tooltip label="Add to bank">
            <button
              tabIndex={0}
              type="button"
              aria-label={`Add "${question.text}" to bank`}
              onClick={() => appendQuestion(question.text, question.category, runtime)}
              className={ICON_BTN}
            >
              <PlusIcon className="h-3 w-3" />
            </button>
          </Tooltip>
        </div>
      ))}
    </div>
  );
}

export function QuestionsSection({ hideTitle = false }: { hideTitle?: boolean }) {
  const runtime = useAppRuntime();
  const config = usePrepConfig();
  const detached = isQuestionsDetached(runtime);
  const libraryEnabled = useFeatureEnabled('questionLibrary');
  const [text, setText] = useState('');
  const [category, setCategory] = useState<QuestionCategory>('general');
  const questions = config.questions;

  const removeQuestion = (id: string) => {
    if (!isQuestionsDetached(runtime)) detachQuestions(runtime);
    setQuestionsOverride(
      getPrepConfig(runtime).questions.filter((question) => question.id !== id),
      runtime,
    );
  };

  // Pre-session: the question becomes a question card on the board, through
  // the one "question to board" path (who may add, the cue, honest feedback).
  const { canSend, pushQuestion } = useSendToBoard();
  const [placed, setPlaced] = useState<string | null>(null);
  useEffect(() => {
    if (!placed) return;
    const timer = window.setTimeout(() => setPlaced(null), 2400);
    return () => window.clearTimeout(timer);
  }, [placed]);
  const place = (question: InterviewLaunchQuestion) =>
    setPlaced(pushQuestion(question.text, question.category).message);

  return (
    <PrepSection
      kind="prep-questions"
      icon={HelpCircleIcon}
      title="Questions"
      hideTitle={hideTitle}
      meta={
        questions.length >= 3 ? (
          `${questions.length} in the bank`
        ) : (
          <span className="font-medium text-warn">
            Only {countLabel(questions.length, 'question')} — aim for 3+
          </span>
        )
      }
      actions={
        <DerivedBadge
          detached={detached}
          onDetach={() => detachQuestions(runtime)}
          onResync={() => resyncQuestions(runtime)}
        />
      }
    >
      <SuggestedTray />

      {questions.length === 0 ? (
        <p className={cn('py-2 text-center text-muted-foreground', chromeText.xs)}>
          <LibraryIcon className="mx-auto mb-1 h-4 w-4" />
          The bank is empty — add questions below or re-sync to Auto.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {questions.map((question) => (
            <li
              key={question.id}
              className="flex items-start gap-1.5 rounded-theme border border-border bg-secondary px-1.5 py-1"
            >
              <span className="min-w-0 flex-1">
                <span className={cn('block text-ink', chromeText.xs)}>{question.text}</span>
                <span className={cn('capitalize text-muted-foreground', chromeText['2xs'])}>
                  {question.category}
                </span>
              </span>
              {canSend ? (
                <Tooltip label="Place on the shared board now">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Place "${question.text}" on the board`}
                    onClick={() => place(question)}
                    className={ICON_BTN}
                  >
                    <TOOLKIT_ICONS.results className="h-3 w-3" />
                  </button>
                </Tooltip>
              ) : null}
              <Tooltip label="Remove from bank">
                <button
                  tabIndex={0}
                  type="button"
                  aria-label={`Remove "${question.text}"`}
                  onClick={() => removeQuestion(question.id)}
                  className={cn(ICON_BTN, 'hover:bg-badbg hover:text-bad')}
                >
                  <Trash2Icon className="h-3 w-3" />
                </button>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}
      {placed ? (
        <p role="status" className={cn('text-muted-foreground', chromeText['2xs'])}>
          {placed}
        </p>
      ) : null}

      <div className="flex flex-col gap-1 border-t border-border pt-1.5">
        <StudioMetaLabel>Add your own</StudioMetaLabel>
        <TextArea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          placeholder="Add a question to the bank…"
          className="min-h-0"
        />
        <div className="flex items-center gap-1.5">
          <ImageSelect
            label="Question category"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={setCategory}
            size="sm"
            className="min-w-0 flex-1"
          />
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              appendQuestion(text, category, runtime);
              setText('');
            }}
            disabled={!text.trim()}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-theme bg-primary px-2 font-medium text-primary-foreground disabled:opacity-40',
              chromeText.xs,
            )}
          >
            <PlusIcon className="h-3 w-3" /> Add
          </button>
        </div>
      </div>

      {libraryEnabled ? <LibrarySearch /> : null}
    </PrepSection>
  );
}
