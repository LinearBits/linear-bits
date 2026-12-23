import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BookOpenIcon, ChevronLeftIcon } from 'lucide-react';
import type { SampleInput } from '@/core/types';
import type { Item } from '@/content/types';
import type { ProblemBrief } from '@/content/problemBriefs';
import { problemIconFor } from '@/content/problemIcon';
import { presentBriefEquation } from '@/content/problemBriefStructure';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useCanvasActions, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  accountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import {
  mockAssessmentAudienceForAuth,
  useMockAssessment,
} from '@/store/interview/mockAssessmentStore';
import { studioChrome } from '@/shell/studioChrome';
import { useStudioSpineStageStep } from '@/surfaces/learning/learn/studio/useStudioSpineStageStep';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { ProblemBoundChip } from '../ProblemBoundPopover';
import { patternRefsForItem, ProblemLearningMeta } from '../ProblemLearningMeta';
import { useSelectedAlternativeVariant } from '../useSelectedAlternativeVariant';

void ensureTypeAlongCssLoaded();

const EXAMPLE_LIMIT = 3;

interface BriefPack {
  briefFor: (problem: Item, inputs: readonly SampleInput[]) => ProblemBrief;
  gistFor: (problem: Item) => string;
}

/**
 * The brief and gist builders, two lazy chunks. A failed chunk leaves the
 * fallback brief in place; the column still renders the problem title.
 */
const briefPackQuery: AccountQuery<BriefPack> = accountQuery(
  ['learning', 'run-brief-pack'],
  async () => {
    const [briefs, gists] = await Promise.all([
      import('@/content/problemBriefs'),
      import('@/content/gists'),
    ]);
    return { briefFor: briefs.briefFor, gistFor: gists.gistFor };
  },
  { staleTime: Infinity },
);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/** Imperative / given-that leads — a problem ask, not a method recap. */
const ASK_LEAD =
  /^(find|return|given|compute|determine|check|count|build|design|write|implement|merge|remove|reverse|search|pick|select|output)\b/i;

/** Prefer an authored ask over a pattern recap so the column answers "what is this?" */
export function runProblemAsk(parts: {
  gist?: string | null | undefined;
  description?: string | null | undefined;
  statement?: string | null | undefined;
  objective?: string | null | undefined;
  fallback?: string | null | undefined;
}): string {
  const ordered = [parts.gist, parts.description, parts.statement, parts.objective, parts.fallback]
    .map((value) => value?.trim() ?? '')
    .filter(Boolean);
  return ordered.find((value) => ASK_LEAD.test(value)) ?? ordered[0] ?? '';
}

