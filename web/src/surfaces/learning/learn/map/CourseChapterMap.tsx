import { useMemo, useState, type ReactNode } from 'react';
import { Graph, graphlib, layout } from '@dagrejs/dagre';
import { Position, type Edge } from '@xyflow/react';
import { BookOpenIcon, CircleCheckIcon, CodeXmlIcon } from 'lucide-react';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { Course, Item } from '@/content/types';
import type { GraphInputs, MapCardData, MapCardFlowNode } from '@/domain/learn/mapTypes';
import { countLabel } from '@/lib/utils/plural';
import {
  MATERIAL_ORDER,
  type CourseSummary,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { MATERIAL_META } from '@/surfaces/learning/learn/courses/courseVisuals';
import { CourseCanvasGraph, useCourseCanvasColumns, type CourseFlowNode } from './CourseCanvas';
import { buildCourseGraph } from './courseGraph';
import { CourseChapterDrawer, type ChapterDrawerModel } from './CourseChapterDrawer';

const MATERIAL_ICON = { learn: BookOpenIcon, practice: CodeXmlIcon, check: CircleCheckIcon };

interface PathNodeModel {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly summary: string;
  readonly state: 'done' | 'review' | 'active' | 'idle';
  readonly isNext: boolean;
  readonly optional: boolean;
  readonly done: number;
  readonly total: number;
  readonly counts: { learn: number; practice: number; check: number };
  readonly sourceItems: readonly Item[];
  readonly drawer: ChapterDrawerModel;
}

function buildSingleCourseNodes(course: Course, inputs: GraphInputs): PathNodeModel[] {
  const graph = buildCourseGraph(course, inputs);
  const cardNodes = graph.nodes.filter((n): n is MapCardFlowNode => n.type === 'mapCard');
  const byRef = new Map(cardNodes.map((n) => [n.data.refId, n.data]));
  const lockLabels = new Map(
    cardNodes.flatMap((n) =>
      n.data.paywallLocked && n.ariaLabel ? [[n.data.refId, n.ariaLabel] as const] : [],
    ),
  );

  return course.topics
    .map((topic, idx): PathNodeModel | null => {
      const items: MapCardData[] = topic.items.flatMap((item) => {
        const card = byRef.get(item.id);
        return card ? [card] : [];
      });
      if (items.length === 0) return null;

      const required = items.filter((card) =>
        isRequiredCurriculumItem({
          requiredForCompletion: card.requiredForCompletion ?? true,
          curriculumRole: card.curriculumRole ?? 'core',
        }),
      );
      const optional = required.length === 0;
      const done = required.filter(
        (card) => card.completed === true || card.status === 'mastered',
      ).length;
      const total = required.length;
      const hasReview = items.some((card) => card.status === 'review-due');
      const isNext = items.some((card) => card.beacon);
      const started = items.some(
        (card) =>
          card.completed === true || card.status === 'mastered' || card.status === 'in-progress',
      );
      const state: PathNodeModel['state'] = hasReview
        ? 'review'
        : !optional && total > 0 && done >= total
          ? 'done'
          : isNext || started
            ? 'active'
            : 'idle';

      const counts = {
        learn: topic.items.filter((it) => it.kind === 'reading').length,
        practice: topic.items.filter((it) => it.kind === 'problem').length,
        check: topic.items.filter((it) => it.kind === 'quiz').length,
      };

      return {
        id: topic.id,
        index: idx + 1,
        title: topic.title,
        summary: topic.summary?.trim() ?? '',
        state,
        isNext,
        optional,
        done,
        total,
        counts,
        sourceItems: topic.items,
        drawer: {
          id: topic.id,
          index: idx + 1,
          title: topic.title,
          ...(topic.summary?.trim() ? { summary: topic.summary.trim() } : {}),
          eyebrow: 'Chapter',
          done,
          total,
          optional,
          syllabusCourseId: course.id,
          syllabusChapterId: topic.id,
          items,
          lockLabels,
        },
      };
    })
    .filter((entry): entry is PathNodeModel => entry !== null);
}

export function buildMultiTopicNodes(
  topics: readonly CourseSummary[],
  coursesById: ReadonlyMap<string, Course>,
  inputs: GraphInputs,
  eyebrow: string,
  nextCourseId?: string,
): PathNodeModel[] {
  return topics.map((topic, idx) => {
    const raw = coursesById.get(topic.id);
    const cardNodes: MapCardFlowNode[] = raw
      ? buildCourseGraph(raw, inputs).nodes.filter(
          (n): n is MapCardFlowNode => n.type === 'mapCard',
        )
      : [];
    const items = cardNodes.map((n) => n.data);
    const lockLabels = new Map(
      cardNodes.flatMap((n) =>
        n.data.paywallLocked && n.ariaLabel ? [[n.data.refId, n.ariaLabel] as const] : [],
      ),
    );
    const isNext = nextCourseId === topic.id;
    const state: PathNodeModel['state'] =
      topic.state === 'review-due'
        ? 'review'
        : topic.state === 'completed'
          ? 'done'
          : isNext || topic.state === 'in-progress'
            ? 'active'
            : 'idle';

    return {
      id: topic.id,
      index: idx + 1,
      title: topic.title,
      summary: topic.summary,
      state,
      isNext,
      optional: topic.requiredTotal === 0,
      done: topic.requiredDone,
      total: topic.requiredTotal,
      counts: {
        learn: topic.materials.learn.total,
        practice: topic.materials.practice.total,
        check: topic.materials.check.total,
      },
      sourceItems: raw?.topics.flatMap((chapter) => chapter.items) ?? [],
      drawer: {
        id: topic.id,
        index: idx + 1,
        title: topic.title,
        ...(topic.summary ? { summary: topic.summary } : {}),
        eyebrow,
        done: topic.requiredDone,
        total: topic.requiredTotal,
        optional: topic.requiredTotal === 0,
        syllabusCourseId: topic.openId,
        items,
        lockLabels,
      },
    };
  });
}

const NODE_WIDTH = 224;
const NODE_HEIGHT = 120;

function chapterTone(chapter: PathNodeModel) {
  if (chapter.state === 'review') return 'warn';
  if (chapter.state === 'done') return 'good';
  return chapter.state === 'active' ? 'accent' : 'neutral';
}

function ChapterLabel({ chapter }: { chapter: PathNodeModel }) {
  const status = chapter.state === 'review' ? 'Review due' : chapter.isNext ? 'Up next' : '';
  return (
    <span className="grid gap-1.5 text-start">
      <span className="flex justify-between gap-2 text-[12px] font-semibold uppercase tracking-wide text-ink3">
        <span>
          {chapter.optional ? 'Extra practice' : chapter.drawer.eyebrow}{' '}
          {String(chapter.index).padStart(2, '0')}
        </span>
        {status && (
          <span className={chapter.state === 'review' ? 'text-warn' : 'text-accent'}>{status}</span>
        )}
      </span>
      <strong className="text-sm leading-snug text-ink">{chapter.title}</strong>
      <span className="flex flex-wrap items-center gap-2 text-xs text-ink2">
        {MATERIAL_ORDER.map((kind) => {
          const count = chapter.counts[kind];
          if (!count) return null;
          const Icon = MATERIAL_ICON[kind];
          const meta = MATERIAL_META[kind];
          return (
            <span
              key={kind}
              className="inline-flex items-center gap-1"
              title={`${count} ${count === 1 ? meta.one : meta.many}`}
            >
              <Icon size={13} aria-hidden />
              {count}
            </span>
          );
        })}
        {chapter.total > 0 && (
          <span className="ms-auto font-mono text-[12px] text-ink3">
            {chapter.done}/{chapter.total}
          </span>
        )}
      </span>
    </span>
  );
}

function chapterConnections(chapters: readonly PathNodeModel[]): Edge[] {
  const owner = new Map(
    chapters.flatMap((chapter) =>
      chapter.sourceItems.map((item) => [item.id, chapter.id] as const),
    ),
  );
  const path = new Graph();
  path.setNodes(chapters.map((chapter) => chapter.id));
  for (const chapter of chapters) {
    for (const item of chapter.sourceItems) {
      for (const prerequisite of item.prereqs) {
        const source = owner.get(prerequisite);
        if (source && source !== chapter.id) path.setEdge(source, chapter.id, 'Prerequisite');
      }
    }
  }
  for (let i = 1; i < chapters.length; i += 1) {
    const previous = chapters[i - 1]!.id;
    const next = chapters[i]!.id;
    if (
      !graphlib.alg.preorder(path, previous).includes(next) &&
      !graphlib.alg.preorder(path, next).includes(previous)
    )
      path.setEdge(previous, next, 'Curriculum order');
  }
  return path.edges().map(({ v: source, w: target }) => ({
    id: JSON.stringify([source, target]),
    type: 'smoothstep',
    source,
    target,
    ariaLabel: path.edge(source, target),
  }));
}

function chapterLayout(
  chapters: readonly PathNodeModel[],
  edges: readonly Edge[],
  columnsPerRow: number,
) {
  const indexOf = new Map(chapters.map((chapter, index) => [chapter.id, index]));
  const sequential = edges.every(
    (edge) => indexOf.get(edge.target)! === indexOf.get(edge.source)! + 1,
  );
  if (sequential) {
    const columns = Math.min(chapters.length, columnsPerRow);
    return chapters.map((_, index) => {
      const row = Math.floor(index / columns);
      const offset = index % columns;
      const reverse = row % 2 === 1;
      const column = reverse ? columns - offset - 1 : offset;
      return {
        position: { x: column * (NODE_WIDTH + 50), y: row * (NODE_HEIGHT + 62) },
        sourcePosition:
          offset === columns - 1 ? Position.Bottom : reverse ? Position.Left : Position.Right,
        targetPosition: offset === 0 ? Position.Top : reverse ? Position.Right : Position.Left,
      };
    });
  }
  const graph = new Graph();
  graph.setGraph({ rankdir: 'TB', nodesep: 42, ranksep: 55 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const chapter of chapters)
    graph.setNode(chapter.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  for (const edge of edges) graph.setEdge(edge.source, edge.target);
  layout(graph);
  return chapters.map((chapter) => {
    const { x, y } = graph.node(chapter.id);
    return {
      position: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
    };
  });
}

function chapterFlowNode(
  chapter: PathNodeModel,
  id: string,
  onActivate: () => void,
): CourseFlowNode {
  return {
    id,
    type: 'courseNode',
    position: { x: 0, y: 0 },
    style: { width: NODE_WIDTH },
    data: {
      label: <ChapterLabel chapter={chapter} />,
      ariaLabel: [
        chapter.title,
        chapter.summary,
        chapter.optional
          ? 'Extra practice'
          : `${chapter.done} of ${chapter.total} required steps complete`,
        chapter.state === 'review' ? 'Review due' : chapter.isNext ? 'Up next' : '',
        ...MATERIAL_ORDER.filter((kind) => chapter.counts[kind] > 0).map((kind) =>
          countLabel(chapter.counts[kind], MATERIAL_META[kind].one, MATERIAL_META[kind].many),
        ),
      ]
        .filter(Boolean)
        .join(', '),
      testId: `chapter-node-${chapter.id}`,
      variant: 'topic',
      tone: chapterTone(chapter),
      onActivate,
    },
  };
}

export function useCompanionTopics(
  summaries: readonly CourseSummary[] | undefined,
  coursesById: ReadonlyMap<string, Course>,
  inputs: GraphInputs,
  onOpenItem: (itemId: string, courseId: string) => void,
  onOpenSyllabus: (courseId: string, chapterId?: string) => void,
): { nodes: CourseFlowNode[]; drawer: ReactNode } {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chapters = useMemo(
    () => buildMultiTopicNodes(summaries ?? [], coursesById, inputs, 'Guided course'),
    [summaries, coursesById, inputs],
  );
  const nodes = useMemo(
    () =>
      chapters.map((chapter) =>
        chapterFlowNode(chapter, `companion:${chapter.id}`, () => setSelectedId(chapter.id)),
      ),
    [chapters],
  );
  const selected = chapters.find((chapter) => chapter.id === selectedId);
  if (selectedId && !selected) setSelectedId(null);
  return {
    nodes,
    drawer: selected && (
      <CourseChapterDrawer
        key={selected.id}
        chapter={selected.drawer}
        onClose={() => setSelectedId(null)}
        onOpenItem={onOpenItem}
        onOpenSyllabus={onOpenSyllabus}
      />
    ),
  };
}

export function CourseChapterMap({
  summary,
  coursesById,
  inputs,
  onOpenItem,
  onOpenSyllabus,
}: {
  summary: CourseSummary;
  coursesById: ReadonlyMap<string, Course>;
  inputs: GraphInputs;
  onOpenItem: (itemId: string, courseId: string) => void;
  onOpenSyllabus: (courseId: string, chapterId?: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const chapters = useMemo(() => {
    if (summary.topics && summary.topics.length > 1) {
      return buildMultiTopicNodes(
        summary.topics,
        coursesById,
        inputs,
        summary.title,
        summary.next?.courseId,
      );
    }
    const raw = coursesById.get(summary.openId) ?? coursesById.get(summary.id);
    if (!raw) return [];
    return buildSingleCourseNodes(raw, inputs);
  }, [summary, coursesById, inputs]);

  const columnsPerRow = useCourseCanvasColumns();
  const graph = useMemo(() => {
    const edges = chapterConnections(chapters);
    const positions = chapterLayout(chapters, edges, columnsPerRow);
    const scoped = (id: string) => `chapter:${summary.id}:${id}`;
    const nodes = chapters.map((chapter, index) => ({
      ...chapterFlowNode(chapter, scoped(chapter.id), () => setSelectedId(chapter.id)),
      ...positions[index]!,
    }));
    const focus = chapters.find((chapter) => chapter.isNext) ?? chapters[0];
    return {
      nodes,
      edges: edges.map((edge) => ({
        ...edge,
        id: scoped(edge.id),
        source: scoped(edge.source),
        target: scoped(edge.target),
      })),
      focusId: focus ? scoped(focus.id) : undefined,
    };
  }, [chapters, summary.id, columnsPerRow]);

  const selectedNode = chapters.find((chapter) => chapter.id === selectedId);
  return (
    <div data-testid="course-chapter-map">
      <CourseCanvasGraph
        nodes={graph.nodes}
        edges={graph.edges}
        viewKey={`chapters:${summary.id}`}
        {...(graph.focusId ? { focusId: graph.focusId } : {})}
      />
      {!chapters.length && (
        <p className="absolute start-1/2 top-1/2 -translate-x-1/2 rounded-lg border border-edge bg-surface-100 px-4 py-3 text-sm text-ink2">
          This course has no published chapters yet.
        </p>
      )}
      {selectedNode && (
        <CourseChapterDrawer
          key={selectedNode.id}
          chapter={selectedNode.drawer}
          onClose={() => setSelectedId(null)}
          onOpenItem={onOpenItem}
          onOpenSyllabus={onOpenSyllabus}
        />
      )}
    </div>
  );
}
