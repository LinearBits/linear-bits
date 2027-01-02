import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { GaugeIcon, MessageSquareQuoteIcon, SparklesIcon, TelescopeIcon } from 'lucide-react';
import type { Item } from '@/content';
import { perfLabSupports } from '@/lib/run/perfLab';
import {
  SolutionReviewSection,
  type SolutionReviewSectionProps,
} from '@/surfaces/learning/learn/review';
import { RelatedTwistsStrip } from '@/surfaces/learning/learn/similar/RelatedTwistsStrip';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { AiSolutionReview } from './AiSolutionReview';
import { useHostedLab } from './hostedLab';
import { FollowUpList, useProblemFollowUps } from './InterviewFollowUps';
import { PerformanceLab } from './PerformanceLab';
import { RunStudioSheet } from './RunStudioSheet';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';
import { useRelatedQuestion } from '@/hooks/techPrep/useInterviewQuestions';
import { QuestionPractice } from '@/hooks/techPrep/QuestionPractice';
import { useQuestionHandoff } from '@/hooks/techPrep/useQuestionHandoff';

type ToolId = 'follow-ups' | 'performance' | 'review';

interface Tool {
  id: ToolId;
  label: string;
  icon: ReactNode;
  badge?: string;
  content: ReactNode;
}

interface Solve {
  itemId: string;
  language: string;
  source: string;
  exampleInput: unknown;
}

/**
 * The solve the post-solve tools work from. Latched on a RISING edge — a suite
 * that just passed, or a Submit that just verified — within one problem and
 * language, so:
 *  - an edit toward a twist (which retires the suite) keeps the tools;
 *  - a language or problem switch, which leaves the old suite in place for one
 *    commit, can never file the old code under the new language.
 */
function useLatchedSolve({
  itemId,
  language,
  accepted,
  suiteSource,
  verified,
  readDraft,
  exampleInput,
}: {
  itemId: string;
  language: string;
  accepted: boolean;
  suiteSource: string | null | undefined;
  verified: boolean;
  readDraft: () => string;
  exampleInput: unknown;
}): Solve | null {
  const [solve, setSolve] = useState<Solve | null>(null);
  const readDraftRef = useRef(readDraft);
  readDraftRef.current = readDraft;
  // Nothing was solved before mount, so a suite already passing on mount counts.
  const previous = useRef<{
    itemId: string;
    language: string;
    accepted: boolean;
    verified: boolean;
    suiteSource: string | null | undefined;
  }>({ itemId, language, accepted: false, verified: false, suiteSource: null });

  useEffect(() => {
    const before = previous.current;
    previous.current = { itemId, language, accepted, verified, suiteSource };
    if (before.itemId !== itemId || before.language !== language) return;
    let source: string | null = null;
    if (
      accepted &&
      suiteSource?.trim() &&
      (!before.accepted || suiteSource !== before.suiteSource)
    ) {
      source = suiteSource;
    } else if (verified && !before.verified) {
      const draft = readDraftRef.current();
      if (draft.trim()) source = draft;
    }
    if (source !== null) setSolve({ itemId, language, source, exampleInput });
  }, [accepted, exampleInput, itemId, language, suiteSource, verified]);

  return solve?.itemId === itemId && solve.language === language ? solve : null;
}

interface PostSolveApi {
  tools: readonly Pick<Tool, 'id' | 'label' | 'icon' | 'badge'>[];
  suggestion: string | undefined;
  hasInterviewQuestion: boolean;
  show: (id: ToolId) => void;
}

const PostSolveContext = createContext<PostSolveApi | null>(null);

/**
 * Everything worth doing after a solve — interviewer follow-ups, the
 * performance lab, and the review (free checklist + the Pro interviewer
 * review) — in one side sheet. It lives at the Run Studio body, which stays
 * mounted while the console switches tabs, collapses or enters focus mode, so
 * a run already paid for is never thrown away with the Result pane.
 * `PostSolveBar` opens it from the results.
 */
