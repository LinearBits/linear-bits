import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Code2, FileText, Layers } from 'lucide-react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { recordEngagement } from '@/lib/analytics/engagement';
import { inputFrameCount, peekPluginFrames, type InputFrameCounts } from '@/lib/canvas';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import type { SampleInput } from '../../../../core/types';
import { isConceptCourse } from '@/lib/canvas/conceptCourse';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import type { ProblemBrief, ProblemBriefCase } from '@/content/problemBriefs';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { getTag, type TagKind } from '@/content/tags';
import type { UiTone } from '@linearbits/design/ui/tone';
import {
  useCanvasStatic,
  stepExampleInput,
  Chip,
  difficultyTone,
} from '@/surfaces/collaboration/canvas';
import { BriefStatements, ProblemCaseIo, type ProblemCaseIoCase } from './ProblemBriefBody';
import { ProblemAnimationBranch } from './ProblemAnimationBranch';
import { ProblemIllustration } from './ProblemIllustration';
import { problemContentIdForItem } from '@/content/catalog';
import { hasFrontIllustration } from '@/content/removedIllustrations';
import { LowestSetBitIoCanvas, showLowestSetBitGuide } from './LowestSetBitIoCanvas';
import { ProblemTree, ProblemTreeBadge, ProblemTreeNode } from './ProblemTree';
import { AsideWidgetDeck, buildAsideWidgets, languageKeyForSampleCode } from './aside-widgets';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  PracticeAccessContext,
  usePracticeAccess,
  usePracticeAllowed,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { codeVariantApproachLabel } from '@/surfaces/learning/panels/shared/codeVariants';
import { isPrimaryChainVariant } from '@/lib/run/runnerVariantIdentity';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { enrichProblemBriefWithMemory, useProblemStudioMemory } from './problemStudioMemory';
import { FeedbackPrompt } from '@linearbits/shared/feedback/FeedbackPrompt';
import { FeatureGate } from '@/shell/config/FeatureGate';
import { NotebookAsideComments } from '@/surfaces/learning/learn/studio/notebook/problem/NotebookAsideComments';
import { isNotebookProblemSkinItem } from '@/lib/content/notebookProblemSkin';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

interface ExampleBranch {
  id: string;
  label: string;
  description?: string;
  caseIo?: ProblemBriefCase;
  liveValue?: unknown;
  frameCount: number;
  selectable: boolean;
}

const TAG_CHIP_TONE: Readonly<Record<TagKind, UiTone>> = {
  pattern: 'accent',
  structure: 'good',
  skill: 'default',
  meta: 'muted',
};

function buildExampleBranches(
  inputs: readonly SampleInput[],
  cases: readonly ProblemBriefCase[],
  inputFrameCounts: InputFrameCounts,
  outputForInput: (value: unknown) => string | undefined,
): ExampleBranch[] {
  if (inputs.length > 0) {
    const liveBranches = inputs.map((inp, i) => {
      const briefCase = cases[i];
      const description = inp.hint?.trim() || briefCase?.note?.trim() || undefined;
      const output = briefCase?.output ?? outputForInput(inp.value);
      const caseIo: ProblemBriefCase = {
        label: `Example ${i + 1}`,
        input: inp.value,
        ...(output !== undefined ? { output } : {}),
        ...(description ? { note: description } : {}),
      };
      return {
        id: inp.id,
        label: inp.label || `Example ${i + 1}`,
        ...(description ? { description } : {}),
        caseIo,
        liveValue: inp.value,
        frameCount: inputFrameCount(inputFrameCounts, inp.id),
        selectable: true,
      };
    });

    const supplementalBranches = cases.slice(inputs.length).map((c, i) => ({
      id: `brief-case-${inputs.length + i}`,
      label: c.label || `Example ${inputs.length + i + 1}`,
      ...(c.note?.trim() ? { description: c.note.trim() } : {}),
      caseIo: c,
      frameCount: 0,
      selectable: false,
    }));

    return [...liveBranches, ...supplementalBranches];
  }

  return cases.map((c, i) => ({
    id: `brief-case-${i}`,
    label: c.label || `Example ${i + 1}`,
    ...(c.note?.trim() ? { description: c.note.trim() } : {}),
    caseIo: c,
    frameCount: 0,
    selectable: false,
  }));
}

