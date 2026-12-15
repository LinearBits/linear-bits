import type { Catalog } from '@/content/catalog';
import { planWalledBy, unlockHintForVerdict } from '@/content/catalogLock';
import type { Course, Item } from '@/content/types';
import { courseCompletionProgress, isRequiredCurriculumItem } from '@/content/courseCompletion';
import { itemMapStatus, type AtlasLabDef } from '@/domain/learn/courseGraphModel';
import {
  mapNodeId,
  type GraphInputs,
  type MapCardFlowNode,
  type MapGraph,
  type MapLabelFlowNode,
  type MapNodeStatus,
} from '@/domain/learn/mapTypes';
export { itemMapStatus, type AtlasLabDef };
import { selectNextUp } from '@/domain/learn/selectNextUp';
import { cardAriaLabel } from './statusMeta';
import { countLabel } from '@/lib/utils/plural';

function itemMeta(item: Item): string {
  const bits: string[] = [];
  if (item.estimatedMinutes) bits.push(`${item.estimatedMinutes} min`);
  return bits.join(' · ');
}

function baseCardNode(): Omit<MapCardFlowNode, 'data' | 'id'> {
  return {
    type: 'mapCard',
    position: { x: 0, y: 0 },
    draggable: false,
    connectable: false,
  };
}

/**
 * Per-course canvas: topic label per band + item cards as a flush mosaic.
 * Unlock reasons live on the card (`blockedBy`) — no graph edges, so the
 * board stays readable at density.
 */
export function buildCourseGraph(course: Course, inputs: GraphInputs): MapGraph {
  const nodes: (MapCardFlowNode | MapLabelFlowNode)[] = [];
  const allItems = course.topics.flatMap((t) => t.items);
  const titleOf = new Map(allItems.map((i) => [i.id, i.title]));
  let sequenceIndex = 0;

  // Course-scoped "up next": the same selector every other surface uses, so
  // the board beacon can never disagree with the rail or the dashboard.
  const beaconItemId =
    selectNextUp(allItems, { ...inputs, planWalled: planWalledBy(inputs.lockVerdict) })?.id ?? null;

  course.topics.forEach((topic, topicIndex) => {
    const requiredItems = topic.items.filter(isRequiredCurriculumItem);
    const completed = requiredItems.filter((item) => inputs.isComplete(item.id)).length;
    const progress = requiredItems.length ? completed / requiredItems.length : 0;
    nodes.push({
      id: `map:label:${topic.id}`,
      type: 'mapLabel',
      position: { x: 0, y: 0 },
      draggable: false,
      selectable: false,
      data: {
        title: topic.title,
        index: topicIndex,
        count: requiredItems.length,
        completed,
        progress,
      },
    });

    for (const item of topic.items) {
      sequenceIndex += 1;
      const verdict = inputs.lockVerdict(item.id);
      // A reason on a legacy verdict is still a wall even when its old
      // `locked` bit was false.
      const paywallLocked = verdict.locked || verdict.reason !== undefined;
      const unlockHint = paywallLocked ? unlockHintForVerdict(item, verdict) : undefined;
      const status = itemMapStatus(item, inputs);
      const blockedBy =
        status === 'locked' && !paywallLocked
          ? (
              inputs.unmetPrereqs?.(item.id) ?? item.prereqs.filter((p) => !inputs.isComplete(p))
            ).map((p) => titleOf.get(p) ?? p)
          : undefined;
      const data: MapCardFlowNode['data'] = {
        variant: 'item',
        refId: item.id,
        title: item.title,
        status,
        progress: status === 'mastered' ? 1 : inputs.proficiency(item.id),
        completed: inputs.isComplete(item.id),
        kind: item.kind,
        curriculumRole: item.curriculumRole,
        requiredForCompletion: item.requiredForCompletion,
        topicId: topic.id,
        sequence: { index: sequenceIndex, total: allItems.length },
        beacon: item.id === beaconItemId,
        active: item.id === inputs.activeItemId,
        ...(item.difficulty ? { difficulty: item.difficulty } : {}),
        ...(item.tags.length ? { tags: item.tags } : {}),
        ...(itemMeta(item) ? { meta: itemMeta(item) } : {}),
        ...(item.icon ? { icon: item.icon } : {}),
        ...(blockedBy && blockedBy.length ? { blockedBy } : {}),
        ...(paywallLocked
          ? {
              paywallLocked: true as const,
              ...(unlockHint ? { unlock: unlockHint } : {}),
            }
          : {}),
      };
      nodes.push({
        ...baseCardNode(),
        id: mapNodeId('item', item.id),
        ariaLabel: cardAriaLabel(data, inputs.lockHold ?? null),
        data,
      });
    }
  });

  return {
    nodes,
    edges: [],
    beaconNodeId: beaconItemId ? mapNodeId('item', beaconItemId) : null,
  };
}

