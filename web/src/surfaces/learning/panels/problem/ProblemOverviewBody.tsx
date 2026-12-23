import { useRef, type ReactNode } from 'react';
import { SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { LockedCodePreview } from '@/surfaces/learning/learn/premium/lockedCodePreview';
import { usePracticeAllowed } from '@/surfaces/learning/learn/premium/practiceAccess';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import { ConceptText, conceptFromPlugin } from '@/components/shared/ConceptText';
import { isTextOnlyCourse } from '@/lib/canvas/conceptCourse';
import { Chip, difficultyTone, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { NodeTagChip } from './NodeTagChip';
import {
  BookFreeze,
  BookPageFlip,
  BookSectionShelf,
  BookSpreadShell,
  useBookPageTurn,
  type BookShelfSection,
} from '@/surfaces/learning/book';
import { useBookAppearancePrefs } from '@/store/user-prefs/bookAppearancePrefs';
import { ProblemBookCrumbBar } from './ProblemBookCrumbBar';
import { ProblemBookFooter } from './ProblemBookFooter';
import { ProblemBookMasthead } from './ProblemBookMasthead';
import { ProblemPanelBody } from './ProblemPanelBody';
import { ProblemStatementColumn } from './overviewColumns';
import { StudioContentPanel, StudioSplitLayout } from './studioSplitLayout';
import { ProblemPager } from '@/surfaces/learning/learn/studio/chrome/ProblemPager';
import { useCodeStudioContent } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { SolutionViewConsent } from './run-studio/ReferencePeek';
import { isNotebookProblemSkinItem } from '@/lib/content/notebookProblemSkin';
// Static: the skin is on for every problem, and a lazy masthead painted the
// standard one first, then restyled the opened book a beat later.
import { NotebookProblemMasthead } from '@/surfaces/learning/learn/studio/notebook/problem/NotebookProblemMasthead';

/**
 * Learn Overview. Recall-first (text-only) courses like the Go Course get a
 * static concept-text + sample-code layout; algorithm problems use a full-bleed
 * Brief + Test Cases | Illustrate + Remember columns layout inside one canvas node.
 */
export function ProblemOverviewBody({ coach }: { coach?: ReactNode } = {}) {
  const { item } = useCanvasStatic();
  return isTextOnlyCourse(item.courseId) ? (
    <ConceptReadOverview />
  ) : (
    <AnimatedOverviewBody coach={coach} />
  );
}

/** Text-only Overview: concept walkthrough as prose beside the syntax-colored sample code. */
function ConceptReadOverview() {
  const runtime = useAppRuntime();
  const { item, plugin } = useCanvasStatic();
  const { code: selectedCode, solutionView } = useCodeStudioContent();
  const practiceAllowed = usePracticeAllowed();
  const isMobile = useIsMobile();
  const concept = conceptFromPlugin(plugin);
  const code = practiceAllowed ? (selectedCode?.text.trim() ?? '') : '';
  const lang = selectedCode?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const tone = difficultyTone(item.difficulty);

  return (
    <StudioSplitLayout
      problem={
        <ProblemStatementColumn
          className={cn(
            'concept-read-overview',
            isMobile && 'max-h-[min(40vh,50%)] min-h-0 border-b border-edge',
          )}
        >
          <div className="flex flex-col gap-3">
            <header className="concept-read-overview__header flex flex-col gap-2">
              <div className="flex flex-wrap items-start gap-2">
                <h2 className="min-w-0 flex-1 text-[length:var(--fs-title)] font-semibold leading-tight text-ink">
                  {item.title}
                </h2>
                {item.difficulty && <Chip tone={tone}>{item.difficulty}</Chip>}
              </div>
              {item.summary && (
                <p className="text-[length:var(--fs-sm)] leading-relaxed text-ink3">
                  {item.summary}
                </p>
              )}
              {(concept.pattern || item.tags.length > 0) && (
                <div className="concept-read-overview__tags flex flex-wrap gap-1.5">
                  {concept.pattern && (
                    <span className="concept-pattern-chip inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accentbg px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-accent">
                      <SparklesIcon className="h-3.5 w-3.5" />
                      {concept.pattern}
                    </span>
                  )}
                  {item.tags.map((t) => (
                    <NodeTagChip key={t} id={t} />
                  ))}
                </div>
              )}
            </header>
            <ConceptText concept={concept} />
          </div>
        </ProblemStatementColumn>
      }
      second={
        <StudioContentPanel>
          {code ? (
            <div className="source-code-frame flex min-h-0 flex-1 overflow-hidden">
              <TypeAlongSnippet
                code={code}
                lang={lang}
                itemId={`overview-${item.id}`}
                curriculumItemId={item.id}
                fill
                codeShape
                className="min-h-0 flex-1"
                onOpenRunPage={() => requestStudioStage(runtime, 'run')}
              />
            </div>
          ) : practiceAllowed && solutionView?.needsConsent ? (
            <div className="grid min-h-0 flex-1 place-items-center p-6">
              <SolutionViewConsent gate={solutionView} title="Reference solution" />
            </div>
          ) : practiceAllowed ? (
            <div className="grid min-h-0 flex-1 place-items-center p-6 text-[length:var(--fs-sm)] text-ink3">
              No sample code for this concept.
            </div>
          ) : (
            <LockedCodePreview
              title="Solution code"
              description="The reference solution and type-along."
              source="locked-sample-code"
              className="min-h-0 w-full flex-1"
            />
          )}
        </StudioContentPanel>
      }
    />
  );
}

/** Learn Understand — Brief + Test Cases | Illustrate + Remember. */
function AnimatedOverviewBody({ coach }: { coach?: ReactNode }) {
  const runtime = useAppRuntime();
  const { item } = useCanvasStatic();
  const [appearance] = useBookAppearancePrefs();
  const notebookSkin = isNotebookProblemSkinItem(item.id, runtime);
  const pagesRef = useRef<HTMLDivElement>(null);
  const { flip, freezeSrc, clearTurn } = useBookPageTurn({
    itemId: item.id,
    theme: appearance.theme,
    typeSize: appearance.typeSize,
    pagesRef,
  });
  const briefId = `problem-book-${item.id}-brief`;
  const asideId = `problem-book-${item.id}-aside`;
  const sections: BookShelfSection[] = [
    {
      id: 'brief',
      label: 'Brief & test cases',
      detail: 'Problem leaf',
      controlsId: briefId,
    },
    {
      id: 'memory',
      label: 'Illustrate & remember',
      detail: 'Study leaf',
      controlsId: asideId,
    },
  ];
  const revealPage = (section: BookShelfSection) => {
    const target = section.controlsId ? document.getElementById(section.controlsId) : null;
    if (!target) return;
    const scrollTarget = target.querySelector<HTMLElement>(
      section.id === 'brief' ? '.problem-panel__brief-scroll' : '.aside-widget-deck__page',
    );
    if (scrollTarget) scrollTarget.scrollTop = 0;
    const contentScroll = target.closest<HTMLElement>('.overview-book-spread__pages');
    if (contentScroll && contentScroll.scrollHeight > contentScroll.clientHeight + 1) {
      const targetTop =
        target.getBoundingClientRect().top -
        contentScroll.getBoundingClientRect().top +
        contentScroll.scrollTop;
      const shelfHeight =
        contentScroll.querySelector<HTMLElement>('.book-section-shelf')?.offsetHeight ?? 0;
      contentScroll.scrollTop =
        section.id === 'brief' ? 0 : Math.max(0, targetTop - shelfHeight - 8);
      return;
    }
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <BookSpreadShell
      theme={appearance.theme}
      typeSize={appearance.typeSize}
      pagesRef={pagesRef}
      surface="problem"
      ariaLabel={`${item.title} study book`}
      pagesClassName="nowheel"
      before={<ProblemBookCrumbBar itemId={item.id} item={item} />}
      {...(notebookSkin
        ? {
            className: 'nb-problem-skin',
            after: (
              <ProblemPager
                className="studio-command__pager--compact nb-masthead__pager"
                problemTitle={item.title}
              />
            ),
          }
        : {})}
    >
      {notebookSkin ? <NotebookProblemMasthead /> : <ProblemBookMasthead />}
      <BookSectionShelf
        sections={sections}
        ariaLabel="Problem pages"
        resetKey={item.id}
        onSectionChange={revealPage}
      />
      <ProblemPanelBody
        layout="columns"
        briefPageId={briefId}
        asidePageId={asideId}
        coach={coach}
      />
      <ProblemBookFooter />
      {freezeSrc ? <BookFreeze src={freezeSrc} /> : null}
      {flip ? (
        <BookPageFlip
          key={flip.id}
          direction={flip.direction}
          faces={flip.faces}
          onDone={() => clearTurn(flip.id)}
        />
      ) : null}
    </BookSpreadShell>
  );
}