function ProblemTags({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return null;
  return (
    <div className="problem-tags" aria-label="Tags">
      {ids.map((id) => {
        const tag = getTag(id);
        return (
          <Chip key={id} icon={null} tone={TAG_CHIP_TONE[tag.kind]} className="problem-tag-chip">
            {tag.label}
          </Chip>
        );
      })}
    </div>
  );
}

function branchToCase(branch: ExampleBranch): ProblemCaseIoCase | null {
  if (branch.caseIo) {
    const note = branch.description?.trim() || branch.caseIo.note?.trim();
    return {
      id: branch.id,
      input: branch.caseIo.input,
      ...(branch.caseIo.output !== undefined ? { output: branch.caseIo.output } : {}),
      ...(branch.caseIo.label ? { label: branch.caseIo.label } : {}),
      ...(note ? { note } : {}),
    };
  }
  if (branch.liveValue != null && branch.liveValue !== '') {
    return { id: branch.id, input: branch.liveValue, label: branch.label };
  }
  return null;
}

function ExamplesBranch({
  branches,
  depth,
  last,
}: {
  branches: ExampleBranch[];
  depth: number;
  last: boolean;
}) {
  const { inputId, setInputId } = useCanvasStatic();
  const groupRef = useRef<HTMLDivElement>(null);
  const [briefActiveId, setBriefActiveId] = useState(branches[0]?.id);

  useEffect(() => {
    if (!branches.some((b) => b.id === briefActiveId)) {
      setBriefActiveId(branches[0]?.id);
    }
  }, [branches, briefActiveId]);

  const liveActiveId = branches.find((b) => b.selectable && b.id === inputId)?.id;
  const activeBranch = branches.find((b) => b.id === briefActiveId);
  const activeId =
    (activeBranch && !activeBranch.selectable ? briefActiveId : (liveActiveId ?? briefActiveId)) ??
    branches[0]?.id;

  const onSelect = useCallback(
    (branch: ExampleBranch) => {
      setBriefActiveId(branch.id);
      if (branch.selectable) setInputId(branch.id);
    },
    [setInputId],
  );

  useEffect(() => {
    const el = groupRef.current?.closest('[role="tree"]') as HTMLElement | null;
    if (!el || branches.length <= 1) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-examples-canvas]')) return;
      if (e.metaKey || e.ctrlKey || isEditableTarget(target)) return;

      if (e.key >= '1' && e.key <= '9' && !e.altKey) {
        const next = branches[Number(e.key) - 1];
        if (!next) return;
        e.preventDefault();
        onSelect(next);
        return;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.altKey) {
        e.preventDefault();
        const delta = e.key === 'ArrowLeft' ? -1 : 1;
        if (branches.every((b) => b.selectable)) {
          const next = stepExampleInput(branches, inputId, delta);
          if (next) setInputId(next.id);
          return;
        }
        const idx = Math.max(
          0,
          branches.findIndex((b) => b.id === activeId),
        );
        const next = branches[(idx + delta + branches.length) % branches.length];
        if (next) onSelect(next);
      }
    };

    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [activeId, branches, inputId, onSelect, setInputId]);

  const cases = useMemo(
    () => branches.map(branchToCase).filter((entry): entry is ProblemCaseIoCase => entry != null),
    [branches],
  );
  const active = branches.find((branch) => branch.id === activeId) ?? branches[0];
  const hasAnyOutput = cases.some((entry) => entry.output !== undefined);
  const hasDetail = cases.length > 0 || !!active?.description;

  if (branches.length === 0 || !hasDetail) return null;

  const activeIdx = activeId ? branches.findIndex((b) => b.id === activeId) : -1;

  return (
    <div ref={groupRef} data-examples-canvas>
      <ProblemTreeNode
        id="examples"
        className="problem-tree-node--examples"
        label="Test Cases"
        depth={depth}
        icon={Layers}
        defaultOpen
        last={last}
        activePath
        badge={
          <ProblemTreeBadge>
            {activeIdx >= 0 ? `${activeIdx + 1} of ${branches.length}` : branches.length}
          </ProblemTreeBadge>
        }
        leaf={
          /* The walkthrough note rides inside the Output piece now, so the
             detail block is just the canvas. */
          <div className="problem-tree-example-detail">
            {cases.length > 0 ? (
              <ProblemCaseIo
                cases={cases}
                {...(active?.id ? { selectedId: active.id } : {})}
                onSelectCase={(id) => {
                  const next = branches.find((branch) => branch.id === id);
                  if (next) onSelect(next);
                }}
                showOutputWhenMissing={hasAnyOutput}
              />
            ) : null}
          </div>
        }
      />
    </div>
  );
}

