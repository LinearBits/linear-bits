import { memo, useMemo } from 'react';
import type { MiniFlowAccent, MiniFlowSpec } from '@/domain/learn/mapTypes';

type PatternStep = MiniFlowSpec['nodes'][number];

export function patternFlowSteps(spec: MiniFlowSpec): PatternStep[] {
  if (spec.nodes.length <= 3) return spec.nodes;
  const middle = Math.ceil((spec.nodes.length - 1) / 2);
  return [spec.nodes[0], spec.nodes[middle], spec.nodes[spec.nodes.length - 1]].filter(
    (step): step is PatternStep => !!step,
  );
}

export function patternFlowConnections(steps: readonly PatternStep[]): [string, string][] {
  return steps.slice(0, -1).flatMap((step, index) => {
    const next = steps[index + 1];
    return next ? [[step.id, next.id]] : [];
  });
}

const PatternStepCard = memo(function PatternStepCard({
  step,
  sequence,
  total,
}: {
  step: PatternStep;
  sequence: number;
  total: number;
}) {
  const hasPrevious = sequence > 0;
  const hasNext = sequence < total - 1;
  return (
    <div
      className={`pattern-flow-node is-${step.accent as MiniFlowAccent}${hasPrevious ? ' has-previous' : ''}${hasNext ? ' has-next' : ''}`}
    >
      <span className="pattern-flow-node__sequence">{String(sequence + 1).padStart(2, '0')}</span>
      <span className="pattern-flow-node__copy">
        <small>Step {sequence + 1}</small>
        <strong>{step.label}</strong>
        {step.meta ? <span>{step.meta}</span> : null}
      </span>
    </div>
  );
});

export function PatternFlowCanvas({ spec, label }: { spec: MiniFlowSpec; label: string }) {
  const steps = useMemo(() => patternFlowSteps(spec), [spec]);
  return (
    <div
      className="pattern-flow-canvas pattern-flow-canvas--lite nodrag nowheel"
      role="img"
      aria-label={label}
    >
      {steps.map((step, index) => (
        <PatternStepCard key={step.id} step={step} sequence={index} total={steps.length} />
      ))}
    </div>
  );
}
