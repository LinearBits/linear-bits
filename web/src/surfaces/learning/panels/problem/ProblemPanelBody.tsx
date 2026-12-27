import { useEffect, useMemo, type ReactNode } from 'react';
import { Code2Icon, FileTextIcon } from 'lucide-react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { recordEngagement } from '@/lib/analytics/engagement';
import { peekPluginFrames } from '@/lib/canvas';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { isConceptCourse } from '@/lib/canvas/conceptCourse';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import type { ProblemBrief } from '@/content/problemBriefs';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { getTag } from '@/content/tags';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { BriefStatements } from './ProblemBriefBody';
import { ProblemAnimationBranch } from './ProblemAnimationBranch';
import { ProblemIllustration } from './ProblemIllustration';
import { problemContentIdForItem } from '@/content/catalog';
import { hasFrontIllustration } from '@/content/removedIllustrations';
import { LowestSetBitIoCanvas, showLowestSetBitGuide } from './LowestSetBitIoCanvas';
import { ProblemTree, ProblemTreeNode } from './ProblemTree';
import { AsideWidgetDeck, buildAsideWidgets, languageKeyForSampleCode } from './aside-widgets';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  PracticeAccessContext,
  usePracticeAccess,
  usePracticeAllowed,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { codeVariantApproachLabel } from '@/surfaces/learning/learn/problems/codeVariants';
import { isPrimaryChainVariant } from '@/lib/run/runnerVariantIdentity';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { enrichProblemBriefWithMemory, useProblemStudioMemory } from './problemStudioMemory';
import { ProblemFeedback } from './ProblemFeedback';
import { NotebookAsideComments } from '@/surfaces/learning/learn/studio/notebook/problem/NotebookAsideComments';
import { isNotebookProblemSkinItem } from '@/lib/content/notebookProblemSkin';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { buildExampleBranches, ExamplesBranch, TitleBranch } from './ProblemPanelBranches';

function ReferenceBranch({ code, lang, itemId }: { code: string; lang: string; itemId: string }) {
  const runtime = useAppRuntime();
  return (
    <ProblemTreeNode
      id="reference"
      label="Reference"
      depth={0}
      icon={Code2Icon}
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
            onOpenRunPage={() => requestStudioStage(runtime, 'run')}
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
          tabIndex={0}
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
  const runtime = useAppRuntime();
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
            return plugin.verdict(peekPluginFrames(plugin, value, runtime))?.label;
          } catch (error) {
            if (import.meta.env.DEV) console.warn('[problem] plugin.verdict failed', error);
            reportCrash(error, { where: 'problem-verdict', extra: { plugin: plugin.meta.id } });
            return undefined;
          }
        },
      ),
    [plugin, practiceAllowed, problemBrief.cases, inputFrameCounts, runtime],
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
                    icon={FileTextIcon}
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
              <div className="problem-panel__brief-foot">
                {coach}
                <ProblemFeedback item={item} />
              </div>
            </div>
          </div>
          <div
            {...(asidePageId ? { id: asidePageId } : {})}
            className="problem-panel__column problem-panel__column--aside nowheel flex min-h-0 min-w-0 flex-col overflow-hidden"
            {...tourAnchor(TOUR_ANCHORS.problemAside)}
          >
            <AsideWidgetDeck key={item.id} widgets={asideWidgets} />
            {isNotebookProblemSkinItem(item.id, runtime) ? (
              <NotebookAsideComments item={item} />
            ) : null}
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
              icon={FileTextIcon}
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
        <ProblemFeedback item={item} />
      </div>
    </div>
  );
}