function ProblemMetaRow({
  difficulty,
  summary,
  tags,
  className,
}: {
  difficulty: string | undefined;
  summary: string | undefined;
  tags: readonly string[];
  className?: string;
}) {
  if (!summary && tags.length === 0 && !difficulty) return null;
  return (
    <div className={cn('problem-tree-meta', className)}>
      {difficulty || tags.length > 0 ? (
        <div className="problem-tree-meta__chips">
          {difficulty ? (
            <Chip tone={difficultyTone(difficulty)} icon={null} className="problem-diff-chip">
              {difficulty}
            </Chip>
          ) : null}
          <ProblemTags ids={tags} />
        </div>
      ) : null}
      {summary ? <p className="problem-tree-meta__summary">{summary}</p> : null}
    </div>
  );
}

function TitleBranch({
  title,
  difficulty,
  summary,
  tags,
  last,
}: {
  title: string;
  difficulty: string | undefined;
  summary: string | undefined;
  tags: readonly string[];
  last: boolean;
}) {
  const leaf =
    summary || tags.length > 0 || difficulty ? (
      <ProblemMetaRow difficulty={difficulty} summary={summary} tags={tags} />
    ) : undefined;
  return (
    <ProblemTreeNode
      id="root"
      className="problem-tree-node--masthead"
      label={<span className="problem-tree-title">{title}</span>}
      depth={0}
      defaultOpen={!!leaf}
      forceOpen={!!leaf}
      last={last}
      activePath
      {...(leaf ? { leaf } : {})}
    />
  );
}

function ReferenceBranch({ code, lang, itemId }: { code: string; lang: string; itemId: string }) {
  return (
    <ProblemTreeNode
      id="reference"
      label="Reference"
      depth={0}
      icon={Code2}
      defaultOpen
      last
      leaf={
        <div className="problem-reference-code overflow-hidden rounded-md border border-edge/70 bg-[var(--surface-2)]">
          <TypeAlongSnippet
            code={code}
            lang={lang}
            itemId={`ref-${itemId}`}
            curriculumItemId={itemId}
            className="max-h-[320px]"
            codeShape
            onOpenRunPage={() => requestStudioStage('run')}
          />
        </div>
      }
    />
  );
}

interface ProblemPanelBodyProps {
  coach?: ReactNode;
  /** `columns` = brief + examples | illustrate (desktop Understand). */
  layout?: 'stack' | 'columns';
  /**
   * `animation` = an Animation branch with the live, playable board (visualize
   * canvas default — the problem node replaced the standalone animation node).
   * `illustration` = the static depiction heads the Brief. Hosts that already
   * render the animation beside the brief pass `illustration`.
   */
  briefArt?: 'animation' | 'illustration';
  /** Stable ids for small-screen BookSectionShelf leaf jump targets. */
  briefPageId?: string;
  asidePageId?: string;
}

const MISSING_PROBLEM_ACCESS: CatalogItemAccessState = { state: 'locked', reason: 'plan' };