export function PostSolveProvider({
  item,
  language,
  accepted,
  verified,
  freshSolve = false,
  assessmentLive = false,
  suiteSource,
  readDraft,
  exampleInput,
  referenceTime,
  solutionReview,
  children,
}: {
  item: Item;
  language: string;
  /** The current suite passed checks that verify answers (the checklist reads it). */
  accepted: boolean;
  /** A trusted Submit verified the current draft. */
  verified: boolean;
  freshSolve?: boolean;
  assessmentLive?: boolean;
  /** The exact source the current suite graded. */
  suiteSource: string | null | undefined;
  readDraft: () => string;
  /** A visible example to scale from; its shape decides what grows. */
  exampleInput: unknown;
  referenceTime?: string | undefined;
  solutionReview: SolutionReviewSectionProps;
  children: ReactNode;
}) {
  const lab = useHostedLab();
  const aiAvailable = useAiCoachAvailable();
  const solve = useLatchedSolve({
    itemId: item.id,
    language,
    accepted,
    suiteSource,
    verified,
    readDraft,
    exampleInput,
  });
  const followUps = useProblemFollowUps(item.id, solve !== null);
  const question = useRelatedQuestion(assessmentLive ? '' : item.id);
  const { returning, openBank } = useQuestionHandoff(item.id, question);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ToolId>('follow-ups');
  useEffect(() => {
    if (returning) {
      setActive('follow-ups');
      setOpen(true);
    }
  }, [returning]);
  const baseId = useId();
  const solvedSource = solve?.source ?? null;
  const solvedExample = solve?.exampleInput;

  const tools = useMemo<Tool[]>(() => {
    const list: Tool[] = [];
    if (question || followUps.length > 0) {
      list.push({
        id: 'follow-ups',
        label: question ? 'Interview Questions' : 'Interviewer follow-ups',
        icon: <MessageSquareQuoteIcon className="h-3 w-3" aria-hidden />,
        badge: String(followUps.length + Number(Boolean(question))),
        content: (
          <>
            {question && (
              <QuestionPractice
                key={question.id}
                skillId={question.skill.id}
                question={question}
                onOpenBank={openBank}
              />
            )}
            {followUps.length > 0 && (
              <>
                <p className="m-0 mb-2 text-ink3">
                  What would the interviewer ask next? Think first, then open a nudge or the answer.
                </p>
                <FollowUpList itemId={item.id} followUps={followUps} />
              </>
            )}
          </>
        ),
      });
    }
    if (
      solvedSource &&
      lab &&
      perfLabSupports(lab.lang) &&
      solvedExample !== undefined &&
      solvedExample !== null
    ) {
      list.push({
        id: 'performance',
        label: 'Measure growth',
        icon: <GaugeIcon className="h-3 w-3" aria-hidden />,
        content: (
          <PerformanceLab
            code={solvedSource}
            exampleInput={solvedExample}
            referenceTime={referenceTime}
          />
        ),
      });
    }
    if (solvedSource && (accepted || aiAvailable)) {
      list.push({
        id: 'review',
        label: 'Review my solution',
        icon: <SparklesIcon className="h-3 w-3" aria-hidden />,
        content: (
          <div className="flex flex-col gap-2">
            {accepted ? <SolutionReviewSection {...solutionReview} /> : null}
            <AiSolutionReview item={item} code={solvedSource} language={language} />
            {accepted ? <RelatedTwistsStrip item={item} /> : null}
          </div>
        ),
      });
    }
    return list;
  }, [
    accepted,
    aiAvailable,
    followUps,
    item,
    lab,
    language,
    openBank,
    question,
    referenceTime,
    solutionReview,
    solvedExample,
    solvedSource,
  ]);

  const api = useMemo<PostSolveApi>(
    () => ({
      suggestion: freshSolve ? question?.question : undefined,
      hasInterviewQuestion: Boolean(question),
      tools: tools.map(({ id, label, icon, badge }) => ({
        id,
        label,
        icon,
        ...(badge ? { badge } : {}),
      })),
      show: (id) => {
        setActive(id);
        setOpen(true);
      },
    }),
    [tools, freshSolve, question],
  );

  const current = tools.find((tool) => tool.id === active) ?? tools[0];
  const tabId = (id: ToolId) => `${baseId}-tab-${id}`;
  const panelId = (id: ToolId) => `${baseId}-panel-${id}`;
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!current || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    event.preventDefault();
    const index = tools.findIndex((tool) => tool.id === current.id);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = tools[(index + step + tools.length) % tools.length]!;
    setActive(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };

  return (
    <PostSolveContext.Provider value={api}>
      {children}
      {current ? (
        <RunStudioSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Go further"
          icon={<TelescopeIcon className="h-4 w-4 text-ink3" aria-hidden />}
        >
          {tools.length > 1 ? (
            <div
              role="tablist"
              aria-label="Go further"
              className="mb-3 flex gap-1 border-b border-line"
            >
              {tools.map((tool) => {
                const selected = tool.id === current.id;
                return (
                  <button
                    key={tool.id}
                    id={tabId(tool.id)}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={panelId(tool.id)}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActive(tool.id)}
                    onKeyDown={onTabKey}
                    className={cn(
                      '-mb-px inline-flex items-center gap-1.5 border-b-2 px-2 py-1.5 text-xs font-semibold transition',
                      selected
                        ? 'border-accent text-ink'
                        : 'border-transparent text-ink3 hover:text-ink2',
                    )}
                  >
                    {tool.icon}
                    {tool.label}
                  </button>
                );
              })}
            </div>
          ) : null}
          {/* Every panel stays mounted: switching tabs never discards a paid result. */}
          {tools.map((tool) => (
            <div
              key={tool.id}
              id={panelId(tool.id)}
              role={tools.length > 1 ? 'tabpanel' : undefined}
              aria-labelledby={tools.length > 1 ? tabId(tool.id) : undefined}
              hidden={tool.id !== current.id}
            >
              {tool.content}
            </div>
          ))}
        </RunStudioSheet>
      ) : null}
    </PostSolveContext.Provider>
  );
}

