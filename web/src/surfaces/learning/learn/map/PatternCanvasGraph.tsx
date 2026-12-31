import { useMemo } from 'react';
import { MarkerType, Position, useStore, type Edge } from '@xyflow/react';
import { PATTERN_FLOWCHART_NODES, type FlowchartNode } from '@/domain/learn/patternFlowchart';
import { CourseCanvasGraph, type CourseFlowNode } from './CourseCanvas';

type Question = Extract<FlowchartNode, { kind: 'question' }>;

export function PatternCanvasGraph({
  currentId,
  onSelect,
}: {
  currentId: string;
  onSelect: (id: string) => void;
}) {
  const compact = useStore((state) => state.width > 0 && state.width < 640);
  const current = PATTERN_FLOWCHART_NODES[currentId]!;
  const question =
    current.kind === 'question'
      ? current
      : Object.values(PATTERN_FLOWCHART_NODES).find(
          (node): node is Question =>
            node.kind === 'question' && node.choices.some((choice) => choice.nextId === currentId),
        );
  const graph = useMemo(() => {
    const nodes: CourseFlowNode[] = [];
    const edges: Edge[] = [];
    if (!question) return { nodes, edges };
    const gapY = 118;
    nodes.push({
      id: question.id,
      type: 'courseNode',
      position: { x: 0, y: compact ? 0 : ((question.choices.length - 1) * gapY) / 2 },
      style: { width: 216 },
      sourcePosition: compact ? Position.Bottom : Position.Right,
      targetPosition: Position.Left,
      data: {
        variant: 'topic',
        tone: 'accent',
        ariaLabel: question.prompt,
        testId: `pattern-node-${question.id}`,
        onActivate: () => onSelect(question.id),
        label: (
          <span className="grid gap-1.5">
            <span className="font-mono text-[12px] uppercase tracking-wide text-accent">
              Question
            </span>
            <strong className="text-sm leading-snug text-ink">{question.prompt}</strong>
          </span>
        ),
      },
    });
    for (const [index, choice] of question.choices.entries()) {
      const next = PATTERN_FLOWCHART_NODES[choice.nextId]!;
      nodes.push({
        id: next.id,
        type: 'courseNode',
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        position: compact ? { x: 133, y: (index + 1) * gapY } : { x: 310, y: index * gapY },
        style: { width: 252 },
        data: {
          variant: 'topic',
          active: next.id === currentId,
          ariaLabel: choice.label,
          testId: `pattern-node-${next.id}`,
          onActivate: () => onSelect(next.id),
          label: (
            <span className="grid gap-1">
              <strong className="text-xs leading-snug text-ink">{choice.label}</strong>
              <span className="text-[12px] leading-snug text-ink2">
                {next.kind === 'question' ? choice.hint : next.pattern}
              </span>
            </span>
          ),
        },
      });
      edges.push({
        id: `${question.id}->${next.id}`,
        source: question.id,
        target: next.id,
        type: compact ? 'smoothstep' : 'default',
        markerEnd: { type: MarkerType.ArrowClosed },
      });
    }
    return { nodes, edges };
  }, [compact, currentId, onSelect, question]);
  return (
    <CourseCanvasGraph
      {...graph}
      viewKey={`pattern:${question?.id ?? currentId}`}
      focusId={question?.id ?? currentId}
    />
  );
}