/** Problem node: statement + samples as a compact outline tree. */
export function ProblemPanelBody(props: ProblemPanelBodyProps = {}) {
  const { item } = useCanvasStatic();
  const inheritedAccess = usePracticeAccess();
  const keyedAccess = useCatalogItemAccess(item.id);
  const access = item.id
    ? mergeCatalogItemAccess(inheritedAccess, keyedAccess)
    : MISSING_PROBLEM_ACCESS;
  if (access.state === 'locked' && access.read !== true) {
    return null;
  }
  return (
    <PracticeAccessContext.Provider value={access}>
      <ProblemPanelBodyAllowed {...props} />
    </PracticeAccessContext.Provider>
  );
}

function ProblemPanelBodyAllowed(props: ProblemPanelBodyProps) {
  const { item, plugin } = useCanvasStatic();
  const { brief, retry } = useProblemBrief(item, plugin.inputs);
  if (!brief) {
    const retryButton =
      brief === null ? (
        <button
          type="button"
          className="m-auto rounded-md border border-edge px-3 py-2 text-[length:var(--fs-sm)] text-ink2"
          onClick={retry}
        >
          Retry problem brief
        </button>
      ) : (
        <span className="sr-only">Loading problem brief</span>
      );
    if (props.layout === 'columns') {
      return (
        <div
          className="problem-panel problem-panel--columns flex h-full min-h-0 w-full flex-1 flex-col"
          data-testid="problem-brief-loading"
          aria-busy={brief === null ? undefined : true}
        >
          <div className="problem-panel__columns grid h-full min-h-0 w-full flex-1 grid-cols-1 items-stretch gap-3 md:grid-cols-2 md:gap-4">
            <div className="problem-panel__column problem-panel__column--brief flex min-h-0 min-w-0 flex-col">
              {retryButton}
            </div>
            <div className="problem-panel__column problem-panel__column--aside min-h-0 min-w-0" />
          </div>
        </div>
      );
    }
    return (
      <div
        className="problem-panel flex min-h-0 flex-1 flex-col"
        data-testid="problem-brief-loading"
        aria-busy={brief === null ? undefined : true}
      >
        {retryButton}
      </div>
    );
  }

  return <LoadedProblemPanelBody {...props} loadedBrief={brief} />;
}

