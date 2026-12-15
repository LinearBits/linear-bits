import type { ProblemBriefPoint } from './problemBriefs';

export function constraintsPoint(constraints: readonly string[]): ProblemBriefPoint {
  return {
    kind: 'constraints',
    label: 'Bounds',
    text: constraints.join(' · '),
    items: [...constraints],
  };
}
