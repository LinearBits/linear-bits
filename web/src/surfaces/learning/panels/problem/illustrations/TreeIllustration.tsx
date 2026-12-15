import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, displayValues } from './illustrationShared';

export function TreeIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const values = displayValues(model).slice(0, 7);
  const positions = [
    [180, 34],
    [112, 62],
    [248, 62],
    [78, 90],
    [142, 90],
    [218, 90],
    [282, 90],
  ] as const;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {values.slice(1).map((_, index) => {
        const child = positions[index + 1]!;
        const parent = positions[Math.floor(index / 2)]!;
        return (
          <path
            key={`tree-edge-${index}`}
            className="problem-depiction__flow-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${parent[0]} ${parent[1] + 11} L ${child[0]} ${child[1] - 11}`}
          />
        );
      })}
      {values.map((value, index) => {
        const position = positions[index]!;
        return (
          <g key={`${value}-${index}`}>
            <circle
              className={
                index === 0
                  ? 'problem-depiction__node problem-depiction__node--active'
                  : 'problem-depiction__node'
              }
              cx={position[0]}
              cy={position[1]}
              r="12"
            />
            <text
              className="problem-depiction__value"
              x={position[0]}
              y={position[1] + 4}
              textAnchor="middle"
            >
              {value}
            </text>
          </g>
        );
      })}
      <text className="problem-depiction__callout" x="180" y="18" textAnchor="middle">
        {model.kind === 'heap' ? 'best value at root' : 'root'}
      </text>
      <text className="problem-depiction__callout" x="92" y="52" textAnchor="end">
        left
      </text>
      <text className="problem-depiction__callout" x="268" y="52">
        right
      </text>
    </IllustrationFrame>
  );
}