function LoadedProblemPanelBody({
  layout = 'stack',
  coach,
  briefPageId,
  asidePageId,
  briefArt,
  loadedBrief,
}: ProblemPanelBodyProps & { loadedBrief: ProblemBrief }) {
  const { item, plugin, inputFrameCounts, inputId } = useCanvasStatic();
  const analyticsPattern = item.tags.find((id) => getTag(id).kind === 'pattern');
  useEffect(() => {
    recordEngagement('problem_opened', {
      section: 'problem',
      problemId: item.id,
      pattern: analyticsPattern,
    });
  }, [analyticsPattern, item.id]);
  const studioContent = useCodeStudioContentOptional();
  const { mode } = useWorkspaceNavigation();
  const inVisualize = mode === 'visualize';
  const inLearn = mode === 'learn';
  const practiceAllowed = usePracticeAllowed();
  const referenceVariant = studioContent?.code;
  const referenceCode =
    practiceAllowed && inVisualize && isConceptCourse(item) ? referenceVariant?.text : undefined;
  const asideSampleCode = useMemo(() => {
    if (!practiceAllowed) return null;
    const variants = studioContent?.variants;
    const active = studioContent?.active ?? 0;
    const current = (variants && variants[active]) || referenceVariant;
    if (!current) return null;
    const text = current.text?.trim();
    if (!text) return null;

    const lang = current.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
    const langKey = languageKeyForSampleCode(lang);
    const sameLang = (variants ?? [])
      .map((variant, variantIndex) => ({ variant, variantIndex }))
      .filter(
        ({ variant }) =>
          Boolean(variant.text?.trim()) && languageKeyForSampleCode(variant.lang) === langKey,
      );
    const siblings = sameLang.map(({ variant, variantIndex }, siblingOrdinal) => {
      const approachLabel = codeVariantApproachLabel(variant, siblingOrdinal);
      return {
        variantIndex,
        approachLabel,
      };
    });
    const siblingIndex = Math.max(
      0,
      siblings.findIndex((sibling) => sibling.variantIndex === active),
    );
    const setActive = studioContent?.setActive;
    const currentLabel = codeVariantApproachLabel(current, siblingIndex);

    return {
      text,
      lang,
      approachLabel: currentLabel,
      isAlternative: !isPrimaryChainVariant(current),
      ...(siblings.length > 1 && setActive
        ? {
            siblings,
            siblingIndex,
            onSelectSibling: (variantIndex: number) => setActive(variantIndex),
          }
        : {}),
    };
  }, [
    practiceAllowed,
    referenceVariant,
    studioContent?.active,
    studioContent?.setActive,
    studioContent?.variants,
  ]);
  // The memory drawing is public Scene Book art, so a locked practice session
  // still gets it. Solution code, runs, and the coached brief stay locked.
  const { memory: studioMemory, isLoading: studioMemoryLoading } = useProblemStudioMemory(item);
  const problemBrief = useMemo(
    () => enrichProblemBriefWithMemory(loadedBrief, practiceAllowed ? studioMemory : undefined),
    [loadedBrief, practiceAllowed, studioMemory],
  );
  const inferredPattern = item.tags.map(getTag).find((tag) => tag.kind === 'pattern')?.label;
  const branches = useMemo(
    () =>
      buildExampleBranches(
        practiceAllowed ? plugin.inputs : [],
        problemBrief.cases,
        inputFrameCounts,
        (value) => {
          if (!plugin.verdict) return undefined;
          try {
            // A verdict reads the recording once; cloning and caching every sample
            // here is what the player's cache is for, not this pass.
            return plugin.verdict(peekPluginFrames(plugin, value))?.label;
          } catch (error) {
            if (import.meta.env.DEV) console.warn('[problem] plugin.verdict failed', error);
            reportCrash(error, { where: 'problem-verdict', extra: { plugin: plugin.meta.id } });
            return undefined;
          }
        },
      ),
    [plugin, practiceAllowed, problemBrief.cases, inputFrameCounts],
  );

  const hasStatements = problemBrief.statements.length > 0;
  const hasExamples = branches.length > 0;
  const activeExampleId =
    branches.find((b) => b.selectable && b.id === inputId)?.id ?? branches[0]?.id;
  const activeExample = branches.find((branch) => branch.id === activeExampleId) ?? branches[0];
  const illustrationInput = activeExample?.liveValue ?? activeExample?.caseIo?.input;
  const useColumns = layout === 'columns' && inLearn;
  const showAnimation = (briefArt ?? (inVisualize ? 'animation' : 'illustration')) === 'animation';

  const defaultOpen = useMemo(() => {
    const ids = inLearn
      ? ['brief', 'examples', 'illustrate', 'reference']
      : ['root', 'animation', 'brief', 'examples', 'illustrate', 'reference'];
    if (activeExampleId) ids.push(`example:${activeExampleId}`);
    return ids;
  }, [activeExampleId, inLearn]);

  // Difficulty / pattern / Big-O + Guide live on the overview book masthead
  // (ProblemBookMasthead). Pattern lesson opens from the Pattern chip popover.
  const showLowestBit =
    practiceAllowed && inLearn
      ? showLowestSetBitGuide(problemBrief.pattern ?? inferredPattern, item.tags)
      : false;
  const lowestBitGuide = showLowestBit ? <LowestSetBitIoCanvas /> : null;

  const columnPoints = useMemo(
    () => problemBrief.points.filter((point) => point.kind !== 'recipe'),
    [problemBrief.points],
  );
  const hasColumnPoints = columnPoints.length > 0;
  const showBrief = hasColumnPoints || hasStatements;
  // With the animation in its own branch, Brief only carries the statements.
  const showStackBrief = showAnimation ? hasColumnPoints : showBrief;
  const asideWidgets = useMemo(
    () =>
      buildAsideWidgets({
        item,
        illustrationInput,
        showLowestBit,
        ...(studioMemory ? { memory: studioMemory } : {}),
        memoryLoading: studioMemoryLoading,
        sampleCode: asideSampleCode,
        sampleCodeLocked: !practiceAllowed,
      }),
    [
      asideSampleCode,
      illustrationInput,
      item,
      practiceAllowed,
      showLowestBit,
      studioMemory,
      studioMemoryLoading,
    ],
  );

  if (useColumns) {
    return (
      <div className="problem-panel problem-panel--columns flex h-full min-h-0 w-full flex-1 flex-col">
        <div className="problem-panel__columns grid h-full min-h-0 w-full flex-1 grid-cols-1 items-stretch gap-3 md:grid-cols-2 md:gap-4">
          <div
            {...(briefPageId ? { id: briefPageId } : {})}
            className="problem-panel__column problem-panel__column--brief nowheel relative flex min-h-0 min-w-0 flex-col"
            {...tourAnchor(TOUR_ANCHORS.problemBrief)}
          >
            <div className="problem-panel__brief-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
              {!showBrief && !hasExamples ? (
                <p className="px-2 py-4 text-[length:var(--fs-sm)] text-ink3">
                  No brief notes for this problem yet.
                </p>
              ) : null}
              <ProblemTree defaultOpen={defaultOpen} aria-label={`${item.title} outline`}>
                {showBrief ? (
                  <ProblemTreeNode
                    id="brief"
                    label="Brief"
                    depth={0}
                    icon={FileText}
                    defaultOpen
                    last={!hasExamples}
                    leaf={
                      <div className="problem-brief-content">
                        <BriefStatements points={columnPoints} itemId={item.id} item={item} />
                      </div>
                    }
                  />
                ) : null}
                {hasExamples ? <ExamplesBranch branches={branches} depth={0} last /> : null}
              </ProblemTree>
              {coach}
              <FeatureGate flags={['feedback']}>
                <FeedbackPrompt
                  target={{ type: 'problem', id: item.id, label: item.title }}
                  prompt="Was this problem clear?"
                />
              </FeatureGate>
            </div>
          </div>
          <div
            {...(asidePageId ? { id: asidePageId } : {})}
            className="problem-panel__column problem-panel__column--aside nowheel flex min-h-0 min-w-0 flex-col overflow-hidden"
            {...tourAnchor(TOUR_ANCHORS.problemAside)}
          >
            <AsideWidgetDeck key={item.id} widgets={asideWidgets} />
            {isNotebookProblemSkinItem(item.id) ? <NotebookAsideComments item={item} /> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="problem-panel flex min-h-0 flex-1 flex-col">
      <div className="problem-panel__body ws-scroll nowheel flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <ProblemTree defaultOpen={defaultOpen} aria-label={`${item.title} outline`}>
          {!inLearn ? (
            <TitleBranch
              title={item.title}
              difficulty={item.difficulty}
              summary={inVisualize ? item.summary : undefined}
              tags={item.tags}
              last={!hasExamples && !showAnimation && !showStackBrief && !referenceCode}
            />
          ) : null}
          {hasExamples && (
            <ExamplesBranch
              branches={branches}
              depth={0}
              last={!showAnimation && !showStackBrief && !referenceCode}
            />
          )}
          {showAnimation && <ProblemAnimationBranch last={!showStackBrief && !referenceCode} />}
          {showStackBrief && (
            <ProblemTreeNode
              id="brief"
              label="Brief"
              depth={0}
              icon={FileText}
              defaultOpen
              last={!referenceCode}
              leaf={
                <div className="problem-brief-content">
                  {showAnimation || !hasFrontIllustration(problemContentIdForItem(item)) ? null : (
                    <ProblemIllustration item={item} input={illustrationInput} />
                  )}
                  <BriefStatements points={columnPoints} itemId={item.id} item={item} />
                </div>
              }
            />
          )}
          {referenceCode && (
            <ReferenceBranch
              code={referenceCode}
              lang={referenceVariant?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
              itemId={item.id}
            />
          )}
        </ProblemTree>
        {lowestBitGuide}
        <FeatureGate flags={['feedback']}>
          <FeedbackPrompt
            target={{ type: 'problem', id: item.id, label: item.title }}
            prompt="Was this problem clear?"
          />
        </FeatureGate>
      </div>
    </div>
  );
}
