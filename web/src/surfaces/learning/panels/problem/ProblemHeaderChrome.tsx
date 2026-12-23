import { useMemo } from 'react';
import { BrainIcon, Gamepad2Icon } from 'lucide-react';
import type { CanvasStatic } from '@/lib/canvas';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';
import { patternsForTags } from '@/content/patterns';
import { nodeIconGlyph } from '@linearbits/design/ui/typography';
import { openProblemArcadeDojo } from '@/store/dojo/openProblemArcadeDojo';
import { problemHandsOnGame } from '@/store/dojo/problemHandsOnGame';
import { NodeHeaderAction } from '../NodeHeader';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { patternRefsForItem, ProblemLearningMeta } from './ProblemLearningMeta';
import { ProblemScratchButton } from '@/shell/ProblemScratchButton';
import { ProblemStaffControls } from '@/surfaces/learning/learn/operator/ProblemStaffControls';

type ProblemContext = Pick<CanvasStatic, 'item' | 'plugin' | 'selectedPatternLessonId'>;

export function ProblemHeaderMeta({
  item,
  plugin,
  selectedPatternLessonId = null,
  openPatternLesson,
}: ProblemContext & { openPatternLesson?: (patternId: string | null) => void }) {
  const { brief } = useProblemBrief(item, plugin.inputs);
  const patterns = useMemo(() => patternRefsForItem(item, brief?.pattern), [brief?.pattern, item]);
  const onPatternClick = openPatternLesson
    ? (patternId: string) => {
        const next = normalizePatternLessonId(patternId);
        const active = normalizePatternLessonId(selectedPatternLessonId ?? '');
        openPatternLesson(next && next === active ? null : next);
      }
    : null;
  const hasMeta =
    !!item.difficulty ||
    !!plugin.meta.timeComplexity ||
    !!plugin.meta.spaceComplexity ||
    patterns.length > 0;
  return (
    <>
      {hasMeta && (
        <ProblemLearningMeta
          itemId={item.id}
          patterns={patterns}
          difficulty={item.difficulty}
          time={plugin.meta.timeComplexity}
          space={plugin.meta.spaceComplexity}
          onPatternClick={onPatternClick}
          activePatternId={selectedPatternLessonId}
          className="panel-node-header__problem-meta problem-learning-meta--header"
        />
      )}
      <CompanyInterviewTags
        problem={item}
        compact
        showNames
        interactive
        maxVisible={2}
        className="problem-book-masthead__companies"
      />
    </>
  );
}

export function ProblemHeaderActions({
  item,
  selectedPatternLessonId = null,
  openPatternLesson,
  dojoEnabled,
}: Pick<ProblemContext, 'item' | 'selectedPatternLessonId'> & {
  openPatternLesson?: (patternId: string | null) => void;
  dojoEnabled: boolean;
}) {
  const primaryPattern = useMemo(() => patternsForTags(item.tags)[0], [item.tags]);
  const launch = {
    title: item.title,
    pluginId: item.pluginId,
    difficulty: item.difficulty,
    pattern: primaryPattern?.title,
  };
  const handsOn = useMemo(
    () => problemHandsOnGame({ pluginId: item.pluginId, title: item.title }),
    [item.pluginId, item.title],
  );
  return (
    <>
      {primaryPattern && openPatternLesson && getPatternLesson(primaryPattern.id) ? (
        <NodeHeaderAction
          variant="toggle"
          active={!!selectedPatternLessonId}
          title={
            selectedPatternLessonId
              ? 'Close pattern guide'
              : `Open ${primaryPattern.title} pattern guide`
          }
          onClick={() => openPatternLesson(selectedPatternLessonId ? null : primaryPattern.id)}
          className="problem-pattern-action"
        >
          <BrainIcon className={nodeIconGlyph} />
        </NodeHeaderAction>
      ) : null}
      {dojoEnabled && handsOn ? (
        <NodeHeaderAction
          variant="toggle"
          title={`Open ${item.title} Game Dojo`}
          onClick={() => {
            openProblemArcadeDojo(launch);
          }}
          className="problem-dojo-action"
        >
          <Gamepad2Icon className={nodeIconGlyph} />
        </NodeHeaderAction>
      ) : null}
      <ProblemScratchButton
        itemId={item.id}
        itemTitle={item.title}
        variant="header"
        className="problem-header-scratch shrink-0"
      />
      <ProblemStaffControls
        itemId={item.id}
        title={item.title}
        pluginId={item.pluginId}
        courseId={item.courseId}
        className="problem-header-staff"
      />
    </>
  );
}
