import { useMemo, useState } from 'react';
import {
  BookOpenIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CodeXmlIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { Course } from '@/content/types';
import type { GraphInputs, MapCardData, MapCardFlowNode } from '@/domain/learn/mapTypes';
import { cn } from '@/lib/utils/cn';
import { completionPercent } from '@/lib/utils/completionPercent';
import { countLabel } from '@/lib/utils/plural';
import {
  MATERIAL_ORDER,
  type CourseSummary,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { MATERIAL_META } from '@/surfaces/learning/learn/courses/courseVisuals';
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

function buildMultiTopicNodes(
  summary: CourseSummary,
  coursesById: ReadonlyMap<string, Course>,
  inputs: GraphInputs,
): PathNodeModel[] {
  const topics = summary.topics ?? [];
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
    const isNext = summary.next?.courseId === topic.id;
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
      drawer: {
        id: topic.id,
        index: idx + 1,
        title: topic.title,
        ...(topic.summary ? { summary: topic.summary } : {}),
        eyebrow: summary.title,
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

  const nodes = useMemo(() => {
    if (summary.topics && summary.topics.length > 1) {
      return buildMultiTopicNodes(summary, coursesById, inputs);
    }
    const raw = coursesById.get(summary.openId) ?? coursesById.get(summary.id);
    if (!raw) return [];
    return buildSingleCourseNodes(raw, inputs);
  }, [summary, coursesById, inputs]);

  const coreNodes = useMemo(() => nodes.filter((n) => !n.optional), [nodes]);
  const optionalNodes = useMemo(() => nodes.filter((n) => n.optional), [nodes]);
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );
  const pct = completionPercent(summary.progress, 1);

  const renderNode = (node: PathNodeModel) => {
    const nodePct = node.total > 0 ? Math.round((node.done / node.total) * 100) : 0;
    const isSelected = node.id === selectedId;
    return (
      <li key={node.id}>
        <button
          tabIndex={0}
          type="button"
          data-testid={`chapter-node-${node.id}`}
          aria-pressed={isSelected}
          onClick={() => setSelectedId(node.id)}
          className={cn(
            'atlas-node',
            node.state === 'done' && 'atlas-node--done',
            node.state === 'active' && 'atlas-node--active',
            node.state === 'review' && 'atlas-node--review',
          )}
        >
          <span className="atlas-node__badge" aria-hidden="true">
            {node.state === 'done' ? (
              <CheckIcon size={14} />
            ) : node.state === 'review' ? (
              <RotateCcwIcon size={13} />
            ) : (
              String(node.index).padStart(2, '0')
            )}
          </span>
          <span className="atlas-node__body">
            <span className="atlas-node__head">
              <span className="atlas-node__title">{node.title}</span>
              {node.state === 'review' ? (
                <span className="atlas-node__tag atlas-node__tag--review">Review due</span>
              ) : node.isNext ? (
                <span className="atlas-node__tag atlas-node__tag--next">Up next</span>
              ) : node.optional ? (
                <span className="atlas-node__tag">Extra practice</span>
              ) : null}
            </span>
            {node.summary ? <span className="atlas-node__summary">{node.summary}</span> : null}
            <span className="atlas-node__meta">
              {node.counts.learn > 0 ? (
                <span>{countLabel(node.counts.learn, 'lesson')}</span>
              ) : null}
              {node.counts.practice > 0 ? (
                <span>{countLabel(node.counts.practice, 'problem')}</span>
              ) : null}
              {node.counts.check > 0 ? (
                <span>{countLabel(node.counts.check, 'checkpoint')}</span>
              ) : null}
            </span>
          </span>
          <span className="atlas-node__right">
            {!node.optional ? (
              <span className="atlas-node__progress">
                <span>
                  {node.done}/{node.total}
                </span>
                <span className="atlas-rail__bar" aria-hidden="true">
                  <span style={{ width: `${nodePct}%` }} />
                </span>
              </span>
            ) : null}
            <ChevronRightIcon size={15} className="atlas-node__chevron" aria-hidden="true" />
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="atlas-chapter-map" data-testid="course-chapter-map">
      <div className="atlas-chapter-summary">
        <div className="atlas-chapter-summary__materials">
          {MATERIAL_ORDER.map((kind) => {
            const tally = summary.materials[kind];
            if (!tally.total) return null;
            const Icon = MATERIAL_ICON[kind];
            const meta = MATERIAL_META[kind];
            return (
              <span key={kind}>
                <Icon size={14} aria-hidden="true" className="text-ink3" />
                <span>
                  {tally.done > 0 ? `${tally.done}/` : ''}
                  {tally.total} {tally.total === 1 ? meta.one : meta.many}
                </span>
              </span>
            );
          })}
        </div>
        <div className="atlas-chapter-summary__meter">
          <div className="atlas-chapter-summary__track" aria-hidden="true">
            <span className="atlas-chapter-summary__fill" style={{ width: `${pct}%` }} />
          </div>
          <span>{pct}%</span>
        </div>
      </div>

      {coreNodes.length > 0 ? (
        <section className="atlas-path-section" aria-label="Curriculum path">
          <h3 className="atlas-path-section__title">
            {summary.topics && summary.topics.length > 1 ? 'Topics in order' : 'Chapters in order'}
          </h3>
          <ol className="atlas-path-list">{coreNodes.map(renderNode)}</ol>
        </section>
      ) : null}

      {optionalNodes.length > 0 ? (
        <section className="atlas-path-section" aria-label="Extra practice">
          <h3 className="atlas-path-section__title">Extra practice</h3>
          <ol className="atlas-path-list atlas-path-list--optional">
            {optionalNodes.map(renderNode)}
          </ol>
        </section>
      ) : null}

      {nodes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-edge bg-surface-100 p-8 text-center text-xs text-ink3">
          This course has no published chapters yet.
        </div>
      ) : null}

      {selectedNode ? (
        <CourseChapterDrawer
          key={selectedNode.id}
          chapter={selectedNode.drawer}
          onClose={() => setSelectedId(null)}
          onOpenItem={onOpenItem}
          onOpenSyllabus={onOpenSyllabus}
        />
      ) : null}
    </div>
  );
}