function formatBriefValue(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * First-column problem brief beside the editor. Identity, the ask, bounds, and
 * a couple of examples — enough to stay oriented while coding. The full Brief
 * stays on Understand. Hidden while a timed mock assessment is live.
 */
export function RunProblemInfo({
  className,
  open: openProp,
  onOpenChange,
  actions,
}: {
  className?: string;
  /** Controlled by the workspace, which lays the other panes out around it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Problem-level controls (tags, save) at the end of the header. */
  actions?: ReactNode;
}) {
  const alternativeSelected = !!useSelectedAlternativeVariant();
  const { canMark: canSavePersonalization } = usePersonalizationAccess();
  const audience = mockAssessmentAudienceForAuth(useAuthOptional(), canSavePersonalization);
  const { session } = useMockAssessment(audience);
  const assessmentLive = Boolean(session && session.submittedAt === null);
  const { item, plugin, selectedPatternLessonId = null } = useCanvasStatic();
  const { openPatternLesson } = useCanvasActions();
  const { onOpenStatement } = useStudioSpineStageStep();
  const { data: briefPack } = useAccountQuery(briefPackQuery);
  // briefFor reads only public-brief shards already in memory; re-derive once this item's land.
  const briefShardsLoaded = usePublicProblemBriefReady(item);
  const brief = useMemo<ProblemBrief>(() => {
    void briefShardsLoaded;
    return (
      briefPack?.briefFor(item, plugin.inputs) ?? {
        statements: [item.gist?.trim() || `Solve ${item.title}.`],
        points: [],
        cases: [],
        runnerCases: [],
      }
    );
  }, [briefPack, briefShardsLoaded, item, plugin.inputs]);
  const learningPatterns = useMemo(
    () => patternRefsForItem(item, brief.pattern),
    [item, brief.pattern],
  );
  const TitleIcon = useMemo(() => problemIconFor(item, brief.pattern), [item, brief.pattern]);
  const ask = useMemo(
    () =>
      runProblemAsk({
        gist: item.gist,
        description: brief.points?.find((point) => point.kind === 'description')?.text,
        statement: brief.statements?.[0],
        objective: item.learningObjectives?.[0],
        fallback: briefPack?.gistFor(item) ?? item.gist ?? item.summary,
      }),
    [brief.points, brief.statements, briefPack, item],
  );
  const equation = brief.equation ? presentBriefEquation(brief.equation) : '';
  const constraints = brief.constraints ?? [];
  const examples = useMemo(
    () => brief.cases.filter((entry) => entry.input != null).slice(0, EXAMPLE_LIMIT),
    [brief.cases],
  );
  const openPatternFromMeta = openPatternLesson
    ? (patternId: string) => {
        const next = normalizePatternLessonId(patternId);
        const active = normalizePatternLessonId(selectedPatternLessonId ?? '');
        openPatternLesson(next && next === active ? null : next);
      }
    : null;
  const hasLearningMeta =
    !!item.difficulty ||
    !!plugin.meta?.timeComplexity ||
    !!plugin.meta?.spaceComplexity ||
    learningPatterns.length > 0 ||
    alternativeSelected;
  const [openState, setOpenState] = useState(() =>
    readStorageJson<boolean>(STORAGE_KEYS.RUN_PROBLEM_COLUMN, true, isBoolean),
  );
  const open = openProp ?? openState;
  const setOpenPersisted = useCallback(
    (next: boolean) => {
      if (onOpenChange) {
        onOpenChange(next);
        return;
      }
      setOpenState(next);
      writeStorageJson(STORAGE_KEYS.RUN_PROBLEM_COLUMN, next);
    },
    [onOpenChange],
  );

  if (assessmentLive) return null;

  const titleHeading = onOpenStatement ? (
    <h2 className="tal-run__problem-info-title min-w-0 font-semibold text-ink">
      <Tooltip label="Problem statement" side="bottom">
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenStatement}
          className="tal-run__problem-info-title-btn"
          aria-label={`Open problem statement: ${item.title}`}
        >
          <span>{item.title}</span>
          <BookOpenIcon
            className="tal-run__problem-info-statement-icon h-3.5 w-3.5 shrink-0"
            strokeWidth={2}
            aria-hidden
          />
        </button>
      </Tooltip>
    </h2>
  ) : (
    <h2 className="tal-run__problem-info-title min-w-0 font-semibold text-ink">{item.title}</h2>
  );

  if (!open) {
    return (
      <aside
        className={cn('tal-run__problem-info tal-run__problem-info--rail nodrag', className)}
        aria-label="Problem"
        data-collapsed="true"
      >
        <Tooltip label={`Show problem: ${item.title}`} side="right">
          <button
            tabIndex={0}
            type="button"
            className="tal-run__problem-info-rail-btn"
            aria-label="Show problem column"
            aria-expanded={false}
            onClick={() => setOpenPersisted(true)}
          >
            <span className="tal-run__problem-info-mark" aria-hidden>
              <TitleIcon className="tal-run__problem-info-icon" strokeWidth={2} />
            </span>
            <span className="tal-run__problem-info-rail-title">{item.title}</span>
            <ChevronLeftIcon
              className="tal-run__problem-info-rail-chevron h-3.5 w-3.5"
              aria-hidden
            />
          </button>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside className={cn('tal-run__problem-info nodrag', className)} aria-label="Problem">
      {/* Identity is the header band, not a "Problem" kicker over a separate
          title row: the aside already carries that accessible name, and one row
          here lines up with the run bar across the workspace. */}
      <header className="tal-run__problem-info-head">
        <span className="tal-run__problem-info-mark" aria-hidden>
          <TitleIcon className="tal-run__problem-info-icon" strokeWidth={2} />
        </span>
        {titleHeading}
        {actions ? <div className="tal-run__problem-info-actions">{actions}</div> : null}
        <Tooltip label="Hide problem column" side="bottom">
          <button
            tabIndex={0}
            type="button"
            className="tal-run__problem-info-collapse"
            aria-label="Hide problem column"
            aria-expanded={true}
            onClick={() => setOpenPersisted(false)}
          >
            <ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden />
          </button>
        </Tooltip>
      </header>

      <div className="tal-run__problem-info-scroll ws-scroll">
        {hasLearningMeta ? (
          <ProblemLearningMeta
            itemId={item.id}
            patterns={learningPatterns}
            referenceApproach={{ insight: brief.statements[1], steps: brief.recipe }}
            difficulty={item.difficulty}
            time={plugin.meta?.timeComplexity}
            space={plugin.meta?.spaceComplexity}
            onPatternClick={openPatternFromMeta}
            activePatternId={selectedPatternLessonId}
            className="tal-run__problem-info-meta"
          />
        ) : null}

        {ask ? (
          <section
            className="tal-run__problem-info-section tal-run__problem-info-section--ask"
            aria-label="Ask"
          >
            <span className={cn('tal-run__problem-info-ask-kicker', studioChrome.metaLabel)}>
              Ask
            </span>
            <p className="tal-run__problem-info-ask">{ask}</p>
          </section>
        ) : null}

        {equation ? (
          <section
            className="tal-run__problem-info-section tal-run__problem-info-section--equation"
            aria-label="Equation"
          >
            <span className={cn(studioChrome.metaLabel)}>Equation</span>
            <p className="tal-run__problem-info-equation">{equation}</p>
          </section>
        ) : null}

        {constraints.length > 0 ? (
          <section
            className="tal-run__problem-info-section tal-run__problem-info-section--bounds"
            aria-label="Constraints"
          >
            <span className={cn(studioChrome.metaLabel)}>Constraints</span>
            <ul className="tal-run__problem-info-bounds">
              {constraints.map((constraint) => (
                <ProblemBoundChip
                  key={constraint}
                  constraint={constraint}
                  allConstraints={constraints}
                >
                  {constraint}
                </ProblemBoundChip>
              ))}
            </ul>
          </section>
        ) : null}

        {examples.length > 0 ? (
          <section
            className="tal-run__problem-info-section tal-run__problem-info-section--examples"
            aria-label="Examples"
          >
            <span className={cn(studioChrome.metaLabel)}>Examples</span>
            <ol className="tal-run__problem-info-examples">
              {examples.map((example, index) => {
                const input = formatBriefValue(example.input);
                const output = formatBriefValue(example.output);
                return (
                  <li key={`${example.label}-${index}`} className="tal-run__problem-info-example">
                    <span className="tal-run__problem-info-example-label">
                      {example.label || `Example ${index + 1}`}
                    </span>
                    <div className="tal-run__problem-info-example-io">
                      <div className="tal-run__problem-info-example-row">
                        <span>in</span>
                        <code>{input}</code>
                      </div>
                      {output ? (
                        <div className="tal-run__problem-info-example-row tal-run__problem-info-example-row--out">
                          <span>out</span>
                          <code>{output}</code>
                        </div>
                      ) : null}
                    </div>
                    {example.note ? (
                      <p className="tal-run__problem-info-example-note">
                        {alternativeSelected ? <strong>Reference walkthrough: </strong> : null}
                        {example.note}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </div>
    </aside>
  );
}
