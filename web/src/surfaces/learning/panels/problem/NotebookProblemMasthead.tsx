import { useMemo, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import '@/surfaces/learning/learn/studio/notebook/problem/notebook-problem.css';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { BookMastheadFrame } from '@/surfaces/learning/book';
import { useCanvasActions, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { ProblemMemoryRoomButtonSlot } from '@/components/shared/surfaceSlots';
import { ProblemAnimationOpenButton } from '@/surfaces/learning/panels/problem/ProblemAnimationOpenButton';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { ProblemSimilarButton } from '@/surfaces/learning/learn/similar/ProblemSimilarButton';
import { useSimilarProblemsOffered } from '@/surfaces/learning/learn/similar/useSimilarDialogNeighbours';
import { ScribbleExplainerButton } from '@/surfaces/learning/learn/studio/notebook/scribble/ScribbleExplainerButton';
import { hasScribbleExplainer } from '@/surfaces/learning/learn/studio/notebook/scribble/scribbleExplainers';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import {
  patternRefsForItem,
  ProblemLearningMeta,
} from '@/surfaces/learning/panels/problem/ProblemLearningMeta';
import { ProblemMark } from '@/surfaces/learning/learn/marks/LessonMark';
import {
  NotebookCritter,
  SketchUnderline,
} from '@/surfaces/learning/learn/studio/notebook/NotebookScene';
import { ProblemGameDojoChip } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { ProblemRecallCheck } from '@/surfaces/learning/learn/studio/notebook/problem/ProblemRecallCheck';
import { ProblemVerifiedBadge } from '@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge';
import { ProblemStaffControls } from '@/surfaces/learning/learn/operator/ProblemStaffControls';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

function mastheadActionControl(action: HTMLElement) {
  return action.querySelector<HTMLButtonElement | HTMLAnchorElement>('button, a[href]');
}

/**
 * Animate, Memory Room, Games, Similar, and Doodles are an
 * icon plus a word. Tag, Bookmark, and Add to list stay icons only. The word is part of the
 * hit target: a click anywhere on the chip runs the inner control. Pointer-down stays
 * inside the chip so an open popover does not treat the label as an outside
 * click and immediately reopen.
 */
function MastheadTitleAction({ children }: { children: ReactNode }) {
  const keepDismissInside = (event: PointerEvent<HTMLDivElement>) => {
    const control = mastheadActionControl(event.currentTarget);
    if (!control || control.contains(event.target as Node)) return;
    event.stopPropagation();
  };
  const forward = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, [role="menu"], [role="menuitem"]')) return;
    const control = mastheadActionControl(event.currentTarget);
    if (!control || control.matches(':disabled')) return;
    if (control.contains(event.target as Node)) return;
    control.click();
  };
  return (
    <div
      className="nb-masthead__title-action nodrag nowheel"
      onPointerDown={keepDismissInside}
      onClick={forward}
    >
      {children}
    </div>
  );
}

/**
 * Notebook-skin masthead for the problem book: hand-lettered title with a
 * squiggle underline. Tag and Bookmark sit as icons immediately after the
 * problem name. Similar and Doodles sit at the end of that same row, each
 * with a short word beside the icon.
 * Difficulty, pattern, and Big-O are the first row of the right leaf, level
 * with the title. Animation, memory room, and Recall sit on the row under
 * those chips; Comments is pinned to the bottom of the right page. A narrow
 * sheet stacks the chips, then that icon cluster.
 * Scratch, the Canvas menu, Guide, and appearance live on the desk crumb row,
 * and the catalog pager at the foot of the book. The swap from the default
 * masthead is purely presentational.
 */
export function NotebookProblemMasthead() {
  const { item, plugin, selectedPatternLessonId = null } = useCanvasStatic();
  const { openPatternLesson } = useCanvasActions();
  const { brief } = useProblemBrief(item, plugin.inputs);
  const pattern = brief?.pattern;
  const learningPatterns = useMemo(() => patternRefsForItem(item, pattern), [item, pattern]);
  const similarOffered = useSimilarProblemsOffered(item);
  const openPatternFromMeta = openPatternLesson
    ? (patternId: string) => {
        const next = normalizePatternLessonId(patternId);
        const active = normalizePatternLessonId(selectedPatternLessonId ?? '');
        openPatternLesson(next && next === active ? null : next);
      }
    : null;
  const hasLearningMeta =
    !!item.difficulty ||
    !!plugin.meta.timeComplexity ||
    !!plugin.meta.spaceComplexity ||
    learningPatterns.length > 0;

  return (
    <BookMastheadFrame
      className="problem-book-masthead problem-book-masthead--has-meta nb-problem-masthead"
      leftClassName="problem-book-masthead__leaf problem-book-masthead__leaf--brief"
      rightClassName="problem-book-masthead__leaf problem-book-masthead__leaf--aside nb-problem-masthead__leaf--aside"
      left={
        <>
          <div className="nb-masthead__headline" {...tourAnchor(TOUR_ANCHORS.problemTitle)}>
            <div className="nb-masthead__headline-copy">
              <div className="nb-masthead__title-row">
                <ProblemMark className="nb-masthead__mark" />
                <div className="nb-masthead__title-flow">
                  <h1 className="nb-masthead__title">{item.title}</h1>
                  <div className="nb-masthead__title-marks" role="group" aria-label="Problem notes">
                    <MastheadTitleAction>
                      <ProblemTagsButton
                        itemId={item.id}
                        variant="tool"
                        className="problem-book-masthead__tags shrink-0"
                      />
                    </MastheadTitleAction>
                    <MastheadTitleAction>
                      <ProblemSaveButton
                        itemId={item.id}
                        variant="tool"
                        className="problem-book-masthead__save shrink-0"
                      />
                    </MastheadTitleAction>
                    <MastheadTitleAction>
                      <ProblemListPickerPopover
                        itemId={item.id}
                        variant="tool"
                        className="problem-book-masthead__list shrink-0"
                      />
                    </MastheadTitleAction>
                  </div>
                </div>
                <div className="nb-masthead__title-marks nb-masthead__title-marks--end">
                  {similarOffered ? (
                    <MastheadTitleAction>
                      <ProblemSimilarButton
                        item={item}
                        className="problem-book-masthead__similar shrink-0"
                      />
                      <span className="nb-masthead__title-action-label" aria-hidden="true">
                        Similar
                      </span>
                    </MastheadTitleAction>
                  ) : null}
                  {hasScribbleExplainer(item.id) ? (
                    <MastheadTitleAction>
                      <ScribbleExplainerButton item={item} className="shrink-0" />
                      <span className="nb-masthead__title-action-label" aria-hidden="true">
                        Doodles
                      </span>
                    </MastheadTitleAction>
                  ) : null}
                </div>
              </div>
              <SketchUnderline tone="orange" />
            </div>
          </div>
          <div className="nb-masthead__provenance">
            <ProblemVerifiedBadge
              itemId={item.id}
              variant="pill"
              className="nb-masthead__verified"
            />
            <CompanyInterviewTags
              problem={item}
              compact
              showNames
              interactive
              className="problem-book-masthead__companies"
            />
            <ProblemStaffControls
              itemId={item.id}
              title={item.title}
              pluginId={item.pluginId}
              courseId={item.courseId}
              className="nb-masthead__staff"
            />
          </div>
        </>
      }
      right={
        <>
          {hasLearningMeta ? (
            <ProblemLearningMeta
              itemId={item.id}
              patterns={learningPatterns}
              referenceApproach={{ insight: brief?.statements?.[1], steps: brief?.recipe }}
              difficulty={item.difficulty}
              time={plugin.meta.timeComplexity}
              space={plugin.meta.spaceComplexity}
              onPatternClick={openPatternFromMeta}
              activePatternId={selectedPatternLessonId}
              className="problem-book-masthead__meta nb-problem-masthead__meta"
            />
          ) : null}
          <div
            className="nb-masthead__title-actions"
            role="group"
            aria-label="Problem study tools"
            {...tourAnchor(TOUR_ANCHORS.problemStudy)}
          >
            <ProblemRecallCheck item={item} />
            <MastheadTitleAction>
              <ProblemAnimationOpenButton
                item={item}
                className="problem-book-masthead__anim shrink-0"
              />
              <span className="nb-masthead__title-action-label" aria-hidden="true">
                Animate
              </span>
            </MastheadTitleAction>
            <MastheadTitleAction>
              <ProblemMemoryRoomButtonSlot
                itemId={item.id}
                label={item.title}
                pluginId={item.pluginId}
                courseId={item.courseId}
                difficulty={item.difficulty}
                tags={item.tags}
                className="problem-book-masthead__scene shrink-0"
              />
              <span className="nb-masthead__title-action-label" aria-hidden="true">
                Memory Room
              </span>
            </MastheadTitleAction>
            <MastheadTitleAction>
              <ProblemGameDojoChip iconOnly className="problem-book-masthead__dojo shrink-0" />
              <span className="nb-masthead__title-action-label" aria-hidden="true">
                Games
              </span>
            </MastheadTitleAction>
          </div>
          {item.summary ? <p className="nb-masthead__summary">{item.summary}</p> : null}
          <NotebookCritter mood="smug" flip className="nb-problem-masthead__critter" />
        </>
      }
    />
  );
}
