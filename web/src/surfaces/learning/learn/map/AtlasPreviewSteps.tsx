import { useMemo, useState } from 'react';
import { ArrowRightIcon, CheckIcon, LockIcon } from 'lucide-react';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { Course } from '@/content/types';
import type { GraphInputs, MapCardFlowNode } from '@/domain/learn/mapTypes';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { KIND_LABEL } from '../courses/courseVisuals';
import { buildCourseGraph } from './courseGraph';
import { kindIcon, STATUS_META } from './statusMeta';

const PREVIEW_LIMIT = 9;

function PreviewStep({
  node,
  next,
  onOpen,
}: {
  node: MapCardFlowNode;
  next: boolean;
  onOpen: () => void;
}) {
  const card = node.data;
  const Icon = kindIcon(card.kind);
  const blocked = card.status === 'locked' && !card.paywallLocked;
  const done = card.completed || card.status === 'mastered';
  const status =
    card.status === 'review-due'
      ? STATUS_META[card.status].label
      : done
        ? 'Completed'
        : next
          ? 'Up next'
          : card.status === 'in-progress'
            ? 'In progress'
            : null;
  return (
    <button
      tabIndex={blocked ? -1 : 0}
      type="button"
      className="atlas-preview-step"
      data-kind={card.kind}
      data-next={next}
      disabled={blocked}
      onClick={onOpen}
    >
      <span className="atlas-preview-step__icon">
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="atlas-preview-step__body">
        <span className="atlas-preview-step__title">{card.title}</span>
        <span className="atlas-preview-step__facts">
          {card.kind && <span>{KIND_LABEL[card.kind]}</span>}
          {card.difficulty && <span>{card.difficulty}</span>}
          {card.meta && <span>{card.meta}</span>}
          {status && <strong>{status}</strong>}
          {card.paywallLocked && <ContentLockChip unlock={card.unlock} itemKind={card.kind} />}
        </span>
        {blocked && card.blockedBy?.length ? (
          <span className="atlas-preview-step__reason">After {card.blockedBy.join(', ')}</span>
        ) : null}
      </span>
      {blocked ? (
        <LockIcon size={15} aria-label="Locked" />
      ) : done && card.status !== 'review-due' ? (
        <CheckIcon size={15} aria-hidden="true" />
      ) : (
        <ArrowRightIcon size={15} aria-hidden="true" />
      )}
    </button>
  );
}

export function AtlasPreviewSteps({
  course,
  inputs,
  nextId,
  onOpenItem,
}: {
  course: Course;
  inputs: GraphInputs;
  nextId: string | undefined;
  onOpenItem: (itemId: string, courseId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { sections, total } = useMemo(() => {
    const graph = buildCourseGraph(course, inputs);
    const cards = new Map<string, MapCardFlowNode>();
    for (const node of graph.nodes) {
      if (node.type === 'mapCard') cards.set(node.data.refId, node);
    }
    const required = course.topics.some((topic) => topic.items.some(isRequiredCurriculumItem));
    const sections = course.topics.map((topic) => ({
      id: topic.id,
      title: topic.title,
      steps: topic.items.flatMap((item) => {
        const node = cards.get(item.id);
        return node && (!required || isRequiredCurriculumItem(item)) ? [node] : [];
      }),
    }));
    return { sections, total: sections.reduce((sum, section) => sum + section.steps.length, 0) };
  }, [course, inputs]);

  if (!total) return null;
  let remaining = expanded ? total : PREVIEW_LIMIT;
  const visibleSections = [];
  for (const section of sections) {
    if (remaining === 0) break;
    if (!section.steps.length) continue;
    const steps = section.steps.slice(0, remaining);
    visibleSections.push({ ...section, steps });
    remaining -= steps.length;
  }
  return (
    <div className="atlas-preview-path">
      <div className="atlas-preview-path__sections">
        {visibleSections.map((section) => (
          <section key={section.id} className="atlas-preview-path__section">
            <h3>{section.title}</h3>
            {section.steps.map((node) => (
              <PreviewStep
                key={node.id}
                node={node}
                next={node.data.refId === nextId}
                onOpen={() => onOpenItem(node.data.refId, course.id)}
              />
            ))}
          </section>
        ))}
      </div>
      {total > PREVIEW_LIMIT && (
        <button
          tabIndex={0}
          type="button"
          className="atlas-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Show fewer steps' : `Show all ${total} steps`}
        </button>
      )}
    </div>
  );
}
