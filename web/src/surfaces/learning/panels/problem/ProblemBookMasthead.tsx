import { useMemo } from 'react';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { ProblemMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { cn } from '@/lib/utils/cn';
import { BookMastheadFrame } from '@/surfaces/learning/book';
import { useCanvasActions, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { PROBLEM_BOOK_MASTHEAD_LABELED_TOOL } from '@/surfaces/learning/learn/marks/problemMastheadLabeledTool';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import {
  ProblemMemoryRoomButtonSlot,
  ProblemSimilarButtonSlot,
} from '@/components/shared/surfaceSlots';
import { ScribbleExplainerButton } from '@/surfaces/learning/learn/studio/notebook/scribble/ScribbleExplainerButton';
import { orbitCopy } from '@/surfaces/learning/learn/orbit/orbitCopy';
import { glyphFor } from '@/content/problemShape';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { ProblemAnimationOpenButton } from './ProblemAnimationOpenButton';
import { ProblemPager } from '@/surfaces/learning/learn/studio/chrome/ProblemPager';
import { patternRefsForItem, ProblemLearningMeta } from './ProblemLearningMeta';
import { ProblemGameDojoChip } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { ProblemVerifiedBadge } from '@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge';
import { ProblemStaffControls } from '@/surfaces/learning/learn/operator/ProblemStaffControls';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

/**
 * Title + difficulty / pattern / Big-O on the left leaf; catalog pager and
 * problem tools on the right leaf (second page). Guide + appearance sit on
 * the desk crumb row above the spread.
 */
export function ProblemBookMasthead({
  className,
  showPager = true,
}: {
  className?: string;
  showPager?: boolean;
}) {
  const { item, plugin, selectedPatternLessonId = null } = useCanvasStatic();
  const { openPatternLesson } = useCanvasActions();
  const { brief } = useProblemBrief(item, plugin.inputs);
  const pattern = brief?.pattern;
  const learningPatterns = useMemo(() => patternRefsForItem(item, pattern), [item, pattern]);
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
      className={cn(
        'problem-book-masthead',
        hasLearningMeta && 'problem-book-masthead--has-meta',
        className,
      )}
      leftClassName="problem-book-masthead__leaf problem-book-masthead__leaf--brief"
      rightClassName="problem-book-masthead__leaf problem-book-masthead__leaf--aside"
      left={
        <>
          <div
            className="problem-book-masthead__title-row flex min-w-0 items-center gap-2"
            {...tourAnchor(TOUR_ANCHORS.problemTitle)}
          >
            <ProblemMark className="problem-book-masthead__icon problem-book-masthead__mark shrink-0" />
            <h1 className="problem-book-masthead__title min-w-0 flex-1 font-semibold leading-tight text-ink">
              {item.title}
            </h1>
            <ProblemVerifiedBadge
              itemId={item.id}
              variant="pill"
              className="problem-book-masthead__verified"
            />
          </div>
          <CompanyInterviewTags
            problem={item}
            compact
            showNames
            interactive
            className="problem-book-masthead__companies mt-1.5"
          />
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
              className="problem-book-masthead__meta"
            />
          ) : null}
        </>
      }
      right={
        <div className="problem-book-masthead__tools" {...tourAnchor(TOUR_ANCHORS.problemStudy)}>
          {showPager && (
            <ProblemPager
              className="studio-command__pager--compact problem-book-masthead__pager"
              problemTitle={item.title}
            />
          )}
          <ProblemAnimationOpenButton
            item={item}
            className="problem-book-masthead__anim shrink-0"
          />
          <ProblemMemoryRoomButtonSlot
            itemId={item.id}
            label={item.title}
            pluginId={item.pluginId}
            courseId={item.courseId}
            difficulty={item.difficulty}
            tags={item.tags}
            className="problem-book-masthead__scene shrink-0"
          />
          <ProblemGameDojoChip iconOnly className="problem-book-masthead__dojo shrink-0" />
          <ProblemSaveButton
            itemId={item.id}
            variant="masthead"
            className="problem-book-masthead__save shrink-0"
          />
          <ProblemListPickerPopover
            itemId={item.id}
            variant="masthead"
            className="problem-book-masthead__list shrink-0"
          />
          <ProblemTagsButton
            itemId={item.id}
            variant="masthead"
            className="problem-book-masthead__tags shrink-0"
          />
          <OrbitButton
            entityType="item"
            entityId={item.id}
            title={item.title}
            nucleusGlyph={() => glyphFor(item)}
            caption={orbitCopy.caption}
            className={cn(
              'problem-book-masthead__orbit',
              PROBLEM_BOOK_MASTHEAD_LABELED_TOOL,
              'shrink-0',
            )}
          />
          <ProblemSimilarButtonSlot
            item={item}
            caption="Similar"
            className={cn(
              'problem-book-masthead__similar',
              PROBLEM_BOOK_MASTHEAD_LABELED_TOOL,
              'shrink-0',
            )}
          />
          <ScribbleExplainerButton
            item={item}
            variant="tool"
            caption="Doodles"
            className={cn(PROBLEM_BOOK_MASTHEAD_LABELED_TOOL, 'shrink-0')}
          />
          <ProblemStaffControls
            itemId={item.id}
            title={item.title}
            pluginId={item.pluginId}
            courseId={item.courseId}
            className="problem-book-masthead__staff"
          />
        </div>
      }
    />
  );
}