/** Course completion share: completed required items / all required items. */
export function courseProgress(course: Course, inputs: GraphInputs): number {
  return courseCompletionProgress(course, inputs.isComplete);
}

function courseMeta(course: Course): string {
  const items = course.topics.flatMap((t) => t.items);
  const problems = items.filter((i) => i.kind === 'problem').length;
  const lessons = items.filter((i) => i.kind === 'reading').length;
  const quizzes = items.filter((i) => i.kind === 'quiz').length;
  const bits: string[] = [];
  if (problems) bits.push(`${countLabel(problems, 'problem')}`);
  if (lessons) bits.push(`${countLabel(lessons, 'lesson')}`);
  if (quizzes) bits.push(`${countLabel(quizzes, 'checkpoint')}`);
  return bits.join(' · ');
}

/**
 * The Atlas: every catalog course as a territory card in a journey line,
 * plus the Labs territory (experiments) at the end.
 */
export function buildAtlasGraph(
  courses: readonly Course[],
  labs: readonly AtlasLabDef[],
  inputs: GraphInputs,
  // Optional: when the caller already has the catalog, this turns "which course owns
  // this item" from an O(courses×topics×items) walk into the O(1) lookup catalog.getItem
  // already backs. Falls back to the walk so existing callers (and tests that build a
  // bare `courses` array) are unaffected.
  catalog?: Catalog,
): MapGraph {
  const nodes: MapCardFlowNode[] = [];

  const beaconCourseId = inputs.nextUpItemId
    ? catalog
      ? catalog.getItem(inputs.nextUpItemId)?.courseId
      : courses.find((c) => c.topics.some((t) => t.items.some((i) => i.id === inputs.nextUpItemId)))
          ?.id
    : undefined;

  courses.forEach((course) => {
    const progress = courseProgress(course, inputs);
    const items = course.topics.flatMap((t) => t.items);
    const anyAttempted = items.some(
      (i) => inputs.attempted(i.id) || inputs.isComplete(i.id) || inputs.isMastered(i.id),
    );
    const anyReviewDue = items.some((i) => itemMapStatus(i, inputs) === 'review-due');
    const status: MapNodeStatus = anyReviewDue
      ? 'review-due'
      : progress >= 1
        ? 'mastered'
        : anyAttempted
          ? 'in-progress'
          : 'available';
    const data: MapCardFlowNode['data'] = {
      variant: 'course',
      refId: course.id,
      title: course.title,
      status,
      progress,
      beacon: course.id === beaconCourseId,
      ...(course.summary ? { subtitle: course.summary } : {}),
      ...(course.icon ? { icon: course.icon } : {}),
      ...(courseMeta(course) ? { meta: courseMeta(course) } : {}),
    };
    nodes.push({
      ...baseCardNode(),
      id: mapNodeId('course', course.id),
      ariaLabel: cardAriaLabel(data),
      data,
    });
  });

  labs.forEach((lab) => {
    const data: MapCardFlowNode['data'] = {
      variant: 'lab',
      refId: lab.id,
      title: lab.title,
      subtitle: lab.subtitle,
      status: 'available',
      progress: 0,
      icon: lab.icon,
      meta: lab.meta,
    };
    nodes.push({
      ...baseCardNode(),
      id: mapNodeId('lab', lab.id),
      ariaLabel: cardAriaLabel(data),
      data,
    });
  });

  return {
    nodes,
    // Atlas is a flush mosaic board — no journey wires between territories.
    edges: [],
    beaconNodeId: beaconCourseId ? mapNodeId('course', beaconCourseId) : null,
  };
}
