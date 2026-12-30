import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightIcon, CheckIcon, LockIcon } from 'lucide-react';
import { TextInput } from '@linearbits/design/ui/formControls';
import { countLabel } from '@/lib/utils/plural';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { Course } from '@/content/types';
import type { GraphInputs, MapCardFlowNode } from '@/domain/learn/mapTypes';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { KIND_LABEL } from '../courses/courseVisuals';
import { buildCourseGraph } from './courseGraph';
import { kindIcon, STATUS_META } from './statusMeta';

const PREVIEW_LIMIT = 9;

function isDone(node: MapCardFlowNode) {
  return node.data.completed || node.data.status === 'mastered';
}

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
  const done = isDone(node);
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
  const [text, setText] = useState('');
  const [status, setStatus] = useState('all');
  const [jumping, setJumping] = useState(false);
  const list = useRef<HTMLDivElement>(null);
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

  const matches = useMemo(() => {
    const terms = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return sections.map((section) => ({
      ...section,
      steps: section.steps.filter((step) => {
        if (status === 'remaining' && isDone(step)) return false;
        if (status === 'completed' && !isDone(step)) return false;
        if (status === 'review' && step.data.status !== 'review-due') return false;
        if (!terms.length) return true;
        const haystack = [section.title, step.data.title, ...(step.data.tags ?? [])]
          .join(' ')
          .toLowerCase();
        return terms.every((term) => haystack.includes(term));
      }),
    }));
  }, [sections, status, text]);

  useLayoutEffect(() => {
    if (!jumping) return;
    const target = list.current?.querySelector<HTMLButtonElement>('[data-next="true"]');
    target?.focus();
    target?.scrollIntoView?.({ block: 'nearest' });
    setJumping(false);
  }, [jumping]);

  if (!total) return null;
  const matching = matches.reduce((sum, section) => sum + section.steps.length, 0);
  const filtered = Boolean(text.trim()) || status !== 'all';
  const nextStep = sections
    .flatMap((section) => section.steps)
    .find((step) => step.data.refId === nextId);
  const clearFilters = () => {
    setText('');
    setStatus('all');
  };
  let remaining = expanded ? matching : PREVIEW_LIMIT;
  const visibleSections = [];
  for (const section of matches) {
    if (remaining === 0) break;
    if (!section.steps.length) continue;
    const steps = section.steps.slice(0, remaining);
    visibleSections.push({ ...section, steps });
    remaining -= steps.length;
  }
  return (
    <div className="atlas-preview-path">
      <div className="atlas-preview-path__tools">
        <TextInput
          type="search"
          aria-label="Search course steps"
          placeholder="Search steps or topics"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setExpanded(false);
          }}
        />
        <select
          aria-label="Filter course steps"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setExpanded(false);
          }}
        >
          <option value="all">All steps</option>
          <option value="remaining">Remaining</option>
          <option value="review">Review due</option>
          <option value="completed">Completed</option>
        </select>
        {nextStep && nextStep.data.status !== 'locked' && (
          <button
            type="button"
            tabIndex={0}
            className="atlas-btn"
            onClick={() => {
              clearFilters();
              setExpanded(true);
              setJumping(true);
            }}
          >
            Jump to next step
          </button>
        )}
        {filtered && (
          <button type="button" tabIndex={0} className="atlas-btn" onClick={clearFilters}>
            Clear filters
          </button>
        )}
        <span role="status">{matching ? countLabel(matching, 'step') : 'No matching steps'}</span>
      </div>
      <div className="atlas-preview-path__sections" ref={list}>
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
      {matching > PREVIEW_LIMIT && (
        <button
          tabIndex={0}
          type="button"
          className="atlas-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Show fewer steps' : `Show all ${matching} steps`}
        </button>
      )}
    </div>
  );
}
