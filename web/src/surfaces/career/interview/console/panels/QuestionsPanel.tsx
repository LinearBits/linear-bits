import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LibraryIcon,
  LightbulbIcon,
  NotebookPenIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import type { InterviewQuestion, QuestionCategory } from '@/platform/api/interviewApi';
import { useSendToBoard } from '../../useSendToBoard';
import { StudioEmpty, StudioSection } from '@/shell/studioPrimitives';
import {
  useStudioSaveStatus,
  useStudioSession,
  useStudioSessionActions,
  useStudioSessionData,
} from '../StudioSessionProvider';
import { SaveStatusChip, hostPanel } from '../hostPanel';
import { QUESTION_CATEGORIES, newId } from '../interviewDomain';
import { useConsoleConfig, useFeatureEnabled } from '../consoleConfig';
import { getAnalysisProvider } from '../analysis/analysisProvider';
import { searchLibrary, type Difficulty } from '../logic/questionLibrary';
import { notesByQuestionId, parseNotes, type NoteEntry } from '../logic/noteEntries';
import { formatBeat } from '../../clockFormat';
import { ImageSelect } from '../ImageSelect';
import { ALL_CATEGORIES_OPTION, categoryOptions } from '../studioPictures';

const CATEGORY_OPTIONS = categoryOptions(QUESTION_CATEGORIES);
const LIBRARY_FILTER_OPTIONS = [ALL_CATEGORIES_OPTION, ...CATEGORY_OPTIONS];

const DIFFICULTY_TONE: Record<Difficulty, string> = {
  easy: 'text-good',
  medium: 'text-warn',
  hard: 'text-bad',
};