export function InterviewQuestionsButton() {
  const api = useContext(PostSolveContext);
  if (!api?.hasInterviewQuestion) return null;
  return (
    <button
      tabIndex={0}
      type="button"
      aria-label="Interview Questions"
      title="Interview Questions"
      className={cn(CTRL_BTN, 'text-accent')}
      aria-haspopup="dialog"
      onClick={() => api.show('follow-ups')}
    >
      <MessageSquareQuoteIcon className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** The compact "Go further" row at the top of the results. */
export function PostSolveBar() {
  const api = useContext(PostSolveContext);
  if (!api || api.tools.length === 0) return null;
  return (
    <div
      className="tal-run__suite-perf mb-1 flex flex-wrap items-center gap-1.5"
      data-testid="post-solve-bar"
    >
      <span className="font-semibold text-ink2">Go further</span>
      {api.tools.map((tool) => (
        <button
          tabIndex={0}
          key={tool.id}
          type="button"
          className={cn(CTRL_BTN, nodeText['2xs'])}
          aria-haspopup="dialog"
          onClick={() => api.show(tool.id)}
        >
          {tool.icon}
          {tool.label}
          {tool.badge ? (
            <span className="rounded-full bg-panel2 px-1.5 text-[0.85em] text-ink3">
              {tool.badge}
            </span>
          ) : null}
        </button>
      ))}
      {api.suggestion && (
        <button
          tabIndex={0}
          type="button"
          className="w-full text-left text-xs text-ink2 hover:text-accent"
          aria-haspopup="dialog"
          onClick={() => api.show('follow-ups')}
        >
          {api.suggestion}
        </button>
      )}
    </div>
  );
}