function LibrarySection({ onAdd }: { onAdd: (text: string, category: QuestionCategory) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<QuestionCategory | 'all'>('all');
  const results = useMemo(() => searchLibrary({ query, category }).slice(0, 12), [query, category]);

  return (
    <StudioSection title="Question library">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search curated questions"
              placeholder="Search curated questions…"
              className={cn(
                'w-full border border-edge bg-secondary py-1 pl-6 pr-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            />
          </span>
          <ImageSelect
            label="Filter question library by category"
            value={category}
            options={LIBRARY_FILTER_OPTIONS}
            onChange={setCategory}
            size="sm"
            className="w-36 shrink-0"
          />
        </div>
        {results.length === 0 ? (
          <p className={cn('text-muted-foreground', chromeText.xs)}>No matching questions.</p>
        ) : (
          <ul className="flex max-h-52 flex-col gap-1 overflow-auto">
            {results.map((q) => (
              <li
                key={q.id}
                className={cn(
                  'flex items-start gap-1.5 border border-edge bg-muted px-2 py-1',
                  RADIUS_SHELL,
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-ink', chromeText.sm)}>{q.text}</span>
                  <span className={cn('mt-0.5 flex items-center gap-1.5', chromeText.xs)}>
                    <span className="capitalize text-muted-foreground">{q.category}</span>
                    <span className={DIFFICULTY_TONE[q.difficulty]}>{q.difficulty}</span>
                  </span>
                </span>
                <Tooltip label="Add to bank">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Add "${q.text}" to bank`}
                    onClick={() => onAdd(q.text, q.category)}
                    className={cn(
                      'grid h-6 w-6 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink',
                      RADIUS_CTRL,
                    )}
                  >
                    <PlusIcon className="h-3 w-3" />
                  </button>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </StudioSection>
  );
}

const TAG_TONE: Record<NoteEntry['tag'], string> = {
  note: 'text-muted-foreground',
  strength: 'text-good',
  concern: 'text-warn',
  flag: 'text-bad',
};

function QuestionNoteThread({ entries }: { entries: NoteEntry[] }) {
  return (
    <ul className="interview-question-card__notes mt-1 flex flex-col gap-1 border-l-2 border-border pl-2">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-col gap-0.5">
          <span className={cn('whitespace-pre-wrap break-words text-ink', chromeText.xs)}>
            {e.text}
          </span>
          <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
            {formatBeat(e.at)} · <span className={cn('capitalize', TAG_TONE[e.tag])}>{e.tag}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function FollowUps({ question, providerId }: { question: InterviewQuestion; providerId: string }) {
  const followUps = useMemo(
    () =>
      getAnalysisProvider(providerId).suggestFollowUps(
        { text: question.text, category: question.category },
        { insights: null },
      ),
    [question.text, question.category, providerId],
  );
  if (followUps.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-col gap-0.5 border-l-2 border-primary/30 pl-2">
      {followUps.map((f) => (
        <li
          key={f.id}
          className={cn('flex items-start gap-1 text-muted-foreground', chromeText.xs)}
        >
          <SparklesIcon className="mt-0.5 h-2.5 w-2.5 shrink-0 text-primary" />
          {f.text}
        </li>
      ))}
    </ul>
  );
}

/**
 * Notes change on every Notes keystroke; only the note-thread badges read them,
 * so the bank subscribes to them only while that feature is on.
 */
export function QuestionsBody() {
  const noteThreadsEnabled = useFeatureEnabled('noteThreads');
  return noteThreadsEnabled ? <QuestionsBodyWithNotes /> : <QuestionsBodyView notes={null} />;
}

function QuestionsBodyWithNotes() {
  const { notes } = useStudioSession();
  return <QuestionsBodyView notes={notes} />;
}

function QuestionsBodyView({ notes }: { notes: string | null }) {
  const { pushQuestion, canSend } = useSendToBoard();
  const { patch } = useStudioSessionActions();
  const { questions } = useStudioSessionData();
  const status = useStudioSaveStatus();
  const config = useConsoleConfig();
  const libraryEnabled = useFeatureEnabled('questionLibrary');
  const followUpsEnabled = useFeatureEnabled('followUps');
  const noteThreadsEnabled = notes != null;

  const notesByQuestion = useMemo(
    () =>
      notes != null ? notesByQuestionId(parseNotes(notes).entries) : new Map<string, NoteEntry[]>(),
    [notes],
  );

  const [text, setText] = useState('');
  const [category, setCategory] = useState<QuestionCategory>('general');
  const [sendError, setSendError] = useState<string | null>(null);
  const [openFollowUps, setOpenFollowUps] = useState<string | null>(null);
  const [openThread, setOpenThread] = useState<string | null>(null);
  const sendErrorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (sendErrorTimer.current) clearTimeout(sendErrorTimer.current);
    },
    [],
  );

  const save = (next: InterviewQuestion[], debounceMs = 800) => {
    patch({ questions: next }, debounceMs);
  };

  const addQuestion = (t: string, c: QuestionCategory) => {
    const trimmed = t.trim();
    if (!trimmed) return;
    if (questions.some((q) => q.text === trimmed)) return;
    save([...questions, { id: newId(), text: trimmed, category: c, asked: false }], 0);
  };

  const add = () => {
    addQuestion(text, category);
    setText('');
  };

  const send = (q: InterviewQuestion) => {
    const sent = pushQuestion(q.text, q.category);
    if (!sent.added) {
      // Why nothing landed: not the interviewer, no board open, or a read-only board.
      setSendError(sent.message);
      if (sendErrorTimer.current) clearTimeout(sendErrorTimer.current);
      sendErrorTimer.current = setTimeout(() => setSendError(null), 4000);
      return;
    }
    setSendError(null);
    save(
      questions.map((it) => (it.id === q.id ? { ...it, asked: true } : it)),
      0,
    );
  };

  return (
    <div className="interview-questions flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="New question"
        placeholder="Add a question to your bank…"
        rows={2}
        className={cn(
          'resize-none border border-edge bg-secondary px-2 py-1.5 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
          'interview-questions__textarea',
          RADIUS_CTRL,
          chromeText.sm,
        )}
      />
      <div className="interview-questions__composer flex items-center gap-1.5">
        <ImageSelect
          label="Category for new question"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
          size="sm"
          className="min-w-0 flex-1"
        />
        <button
          tabIndex={0}
          type="button"
          onClick={add}
          disabled={!text.trim()}
          className={cn(
            'inline-flex items-center gap-1 bg-primary px-2.5 py-1 font-medium text-primary-foreground disabled:opacity-40',
            'interview-questions__add',
            RADIUS_CTRL,
            chromeText.sm,
          )}
        >
          <PlusIcon className="h-3 w-3" /> Add
        </button>
      </div>
      {sendError ? (
        <p role="alert" className={cn('interview-questions__error text-bad', chromeText.xs)}>
          {sendError}
        </p>
      ) : null}
      <SaveStatusChip status={status} />

      {libraryEnabled ? <LibrarySection onAdd={addQuestion} /> : null}

      {questions.length === 0 ? (
        <StudioEmpty
          title="No questions yet"
          description="Prepare questions here — from the library, résumé analysis, or by hand — then send them to the board one at a time. The candidate only sees what you send."
          icon={LibraryIcon}
        />
      ) : (
        <ul className="interview-questions__list flex flex-col gap-1">
          {questions.map((q) => (
            <li
              key={q.id}
              className={cn(
                'flex flex-col gap-1 border px-2 py-1.5',
                'interview-question-card',
                RADIUS_SHELL,
                q.asked ? 'border-good/40 bg-goodbg/40' : 'border-edge bg-muted',
              )}
            >
              <div className="interview-question-card__head flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      'rounded border border-edge px-1 py-0.5 capitalize text-muted-foreground',
                      'interview-question-card__category',
                      chromeText.xs,
                    )}
                  >
                    {q.category}
                  </span>
                  {noteThreadsEnabled && (notesByQuestion.get(q.id)?.length ?? 0) > 0 ? (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setOpenThread((id) => (id === q.id ? null : q.id))}
                      aria-expanded={openThread === q.id}
                      aria-label={`${notesByQuestion.get(q.id)?.length} linked ${
                        notesByQuestion.get(q.id)?.length === 1 ? 'note' : 'notes'
                      }`}
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-1 py-0.5 font-medium',
                        'interview-question-card__notecount',
                        chromeText.xs,
                        openThread === q.id
                          ? 'border-primary bg-primary/10 text-ink'
                          : 'border-edge text-muted-foreground hover:text-ink',
                      )}
                    >
                      <NotebookPenIcon className="h-3 w-3" />
                      {notesByQuestion.get(q.id)?.length}
                    </button>
                  ) : null}
                </div>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => save(questions.filter((it) => it.id !== q.id))}
                  aria-label="Delete question"
                  className={cn(
                    'grid h-6 w-6 place-items-center text-muted-foreground hover:bg-badbg hover:text-bad',
                    'interview-question-card__delete',
                    RADIUS_CTRL,
                  )}
                >
                  <Trash2Icon className="h-3 w-3" />
                </button>
              </div>
              <p
                className={cn(
                  'interview-question-card__text whitespace-pre-wrap break-words text-ink',
                  chromeText.sm,
                )}
              >
                {q.text}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  tabIndex={!canSend ? -1 : 0}
                  type="button"
                  onClick={() => send(q)}
                  disabled={!canSend}
                  className={cn(
                    'inline-flex flex-1 items-center justify-center gap-1.5 border border-edge bg-secondary py-1 font-medium text-ink2 hover:text-ink disabled:opacity-40',
                    'interview-question-card__send',
                    RADIUS_CTRL,
                    chromeText.sm,
                  )}
                >
                  <SendIcon className="h-3 w-3" /> {q.asked ? 'Send again' : 'Send to board'}
                </button>
                {followUpsEnabled ? (
                  <Tooltip label="Follow-up ideas">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setOpenFollowUps((id) => (id === q.id ? null : q.id))}
                      aria-expanded={openFollowUps === q.id}
                      aria-label="Follow-up ideas"
                      className={cn(
                        'grid h-[26px] w-8 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink',
                        openFollowUps === q.id && 'border-primary/40 text-primary',
                        RADIUS_CTRL,
                      )}
                    >
                      <LightbulbIcon className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                ) : null}
              </div>
              {followUpsEnabled && openFollowUps === q.id ? (
                <FollowUps question={q} providerId={config.analysisProviderId} />
              ) : null}
              {noteThreadsEnabled && openThread === q.id ? (
                <QuestionNoteThread entries={notesByQuestion.get(q.id) ?? []} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const InterviewQuestionsPanelBody = hostPanel('Questions', QuestionsBody);
